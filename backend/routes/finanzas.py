# ──────────────────────────────────────────────
# routes/finanzas.py — Conectado a la tabla Cuotas
# ──────────────────────────────────────────────
from flask import Blueprint, request, jsonify, g
from config.database import db
from middlewares.auth_middleware import token_required, roles_allowed
from models.cuota import Cuota, EstadoCuota
from models.socio import Socio
from models.disciplina import Disciplina
from sqlalchemy import func, or_, and_, case
from datetime import date, timedelta
from models.socio import EstadoSocio, expirar_socios_vencidos
import traceback

finanzas_bp = Blueprint('finanzas', __name__, url_prefix='/finanzas')


def _mes_anio_desde_request():
    """Lee ?mes=&anio= de la query string. Si faltan, usa el mes/año actual."""
    hoy = date.today()
    try:
        mes = int(request.args.get('mes', hoy.month))
    except (TypeError, ValueError):
        mes = hoy.month
    try:
        anio = int(request.args.get('anio', hoy.year))
    except (TypeError, ValueError):
        anio = hoy.year
    return mes, anio


# ──────────────────────────────────────────────
# 🧩 FUNCIÓN AUXILIAR: arma el panel de finanzas para un club (o todos), en un mes/año dado
# ──────────────────────────────────────────────
def _armar_panel_finanzas(club=None, mes=None, anio=None):
    """
    Si club es None, calcula sobre TODOS los socios (vista "Total").
    Si club tiene un valor ('codeba', 'unap'), filtra por ese club.
    mes/anio: si no se pasan, usa el mes/año actual.
    """
    hoy = date.today()
    mes = mes or hoy.month
    anio = anio or hoy.year

    # 🌟 NUEVO: antes de contar habilitados/denegados, actualizamos a los vencidos
    expirar_socios_vencidos()

    query_socios = Socio.query
    if club:
        query_socios = query_socios.filter(func.lower(Socio.club) == club.lower())

    total_socios = query_socios.count()
    habilitados = query_socios.filter(Socio.estado_dinamico == EstadoSocio.HABILITADO).count()
    suspendidos = query_socios.filter(Socio.estado_dinamico == EstadoSocio.SUSPENDIDO).count()
    denegados = query_socios.filter(Socio.estado_dinamico == EstadoSocio.DENEGADO).count()

    query_cobrado = db.session.query(func.sum(Cuota.monto)).join(Socio, Cuota.socio_id == Socio.id)\
        .filter(Cuota.estado == EstadoCuota.PAGO)\
        .filter(Cuota.fecha_pago.isnot(None))\
        .filter(func.extract('year', Cuota.fecha_pago) == anio)\
        .filter(func.extract('month', Cuota.fecha_pago) == mes)
    if club:
        query_cobrado = query_cobrado.filter(func.lower(Socio.club) == club.lower())
    total_cobrado_mes = query_cobrado.scalar() or 0

    query_deudores = query_socios.filter(
        Socio.estado_dinamico.in_([EstadoSocio.DENEGADO, EstadoSocio.SUSPENDIDO])
    )
    deudores = [
        {
            "id": s.id,
            "nombre": s.nombre_apellido,
            "club": s.club,
            "estado": s.estado_dinamico.value if hasattr(s.estado_dinamico, "value") else s.estado_dinamico,
            "fecha_vencimiento": s.fecha_vencimiento.strftime('%Y-%m-%d') if s.fecha_vencimiento else None
        }
        for s in query_deudores.all()
    ]

    return {
        "total_socios": total_socios,
        "habilitados": habilitados,
        "suspendidos": suspendidos,
        "denegados": denegados,
        "total_cobrado_mes": float(total_cobrado_mes),
        "deudores": deudores
    }


# 🏢 FINANZAS — CODEVA (histórico; hoy equivale a CODEBA, se mantiene por compatibilidad)
@finanzas_bp.route('/codeva', methods=['GET'])
@token_required
@roles_allowed(['admin'])
def obtener_finanzas_codeva():
    try:
        mes, anio = _mes_anio_desde_request()
        return jsonify(_armar_panel_finanzas(club='codeba', mes=mes, anio=anio)), 200
    except Exception as e:
        traceback.print_exc()
        print(f"❌ Error en GET /finanzas/codeva: {str(e)}")
        return jsonify({"error": f"Error al calcular finanzas de Codeba: {str(e)}"}), 500


# 🏢 FINANZAS — UNAP
@finanzas_bp.route('/unap', methods=['GET'])
@token_required
@roles_allowed(['admin'])
def obtener_finanzas_unap():
    try:
        mes, anio = _mes_anio_desde_request()
        return jsonify(_armar_panel_finanzas(club='unap', mes=mes, anio=anio)), 200
    except Exception as e:
        traceback.print_exc()
        print(f"❌ Error en GET /finanzas/unap: {str(e)}")
        return jsonify({"error": f"Error al calcular finanzas de UNAP: {str(e)}"}), 500


# 🏢 FINANZAS — TOTAL (todos los clubes juntos)
@finanzas_bp.route('/total', methods=['GET'])
@token_required
@roles_allowed(['admin'])
def obtener_finanzas_total():
    try:
        mes, anio = _mes_anio_desde_request()
        return jsonify(_armar_panel_finanzas(club=None, mes=mes, anio=anio)), 200
    except Exception as e:
        traceback.print_exc()
        print(f"❌ Error en GET /finanzas/total: {str(e)}")
        return jsonify({"error": f"Error al calcular finanzas totales: {str(e)}"}), 500


# ──────────────────────────────────────────────
# 🌟 Detalle financiero por disciplina/categoría, con filtro de club, mes y año
# ──────────────────────────────────────────────
def _armar_etiqueta_categoria(rama, categoria, plan):
    """Arma un texto legible tipo 'Masculino - Sub16' o 'Plan 3 veces por semana'."""
    partes = []
    if rama:
        partes.append(rama)
    if categoria:
        partes.append(categoria)
    if plan and not categoria:
        partes.append(plan)
    elif plan and categoria:
        partes.append(f"({plan})")
    return " - ".join(partes) if partes else "General"


@finanzas_bp.route('/detalle', methods=['GET'])
@token_required
@roles_allowed(['admin'])
def obtener_finanzas_detalle():
    """
    Devuelve el ingreso agrupado por disciplina (Vóley, Newcom, Gimnasio) y,
    dentro de cada una, desglosado por cada categoría/variante específica
    (ej: Sub16 Masculino, Sub18 Femenino, Plan 3x semana, etc.)

    Query params opcionales:
      - club: 'codeba' | 'unap'  (si no se manda, es el total de ambos)
      - mes:  1-12               (si no se manda, es el mes actual)
      - anio: ej 2026            (si no se manda, es el año actual)
    """
    try:
        club_param = request.args.get('club')
        mes, anio = _mes_anio_desde_request()

        # 🌟 Un socio se considera "codeva" legado -> normalizamos a codeba en el filtro
        club_filtro = 'codeba' if club_param and club_param.lower() == 'codeva' else club_param

        # Subconsulta: la cuota más vieja (primer pago histórico) de cada socio,
        # la usamos para distinguir "ingreso por socio nuevo" de "cuota renovada"
        primera_cuota_subq = db.session.query(
            Cuota.socio_id.label('socio_id'),
            func.min(Cuota.id).label('primer_id')
        ).group_by(Cuota.socio_id).subquery()

        condicion_socio = Socio.disciplina_id == Disciplina.id
        if club_filtro:
            condicion_socio = and_(condicion_socio, func.lower(Socio.club) == club_filtro.lower())

        condicion_cuota = and_(
            Cuota.socio_id == Socio.id,
            Cuota.estado == EstadoCuota.PAGO,
            Cuota.fecha_pago.isnot(None),
            func.extract('year', Cuota.fecha_pago) == anio,
            func.extract('month', Cuota.fecha_pago) == mes
        )

        filas = db.session.query(
            Disciplina.id,
            Disciplina.nombre,
            Disciplina.rama,
            Disciplina.categoria,
            Disciplina.plan,
            func.coalesce(func.sum(
                case(
                    (primera_cuota_subq.c.primer_id == Cuota.id, Cuota.monto),
                    else_=0
                )
            ), 0).label('ingreso_nuevo_socio'),
            func.coalesce(func.sum(
                case(
                    (and_(Cuota.id.isnot(None), primera_cuota_subq.c.primer_id != Cuota.id), Cuota.monto),
                    else_=0
                )
            ), 0).label('ingreso_cuota')
        ).select_from(Disciplina)\
         .outerjoin(Socio, condicion_socio)\
         .outerjoin(Cuota, condicion_cuota)\
         .outerjoin(primera_cuota_subq, primera_cuota_subq.c.socio_id == Socio.id)\
         .group_by(Disciplina.id, Disciplina.nombre, Disciplina.rama, Disciplina.categoria, Disciplina.plan)\
         .all()

        agrupado = {}
        total_general = 0.0

        for fila in filas:
            nombre_disc = fila.nombre or "Sin nombre"
            if nombre_disc not in agrupado:
                agrupado[nombre_disc] = {"nombre": nombre_disc, "total": 0.0, "categorias": []}

            ingreso_nuevo = float(fila.ingreso_nuevo_socio)
            ingreso_cuota = float(fila.ingreso_cuota)
            total_categoria = ingreso_nuevo + ingreso_cuota

            agrupado[nombre_disc]["categorias"].append({
                "id": fila.id,
                "etiqueta": _armar_etiqueta_categoria(fila.rama, fila.categoria, fila.plan),
                "ingreso_cuota": ingreso_cuota,
                "ingreso_nuevo_socio": ingreso_nuevo,
                "total": total_categoria
            })
            agrupado[nombre_disc]["total"] += total_categoria
            total_general += total_categoria

        resultado = list(agrupado.values())
        for disc in resultado:
            disc["categorias"].sort(key=lambda c: c["etiqueta"])
        resultado.sort(key=lambda d: d["nombre"])

        return jsonify({
            "mes": mes,
            "anio": anio,
            "club": club_filtro or "total",
            "total_general": total_general,
            "disciplinas": resultado
        }), 200

    except Exception as e:
        traceback.print_exc()
        print(f"❌ Error en GET /finanzas/detalle: {str(e)}")
        return jsonify({"error": f"Error al calcular el detalle financiero: {str(e)}"}), 500


# 📊 RUTA RAÍZ (Evolucionada para detectar morosos reales desde la tabla Socios)
@finanzas_bp.route('', methods=['GET'])
@token_required
@roles_allowed(['admin'])
def obtener_finanzas_raiz():
    try:
        total_recaudado = db.session.query(func.sum(Cuota.monto))\
            .filter(Cuota.estado == EstadoCuota.PAGO).scalar() or 0

        cuotas_pagadas = db.session.query(func.count(Cuota.id))\
            .filter(Cuota.estado == EstadoCuota.PAGO).scalar() or 0

        cuotas_pendientes = db.session.query(func.count(Socio.id))\
            .filter(Socio.estado_dinamico == EstadoSocio.DENEGADO).scalar() or 0

        total_cuotas = cuotas_pagadas + cuotas_pendientes

        tasa_morosidad = 0
        if total_cuotas > 0:
            tasa_morosidad = round((cuotas_pendientes / total_cuotas) * 100, 1)

        distribucion_dinamica = f"Pagadas: {cuotas_pagadas} | Pendientes: {cuotas_pendientes}"

        return jsonify({
            "caja_mensual": float(total_recaudado),
            "distribucion": distribucion_dinamica,
            "tasa_morosidad": f"{tasa_morosidad}%"
        }), 200

    except Exception as e:
        traceback.print_exc()
        print(f"❌ Error en GET /finanzas (raiz): {str(e)}")
        return jsonify({"error": f"Error al calcular finanzas: {str(e)}"}), 500


@finanzas_bp.route('/pagos/registrar', methods=['POST'])
@token_required
@roles_allowed(['admin', 'recepcionista'])
def registrar_pago():
    pago_data = request.get_json()
    cuota_id = pago_data.get("cuota_id")
    socio_id = pago_data.get("socio_id")
    monto_pagado = pago_data.get("monto", 14000)
    tipo_pago = pago_data.get("tipo_pago", "efectivo").lower().strip()

    try:
        cuota = None
        if cuota_id:
            cuota = Cuota.query.get(cuota_id)
        elif socio_id:
            cuota = Cuota.query.filter_by(socio_id=socio_id, estado=EstadoCuota.ADEUDADO).first()
            if not cuota:
                cuota = Cuota.query.filter_by(socio_id=socio_id).order_by(Cuota.id.desc()).first()

        if not cuota:
            if socio_id:
                cuota = Cuota(
                    socio_id=socio_id,
                    monto=monto_pagado,
                    estado=EstadoCuota.PAGO,
                    fecha_vencimiento=date.today(),
                    tipo_pago=tipo_pago,
                    fecha_pago=date.today(),
                    registrado_por=g.current_user.get("username", "Admin")
                )
                db.session.add(cuota)
            else:
                return jsonify({"error": "No se proporcionó un socio_id o cuota_id válido."}), 400
        else:
            cuota.estado = EstadoCuota.PAGO
            cuota.monto = monto_pagado
            cuota.tipo_pago = tipo_pago
            cuota.fecha_pago = date.today()
            cuota.registrado_por = g.current_user.get("username", "Admin")

        db.session.flush()

        socio = Socio.query.get(cuota.socio_id)
        if socio:
            socio.fecha_vencimiento = date.today() + timedelta(days=30)
            socio.estado_dinamico = EstadoSocio.HABILITADO

        db.session.commit()
        return jsonify({"status": "Pago registrado con éxito", "cuota_id": cuota.id}), 201

    except Exception as e:
        db.session.rollback()
        traceback.print_exc()
        print(f"❌ Error en POST /pagos/registrar: {str(e)}")
        return jsonify({"error": f"Error al procesar el pago: {str(e)}"}), 500


# 📈 RECAUDACIÓN GLOBAL (Agrupado por mes)
@finanzas_bp.route('/recaudacion-global', methods=['GET'])
@token_required
@roles_allowed(['admin'])
def obtener_recaudacion_global():
    try:
        recaudacion_por_mes = db.session.query(
            Cuota.mes,
            func.sum(Cuota.monto)
        ).filter(Cuota.estado == EstadoCuota.PAGO).group_by(Cuota.mes).all()

        datos_formateados = {mes: float(total) for mes, total in recaudacion_por_mes if mes}

        return jsonify({
            "modulo": "Reporte Financiero Centralizado",
            "datos": datos_formateados
        }), 200

    except Exception as e:
        traceback.print_exc()
        print(f"❌ Error en recaudación global: {str(e)}")
        return jsonify({"error": f"Error en recaudación global: {str(e)}"}), 500