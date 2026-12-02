# ──────────────────────────────────────────────
# backend/routes/asistencia_publica.py
# Fichaje geolocalizado de profesores (Multi-Tenant)
# Calcula ingreso, salida y horas trabajadas por sede
# ──────────────────────────────────────────────

import math
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify
from config.database import db
from models.club import Club
from models.profesor import Profesor
from models.asistencia_profesor import AsistenciaProfesor
from models.registro_horas import RegistroHoras

asistencia_pub_bp = Blueprint('asistencia_pub', __name__, url_prefix='/publico')

COOLDOWN_SEGUNDOS = 120  # Evita doble fichaje accidental por rebote de red


def calcular_distancia_metros(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Fórmula de Haversine para calcular la distancia en metros entre dos coordenadas."""
    radio_tierra = 6371000.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return radio_tierra * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


@asistencia_pub_bp.route('/<club_slug>/marcar-ubicacion', methods=['POST'])
def marcar_ubicacion(club_slug):
    """
    Endpoint público (sin JWT) para que los profesores fichen ingreso/salida
    desde su celular validando que estén dentro del radio GPS del club.
    """
    try:
        club = Club.query.filter_by(slug=club_slug.lower().strip(), activo=True).first()
        if not club:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 404

        if club.latitud is None or club.longitud is None:
            return jsonify({
                "error": "Este club aún no tiene configurada su ubicación GPS para fichaje"
            }), 400

        datos = request.get_json(silent=True) or {}
        numero_personal = str(datos.get('numero_personal', '')).strip()
        if not numero_personal:
            return jsonify({"error": "Ingresá tu número de legajo o personal"}), 400

        # Validación de coordenadas recibidas
        try:
            lat_usuario = float(datos.get('lat'))
            lon_usuario = float(datos.get('lon'))
        except (TypeError, ValueError):
            return jsonify({"error": "Coordenadas GPS inválidas o no enviadas"}), 400

        if not (-90.0 <= lat_usuario <= 90.0 and -180.0 <= lon_usuario <= 180.0):
            return jsonify({"error": "Coordenadas fuera de rango geográfico"}), 400

        # Verificación de distancia contra la sede del club
        radio_permitido = club.radio_metros or 100
        distancia = calcular_distancia_metros(
            float(club.latitud), float(club.longitud),
            lat_usuario, lon_usuario
        )

        if distancia > radio_permitido:
            return jsonify({
                "error": f"Estás fuera del predio del club (a {int(distancia)} m; máximo permitido: {radio_permitido} m)"
            }), 403

        # Busca al profesor activo dentro de este club específico
        profesor = Profesor.query.filter_by(
            club_id=club.id,
            numero_personal=numero_personal,
            activo=True
        ).first()

        if not profesor:
            return jsonify({"error": "Número de personal no encontrado en este club"}), 404

        ahora = datetime.now(timezone.utc)

        # Anti-rebote: evita fichajes duplicados en menos de 2 minutos
        ultimo_fichaje = (
            AsistenciaProfesor.query
            .filter_by(club_id=club.id, profesor_id=profesor.id)
            .order_by(AsistenciaProfesor.fecha.desc())
            .first()
        )
        if ultimo_fichaje and ultimo_fichaje.fecha:
            fecha_ultima = ultimo_fichaje.fecha
            if fecha_ultima.tzinfo is None:
                fecha_ultima = fecha_ultima.replace(tzinfo=timezone.utc)
            if (ahora - fecha_ultima) < timedelta(seconds=COOLDOWN_SEGUNDOS):
                return jsonify({
                    "error": "Ya registraste un fichaje hace menos de 2 minutos. Esperá un momento."
                }), 429

        # Busca si tiene una jornada abierta (sin hora_salida) en las últimas 16 horas
        limite_jornada = ahora - timedelta(hours=16)
        jornada_abierta = (
            RegistroHoras.query
            .filter(
                RegistroHoras.club_id == club.id,
                RegistroHoras.profesor_id == profesor.id,
                RegistroHoras.hora_salida.is_(None),
                RegistroHoras.hora_ingreso >= limite_jornada
            )
            .order_by(RegistroHoras.hora_ingreso.desc())
            .first()
        )

        if not jornada_abierta:
            # Registra INGRESO
            tipo_evento = "INGRESO"
            nuevo_registro = RegistroHoras(
                club_id=club.id,
                profesor_id=profesor.id,
                hora_ingreso=ahora
            )
            db.session.add(nuevo_registro)
            horas_trabajadas = None
            mensaje = f"✅ Ingreso registrado — Bienvenido/a {profesor.nombre_apellido}"
        else:
            # Registra SALIDA y calcula horas trabajadas
            tipo_evento = "SALIDA"
            hora_ing = jornada_abierta.hora_ingreso
            if hora_ing.tzinfo is None:
                hora_ing = hora_ing.replace(tzinfo=timezone.utc)

            segundos = max(0.0, (ahora - hora_ing).total_seconds())
            horas_trabajadas = round(Decimal(str(segundos / 3600.0)), 2)

            jornada_abierta.hora_salida = ahora
            jornada_abierta.horas_totales = horas_trabajadas
            mensaje = f"👋 Salida registrada — Jornada de {horas_trabajadas} hs ({profesor.nombre_apellido})"

        asistencia = AsistenciaProfesor(
            club_id=club.id,
            profesor_id=profesor.id,
            fecha=ahora,
            tipo=tipo_evento
        )
        db.session.add(asistencia)
        db.session.commit()

        return jsonify({
            "mensaje": mensaje,
            "tipo": tipo_evento,
            "profesor": profesor.nombre_apellido,
            "horas_trabajadas": float(horas_trabajadas) if horas_trabajadas is not None else None,
            "distancia_metros": round(distancia, 1)
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en marcar_ubicacion: {e}")
        return jsonify({"error": "Error interno al registrar la asistencia"}), 500