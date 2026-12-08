# ──────────────────────────────────────────────
# backend/routes/finanzas.py
# Panel financiero Multi-Tenant: Ingresos, Deudas, Egresos y Balance
# ──────────────────────────────────────────────

from datetime import date
from functools import wraps
from flask import Blueprint, request, jsonify, g
from sqlalchemy import func, and_, case
from config.database import db
from middlewares.auth_middleware import token_required, roles_allowed
from models.club import Club
from models.cuota import Cuota, EstadoCuota
from models.socio import Socio, EstadoSocio, expirar_socios_vencidos
from models.disciplina import Disciplina
from models.profesor import Profesor
from models.registro_horas import LiquidacionMensual

finanzas_bp = Blueprint('finanzas', __name__, url_prefix='/finanzas')

PLANES_FINANZAS = {'INTERMEDIO', 'AVANZADO'}


def plan_minimo_required(planes_permitidos: set[str]):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if g.current_user.get("role") == "SUPERADMIN":
                return f(*args, **kwargs)

            club_id = g.current_user.get("club_id")
            club = db.session.get(Club, club_id) if club_id else None
            plan_actual = (getattr(club, "plan_saas", "BASICO") or "BASICO").upper()

            if plan_actual not in planes_permitidos:
                return jsonify({
                    "error": f"El módulo de Finanzas requiere Plan Intermedio o Avanzado (tu plan actual es {plan_actual}).",
                    "codigo": "PLAN_INSUFICIENTE"
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator


def _mes_anio_desde_request():
    hoy = date.today()
    try:
        mes = int(request.args.get('mes', hoy.month))
        if not 1 <= mes <= 12:
            mes = hoy.month
    except (TypeError, ValueError):
        mes = hoy.month

    try:
        anio = int(request.args.get('anio', hoy.year))
    except (TypeError, ValueError):
        anio = hoy.year

    return mes, anio


def _armar_etiqueta_categoria(rama, categoria, plan):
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


def _es_gimnasio(disciplina_nombre: str | None, plan_gimnasio: str | None) -> bool:
    nombre = (disciplina_nombre or "").lower()
    return bool(plan_gimnasio) or ("gimnasio" in nombre) or ("gym" in nombre)


def _calcular_entradas_mes(club_id: int, mes: int, anio: int) -> dict:
    """
    Calcula ingresos por venta de entradas del mes.
    Soporta tabla Entrada si existe en el proyecto o registros en Ingreso con monto.
    """
    try:
        from models.entrada import Entrada
        total = (
            db.session.query(func.coalesce(func.sum(Entrada.precio_total), 0))
            .filter(
                Entrada.club_id == club_id,
                Entrada.estado == 'APROBADO',
                func.extract('year', Entrada.created_at) == anio,
                func.extract('month', Entrada.created_at) == mes,
            )
            .scalar()
        ) or 0
        cantidad = (
            db.session.query(func.count(Entrada.id))
            .filter(
                Entrada.club_id == club_id,
                Entrada.estado == 'APROBADO',
                func.extract('year', Entrada.created_at) == anio,
                func.extract('month', Entrada.created_at) == mes,
            )
            .scalar()
        ) or 0
        return {"total": float(total), "cantidad": int(cantidad)}
    except Exception:
        return {"total": 0.0, "cantidad": 0}


@finanzas_bp.route('/total', methods=['GET'])
@finanzas_bp.route('/resumen', methods=['GET'])
@token_required
@roles_allowed(['ADMIN', 'RECEPCIONISTA'])
def obtener_resumen_finanzas():
    """
    Devuelve métricas completas del mes para el club autenticado:
    - Socios activos, habilitados, suspendidos y denegados
    - Morosos: cantidad exacta y monto total adeudado ($) + listado detallado
    - Ingresos desglosados: cuotas disciplinas, membresías gimnasio y venta de entradas
    - Egresos escalables: liquidaciones de profesores (preparado para maestranza y buffet)
    - Balance neto del período
    """
    try:
        club_id = g.current_user['club_id']
        mes, anio = _mes_anio_desde_request()

        expirar_socios_vencidos(club_id)

        # ── 1. Estado de socios ──
        query_socios = Socio.query.filter_by(club_id=club_id, activo=True)
        total_socios = query_socios.count()
        habilitados = query_socios.filter(Socio.estado_dinamico == EstadoSocio.HABILITADO).count()
        suspendidos = query_socios.filter(Socio.estado_dinamico == EstadoSocio.SUSPENDIDO).count()
        denegados = query_socios.filter(Socio.estado_dinamico == EstadoSocio.DENEGADO).count()

        # ── 2. Deudas: socios morosos y monto total adeudado ──
        cuotas_adeudadas = (
            db.session.query(Cuota, Socio)
            .join(Socio, Cuota.socio_id == Socio.id)
            .filter(
                Cuota.club_id == club_id,
                Cuota.estado == EstadoCuota.ADEUDADO,
                Socio.activo.is_(True),
            )
            .order_by(Cuota.fecha_vencimiento.asc())
            .all()
        )

        monto_total_adeudado = 0.0
        deudores_map = {}

        for cuota, socio in cuotas_adeudadas:
            monto_c = float(cuota.monto or 0)
            monto_total_adeudado += monto_c

            if socio.id not in deudores_map:
                estado_val = (
                    socio.estado_dinamico.value
                    if hasattr(socio.estado_dinamico, "value")
                    else str(socio.estado_dinamico or socio.estado or "ADEUDADO")
                )
                deudores_map[socio.id] = {
                    "id": socio.id,
                    "numero_socio": socio.numero_socio,
                    "nombre": socio.nombre_apellido,
                    "telefono": socio.telefono,
                    "disciplina": socio.disciplina or ("Gimnasio" if socio.plan_gimnasio else "General"),
                    "estado": estado_val,
                    "fecha_vencimiento": socio.fecha_vencimiento.strftime('%Y-%m-%d') if socio.fecha_vencimiento else None,
                    "cuotas_adeudadas": 0,
                    "monto_adeudado": 0.0,
                }

            deudores_map[socio.id]["cuotas_adeudadas"] += 1
            deudores_map[socio.id]["monto_adeudado"] += monto_c

        deudores_lista = list(deudores_map.values())
        cantidad_socios_con_deuda = len(deudores_lista)

        # ── 3. Ingresos del mes (Disciplinas vs Gimnasio + Entradas) ──
        cuotas_pagas_mes = (
            db.session.query(Cuota, Socio)
            .join(Socio, Cuota.socio_id == Socio.id)
            .filter(
                Cuota.club_id == club_id,
                Cuota.estado == EstadoCuota.PAGO,
                Cuota.fecha_pago.isnot(None),
                func.extract('year', Cuota.fecha_pago) == anio,
                func.extract('month', Cuota.fecha_pago) == mes,
            )
            .all()
        )

        ingresos_cuotas_disciplinas = 0.0
        ingresos_gimnasio = 0.0
        cantidad_cuotas_pagas = len(cuotas_pagas_mes)

        for cuota, socio in cuotas_pagas_mes:
            monto_p = float(cuota.monto or 0)
            if _es_gimnasio(socio.disciplina, socio.plan_gimnasio):
                ingresos_gimnasio += monto_p
            else:
                ingresos_cuotas_disciplinas += monto_p

        entradas_info = _calcular_entradas_mes(club_id, mes, anio)
        ingresos_entradas = entradas_info["total"]

        total_cobrado_cuotas = ingresos_cuotas_disciplinas + ingresos_gimnasio
        total_ingresos_mes = total_cobrado_cuotas + ingresos_entradas

        # ── 4. Egresos del mes (Profesores ahora; escalable a Maestranza / Buffet) ──
        liquidaciones_mes = (
            db.session.query(LiquidacionMensual, Profesor)
            .join(Profesor, LiquidacionMensual.profesor_id == Profesor.id)
            .filter(
                LiquidacionMensual.club_id == club_id,
                LiquidacionMensual.mes == mes,
                LiquidacionMensual.anio == anio,
            )
            .all()
        )

        egresos_profesores_pagado = 0.0
        egresos_profesores_pendiente = 0.0
        detalle_profesores = []

        for liq, prof in liquidaciones_mes:
            monto_liq = float(liq.monto_pagado or 0)
            if liq.pagado:
                egresos_profesores_pagado += monto_liq
            else:
                egresos_profesores_pendiente += monto_liq

            detalle_profesores.append({
                "id": liq.id,
                "profesor": f"{prof.nombre} {prof.apellido}".strip(),
                "total_horas": float(liq.total_horas or 0),
                "monto": monto_liq,
                "pagado": bool(liq.pagado),
            })

        total_egresos_mes = egresos_profesores_pagado
        balance_neto_mes = total_ingresos_mes - total_egresos_mes

        return jsonify({
            "mes": mes,
            "anio": anio,
            # KPIs de socios
            "total_socios": total_socios,
            "habilitados": habilitados,
            "suspendidos": suspendidos,
            "denegados": denegados,
            # Deudas
            "cantidad_socios_con_deuda": cantidad_socios_con_deuda,
            "monto_total_adeudado": monto_total_adeudado,
            "deudores": deudores_lista,
            # Ingresos
            "total_cobrado_mes": total_ingresos_mes,
            "cantidad_cuotas_pagas": cantidad_cuotas_pagas,
            "ingresos_desglose": {
                "cuotas_disciplinas": ingresos_cuotas_disciplinas,
                "membresias_gimnasio": ingresos_gimnasio,
                "venta_entradas": ingresos_entradas,
                "cantidad_entradas": entradas_info["cantidad"],
                "total_cuotas_y_gimnasio": total_cobrado_cuotas,
            },
            # Egresos (estructura modular para sumar Maestranza y Buffet en Q1 2027)
            "total_egresos_mes": total_egresos_mes,
            "egresos_pendientes_mes": egresos_profesores_pendiente,
            "egresos": {
                "total_pagado": total_egresos_mes,
                "total_pendiente": egresos_profesores_pendiente,
                "categorias": [
                    {
                        "codigo": "PROFESORES",
                        "nombre": "Pago de Profesores",
                        "pagado": egresos_profesores_pagado,
                        "pendiente": egresos_profesores_pendiente,
                        "items": detalle_profesores,
                    }
                ],
            },
            # Resultado neto
            "balance_neto_mes": balance_neto_mes,
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /finanzas/total: {e}")
        return jsonify({"error": "Error interno al calcular el resumen financiero"}), 500


@finanzas_bp.route('/detalle', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
@plan_minimo_required(PLANES_FINANZAS)
def obtener_finanzas_detalle():
    """
    Desglosa los ingresos del mes por disciplina y categoría del club autenticado,
    separando inscripciones nuevas de renovaciones de cuota + entradas.
    """
    try:
        club_id = g.current_user['club_id']
        mes, anio = _mes_anio_desde_request()

        primera_cuota_subq = (
            db.session.query(
                Cuota.socio_id.label('socio_id'),
                func.min(Cuota.id).label('primer_id')
            )
            .filter(Cuota.club_id == club_id, Cuota.estado == EstadoCuota.PAGO)
            .group_by(Cuota.socio_id)
            .subquery()
        )

        condicion_socio = and_(
            Socio.disciplina_id == Disciplina.id,
            Socio.club_id == club_id
        )

        condicion_cuota = and_(
            Cuota.socio_id == Socio.id,
            Cuota.club_id == club_id,
            Cuota.estado == EstadoCuota.PAGO,
            Cuota.fecha_pago.isnot(None),
            func.extract('year', Cuota.fecha_pago) == anio,
            func.extract('month', Cuota.fecha_pago) == mes
        )

        filas = (
            db.session.query(
                Disciplina.id,
                Disciplina.nombre,
                Disciplina.rama,
                Disciplina.categoria,
                Disciplina.plan,
                func.coalesce(func.sum(
                    case((primera_cuota_subq.c.primer_id == Cuota.id, Cuota.monto), else_=0)
                ), 0).label('ingreso_nuevo_socio'),
                func.coalesce(func.sum(
                    case((and_(Cuota.id.isnot(None), primera_cuota_subq.c.primer_id != Cuota.id), Cuota.monto), else_=0)
                ), 0).label('ingreso_cuota')
            )
            .select_from(Disciplina)
            .outerjoin(Socio, condicion_socio)
            .outerjoin(Cuota, condicion_cuota)
            .outerjoin(primera_cuota_subq, primera_cuota_subq.c.socio_id == Socio.id)
            .filter(Disciplina.club_id == club_id)
            .group_by(Disciplina.id, Disciplina.nombre, Disciplina.rama, Disciplina.categoria, Disciplina.plan)
            .all()
        )

        agrupado = {}
        total_disciplinas = 0.0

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
            total_disciplinas += total_categoria

        resultado = sorted(agrupado.values(), key=lambda d: d["nombre"])
        for disc in resultado:
            disc["categorias"].sort(key=lambda c: c["etiqueta"])

        entradas_info = _calcular_entradas_mes(club_id, mes, anio)
        total_entradas = entradas_info["total"]

        return jsonify({
            "mes": mes,
            "anio": anio,
            "total_disciplinas": total_disciplinas,
            "total_entradas": total_entradas,
            "total_general": total_disciplinas + total_entradas,
            "disciplinas": resultado
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /finanzas/detalle: {e}")
        return jsonify({"error": "Error interno al calcular el detalle financiero"}), 500


@finanzas_bp.route('', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
@plan_minimo_required(PLANES_FINANZAS)
def obtener_finanzas_raiz():
    """KPIs rápidos de caja y tasa de morosidad del club autenticado."""
    try:
        club_id = g.current_user['club_id']
        expirar_socios_vencidos(club_id)

        total_recaudado = (
            db.session.query(func.sum(Cuota.monto))
            .filter(Cuota.club_id == club_id, Cuota.estado == EstadoCuota.PAGO)
            .scalar()
        ) or 0

        cuotas_pagadas = (
            db.session.query(func.count(Cuota.id))
            .filter(Cuota.club_id == club_id, Cuota.estado == EstadoCuota.PAGO)
            .scalar()
        ) or 0

        socios_morosos = (
            db.session.query(func.count(Socio.id))
            .filter(
                Socio.club_id == club_id,
                Socio.activo.is_(True),
                Socio.estado_dinamico == EstadoSocio.DENEGADO
            )
            .scalar()
        ) or 0

        total_activos = (
            db.session.query(func.count(Socio.id))
            .filter(Socio.club_id == club_id, Socio.activo.is_(True))
            .scalar()
        ) or 0

        tasa_morosidad = round((socios_morosos / total_activos) * 100, 1) if total_activos > 0 else 0.0

        return jsonify({
            "caja_historica": float(total_recaudado),
            "cuotas_pagadas": cuotas_pagadas,
            "socios_morosos": socios_morosos,
            "tasa_morosidad": f"{tasa_morosidad}%"
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /finanzas: {e}")
        return jsonify({"error": "Error interno al obtener métricas financieras"}), 500


@finanzas_bp.route('/recaudacion-mensual', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
@plan_minimo_required(PLANES_FINANZAS)
def obtener_recaudacion_mensual():
    """Evolución histórica agrupada por mes del club autenticado."""
    try:
        club_id = g.current_user['club_id']
        recaudacion = (
            db.session.query(Cuota.mes, func.sum(Cuota.monto))
            .filter(Cuota.club_id == club_id, Cuota.estado == EstadoCuota.PAGO)
            .group_by(Cuota.mes)
            .all()
        )
        datos_formateados = {mes: float(total) for mes, total in recaudacion if mes}
        return jsonify({"datos": datos_formateados}), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /finanzas/recaudacion-mensual: {e}")
        return jsonify({"error": "Error interno al obtener la recaudación mensual"}), 500