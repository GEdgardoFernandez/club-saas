# ──────────────────────────────────────────────
# backend/controllers/ingreso_controller.py
# Controlador del historial de ingresos al club
# Aislado por club_id y optimizado sin consultas N+1
# ──────────────────────────────────────────────

from datetime import datetime, timedelta, timezone
from flask import Blueprint, jsonify, request, g
from sqlalchemy import func
from config.database import db
from models.club import Club
from models.ingreso import Ingreso
from models.socio import Socio
from middlewares.auth_middleware import token_required

ingreso_bp = Blueprint('ingresos', __name__)


@ingreso_bp.route('/ingresos/hoy', methods=['GET'])
@token_required
def get_ingresos_hoy():
    """
    Devuelve los ingresos de las últimas 24 horas del club autenticado
    junto con los totales de permitidos y denegados.
    """
    try:
        club_id = g.current_user['club_id']
        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 403

        plan = (getattr(club, 'plan_saas', 'BASICO') or 'BASICO').upper()
        if plan == 'BASICO':
            return jsonify({
                "error": "El monitor de ingresos en vivo requiere Plan Intermedio o Avanzado.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403

        hace_24_horas = datetime.now(timezone.utc) - timedelta(hours=24)

        registros = (
            db.session.query(Ingreso, Socio)
            .outerjoin(Socio, Ingreso.socio_id == Socio.id)
            .filter(
                Ingreso.club_id == club_id,
                Ingreso.fecha_hora >= hace_24_horas
            )
            .order_by(Ingreso.fecha_hora.desc())
            .limit(200)
            .all()
        )

        permitidos = 0
        denegados = 0
        resultado = []

        for ingreso, socio in registros:
            estado = (ingreso.resultado or '').lower()
            if estado == 'permitido':
                permitidos += 1
            elif estado == 'denegado':
                denegados += 1

            nombre_completo = (
                f"{socio.nombre} {socio.apellido}".strip()
                if socio else "Desconocido"
            )

            resultado.append({
                "id": ingreso.id,
                "socio_id": ingreso.socio_id,
                "numero_socio": socio.numero_socio if socio else None,
                "nombre": nombre_completo,
                "disciplina": ingreso.disciplina,
                "metodo_acceso": ingreso.metodo_acceso,
                "resultado": estado,
                "motivo": ingreso.motivo,
                "fecha_hora": ingreso.fecha_hora.isoformat() if ingreso.fecha_hora else None
            })

        return jsonify({
            "total": len(registros),
            "permitidos": permitidos,
            "denegados": denegados,
            "ingresos": resultado
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en get_ingresos_hoy: {e}")
        return jsonify({"error": "Error interno al obtener los ingresos del día"}), 500


@ingreso_bp.route('/ingresos', methods=['GET'])
@token_required
def get_historial_ingresos():
    """
    Historial paginado de ingresos para auditoría del club.
    Query params opcionales: ?page=1&per_page=50&resultado=denegado&desde=2026-12-01&hasta=2026-12-31
    """
    try:
        club_id = g.current_user['club_id']
        page = max(1, request.args.get('page', 1, type=int))
        per_page = min(100, max(1, request.args.get('per_page', 50, type=int)))
        resultado_filtro = request.args.get('resultado')
        desde = request.args.get('desde')
        hasta = request.args.get('hasta')

        query = (
            db.session.query(Ingreso, Socio)
            .outerjoin(Socio, Ingreso.socio_id == Socio.id)
            .filter(Ingreso.club_id == club_id)
        )

        if resultado_filtro in ('permitido', 'denegado'):
            query = query.filter(func.lower(Ingreso.resultado) == resultado_filtro)

        if desde:
            fecha_desde = datetime.strptime(desde, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            query = query.filter(Ingreso.fecha_hora >= fecha_desde)

        if hasta:
            fecha_hasta = (
                datetime.strptime(hasta, "%Y-%m-%d") + timedelta(days=1)
            ).replace(tzinfo=timezone.utc)
            query = query.filter(Ingreso.fecha_hora < fecha_hasta)

        total_registros = query.count()
        registros = (
            query.order_by(Ingreso.fecha_hora.desc())
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )

        items = [
            {
                "id": ingreso.id,
                "socio_id": ingreso.socio_id,
                "numero_socio": socio.numero_socio if socio else None,
                "nombre": f"{socio.nombre} {socio.apellido}".strip() if socio else "Desconocido",
                "disciplina": ingreso.disciplina,
                "metodo_acceso": ingreso.metodo_acceso,
                "resultado": ingreso.resultado,
                "motivo": ingreso.motivo,
                "fecha_hora": ingreso.fecha_hora.isoformat() if ingreso.fecha_hora else None
            }
            for ingreso, socio in registros
        ]

        return jsonify({
            "page": page,
            "per_page": per_page,
            "total": total_registros,
            "ingresos": items
        }), 200

    except ValueError:
        return jsonify({"error": "Formato de fecha inválido. Use YYYY-MM-DD"}), 400
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en get_historial_ingresos: {e}")
        return jsonify({"error": "Error interno al consultar el historial"}), 500