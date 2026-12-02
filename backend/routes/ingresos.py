# ──────────────────────────────────────────────
# backend/controllers/ingreso_controller.py
# Controlador unificado de ingresos y cupos semanales (Multi-Tenant)
# ──────────────────────────────────────────────

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from flask import Blueprint, jsonify, request, g
from sqlalchemy import func
from config.database import db
from config.settings import Settings
from models.ingreso import Ingreso
from models.socio import Socio, EstadoSocio
from models.disciplina import Disciplina
from middlewares.auth_middleware import token_required

ingreso_bp = Blueprint('ingresos', __name__, url_prefix='/ingresos')


def _inicio_dia_local_utc() -> datetime:
    """Calcula el inicio del día actual en la zona horaria del club y lo convierte a UTC."""
    tz = ZoneInfo(Settings.APP_TIMEZONE)
    ahora_local = datetime.now(tz)
    inicio_local = ahora_local.replace(hour=0, minute=0, second=0, microsecond=0)
    return inicio_local.astimezone(timezone.utc)


def _inicio_semana_local_utc() -> datetime:
    """Calcula el lunes a las 00:00 de la semana actual en hora local y lo pasa a UTC."""
    tz = ZoneInfo(Settings.APP_TIMEZONE)
    ahora_local = datetime.now(tz)
    lunes_local = (ahora_local - timedelta(days=ahora_local.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    return lunes_local.astimezone(timezone.utc)


@ingreso_bp.route('/hoy', methods=['GET'])
@token_required
def obtener_ingresos_hoy():
    """
    Devuelve los ingresos del día calendario actual del club autenticado
    en una sola consulta SQL con JOIN.
    """
    try:
        club_id = g.current_user['club_id']
        inicio_hoy_utc = _inicio_dia_local_utc()

        registros = (
            db.session.query(Ingreso, Socio)
            .outerjoin(Socio, Ingreso.socio_id == Socio.id)
            .filter(
                Ingreso.club_id == club_id,
                Ingreso.fecha_hora >= inicio_hoy_utc
            )
            .order_by(Ingreso.fecha_hora.desc())
            .all()
        )

        permitidos = 0
        denegados = 0
        lista_ingresos = []

        for ingreso, socio in registros:
            estado = (ingreso.resultado or 'permitido').lower()
            if estado == 'permitido':
                permitidos += 1
            elif estado == 'denegado':
                denegados += 1

            lista_ingresos.append({
                "id": ingreso.id,
                "socio_id": ingreso.socio_id,
                "numero_socio": socio.numero_socio if socio else None,
                "nombre": socio.nombre_apellido if socio else "Socio Desconocido",
                "disciplina": ingreso.disciplina,
                "metodo_acceso": ingreso.metodo_acceso,
                "resultado": estado,
                "motivo": ingreso.motivo,
                "fecha_hora": ingreso.fecha_hora.isoformat() if ingreso.fecha_hora else None
            })

        return jsonify({
            "total": len(lista_ingresos),
            "permitidos": permitidos,
            "denegados": denegados,
            "ingresos": lista_ingresos
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /ingresos/hoy: {e}")
        return jsonify({"error": "Error interno al obtener los ingresos de hoy"}), 500


@ingreso_bp.route('/registrar', methods=['POST'])
@token_required
def registrar_ingreso():
    """
    Registra un ingreso manual o desde recepción validando:
    1. Pertenencia de socio y disciplina al club autenticado.
    2. Estado de cuota, apto médico y comportamiento.
    3. Límite semanal de accesos configurado en la disciplina (ej: Gimnasio 2x/3x semana).
    """
    try:
        club_id = g.current_user['club_id']
        data = request.get_json(silent=True) or {}

        socio_id = data.get("socio_id")
        disciplina_id = data.get("disciplina_id")
        metodo_acceso = str(data.get("metodo_acceso", "manual")).lower()

        if not socio_id or not disciplina_id:
            return jsonify({"error": "Los campos 'socio_id' y 'disciplina_id' son obligatorios"}), 400

        socio = Socio.query.filter_by(id=socio_id, club_id=club_id, activo=True).first()
        disciplina = Disciplina.query.filter_by(id=disciplina_id, club_id=club_id, activo=True).first()

        if not socio or not disciplina:
            return jsonify({"error": "Socio o disciplina no encontrados en este club"}), 404

        socio.actualizar_estado()
        ahora_utc = datetime.now(timezone.utc)
        motivo_denegacion = None

        # 1. Validación de estado administrativo del socio
        if socio.estado_dinamico == EstadoSocio.DENEGADO:
            motivo_denegacion = "Cuota vencida — supera los días de tolerancia del club"
        elif not socio.apto_medico:
            motivo_denegacion = "Apto médico vencido o pendiente"
        elif not socio.apto_comportamiento:
            motivo_denegacion = "Sanción disciplinaria activa"

        # 2. Validación de límite semanal de la disciplina (solo si pasó las validaciones previas)
        if not motivo_denegacion and disciplina.limite_semanal is not None:
            inicio_semana_utc = _inicio_semana_local_utc()

            ingresos_esta_semana = (
                db.session.query(func.count(Ingreso.id))
                .filter(
                    Ingreso.club_id == club_id,
                    Ingreso.socio_id == socio.id,
                    Ingreso.disciplina == disciplina.nombre,
                    Ingreso.resultado == 'permitido',
                    Ingreso.fecha_hora >= inicio_semana_utc
                )
                .scalar()
            ) or 0

            if ingresos_esta_semana >= disciplina.limite_semanal:
                motivo_denegacion = (
                    f"Límite de plan excedido ({ingresos_esta_semana}/{disciplina.limite_semanal} ingresos esta semana)"
                )

        resultado = 'denegado' if motivo_denegacion else 'permitido'

        nuevo_ingreso = Ingreso(
            club_id=club_id,
            socio_id=socio.id,
            disciplina=disciplina.nombre,
            metodo_acceso=metodo_acceso,
            resultado=resultado,
            motivo=motivo_denegacion,
            fecha_hora=ahora_utc
        )
        db.session.add(nuevo_ingreso)
        db.session.commit()

        if motivo_denegacion:
            return jsonify({
                "acceso": False,
                "status": "DENEGADO",
                "motivo": motivo_denegacion
            }), 403

        return jsonify({
            "acceso": True,
            "status": "PERMITIDO",
            "advertencia": socio.estado_dinamico == EstadoSocio.SUSPENDIDO,
            "mensaje": f"Ingreso exitoso a {disciplina.nombre}"
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /ingresos/registrar: {e}")
        return jsonify({"error": "Error interno al registrar el ingreso"}), 500