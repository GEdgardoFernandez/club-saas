# ──────────────────────────────────────────────
# backend/routes/finanzas.py
# Panel financiero Multi-Tenant aislado por club_id
# ──────────────────────────────────────────────

from datetime import date
from flask import Blueprint, request, jsonify, g
from sqlalchemy import func, and_, case
from config.database import db
from middlewares.auth_middleware import token_required, roles_allowed
from models.cuota import Cuota, EstadoCuota
from models.socio import Socio, EstadoSocio, expirar_socios_vencidos
from models.disciplina import Disciplina

finanzas_bp = Blueprint('finanzas', __name__, url_prefix='/finanzas')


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


@finanzas_bp.route('/resumen', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
def obtener_resumen_finanzas():
    """
    Devuelve métricas mensuales del club autenticado:
    total de socios, estados, recaudación del mes y listado de morosos.
    """
    try:
        club_id = g.current_user['club_id']
        mes, anio = _mes_anio_desde_request()

        expirar_socios_vencidos(club_id)

        query_socios = Socio.query.filter_by(club_id=club_id, activo=True)
        total_socios = query_socios.count()
        habilitados = query_socios.filter(Socio.estado_dinamico == EstadoSocio.HABILITADO).count()
        suspendidos = query_socios.filter(Socio.estado_dinamico == EstadoSocio.SUSPENDIDO).count()
        denegados = query_socios.filter(Socio.estado_dinamico == EstadoSocio.DENEGADO).count()

        total_cobrado_mes = (
            db.session.query(func.sum(Cuota.monto))
            .filter(
                Cuota.club_id == club_id,
                Cuota.estado == EstadoCuota.PAGO,
                Cuota.fecha_pago.isnot(None),
                func.extract('year', Cuota.fecha_pago) == anio,
                func.extract('month', Cuota.fecha_pago) == mes
            )
            .scalar()
        ) or 0

        deudores_query = query_socios.filter(
            Socio.estado_dinamico.in_([EstadoSocio.DENEGADO, EstadoSocio.SUSPENDIDO])
        ).order_by(Socio.fecha_vencimiento.asc())

        deudores = [
            {
                "id": s.id,
                "numero_socio": s.numero_socio,
                "nombre": s.nombre_apellido,
                "disciplina": s.disciplina,
                "estado": s.estado_dinamico.value if hasattr(s.estado_dinamico, "value") else s.estado_dinamico,
                "fecha_vencimiento": s.fecha_vencimiento.strftime('%Y-%m-%d') if s.fecha_vencimiento else None
            }
            for s in deudores_query.all()
        ]

        return jsonify({
            "mes": mes,
            "anio": anio,
            "total_socios": total_socios,
            "habilitados": habilitados,
            "suspendidos": suspendidos,
            "denegados": denegados,
            "total_cobrado_mes": float(total_cobrado_mes),
            "deudores": deudores
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /finanzas/resumen: {e}")
        return jsonify({"error": "Error interno al calcular el resumen financiero"}), 500


@finanzas_bp.route('/detalle', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
def obtener_finanzas_detalle():
    """
    Desglosa los ingresos del mes por disciplina y categoría del club autenticado,
    separando inscripciones nuevas de renovaciones de cuota.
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

        resultado = sorted(agrupado.values(), key=lambda d: d["nombre"])
        for disc in resultado:
            disc["categorias"].sort(key=lambda c: c["etiqueta"])

        return jsonify({
            "mes": mes,
            "anio": anio,
            "total_general": total_general,
            "disciplinas": resultado
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /finanzas/detalle: {e}")
        return jsonify({"error": "Error interno al calcular el detalle financiero"}), 500


@finanzas_bp.route('', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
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