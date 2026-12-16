# ──────────────────────────────────────────────
# backend/routes/ingresos.py
# Control de Acceso en Tiempo Real (DNI / QR), Historial y Monitor en Vivo
# Multi-Tenant aislado por club_id
# ──────────────────────────────────────────────

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from flask import Blueprint, jsonify, request, g
from sqlalchemy import func
from config.database import db
from config.settings import Settings
from models.club import Club
from models.ingreso import Ingreso
from models.socio import Socio, EstadoSocio
from models.disciplina import Disciplina
from middlewares.auth_middleware import token_required
from services.payment_service import evaluar_estado_socio, aplicar_estado_y_desafectacion

ingresos_bp = Blueprint('ingresos_bp', __name__, url_prefix='/ingresos')


def _inicio_dia_local_utc() -> datetime:
    tz = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    ahora_local = datetime.now(tz)
    inicio_local = ahora_local.replace(hour=0, minute=0, second=0, microsecond=0)
    return inicio_local.astimezone(timezone.utc)


def _inicio_semana_local_utc() -> datetime:
    tz = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    ahora_local = datetime.now(tz)
    lunes_local = (ahora_local - timedelta(days=ahora_local.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    return lunes_local.astimezone(timezone.utc)


def _buscar_socio_por_identificador(club: Club, raw_codigo: str) -> Socio | None:
    """
    Busca un socio activo dentro del club por:
    - DNI exacto (ej. '35123456')
    - Número de socio (ej. 'SOC-0012')
    - Código QR (directo o con prefijo '<club_slug>:<codigo>' / 'club:<id>:<codigo>')
    """
    limpio = str(raw_codigo or '').strip()
    if not limpio:
        return None

    # Si viene payload QR con prefijo de club, validar que pertenezca a este club
    if ':' in limpio:
        partes = limpio.split(':')
        if len(partes) == 2:
            slug_qr, codigo_qr = partes[0].strip().lower(), partes[1].strip()
            if club.slug and slug_qr != club.slug.lower():
                return None
            limpio = codigo_qr
        elif len(partes) == 3 and partes[0].lower() == 'club':
            if str(club.id) != partes[1].strip():
                return None
            limpio = partes[2].strip()

    return (
        Socio.query
        .filter(
            Socio.club_id == club.id,
            Socio.activo.is_(True),
            (
                (Socio.dni == limpio)
                | (Socio.numero_socio == limpio)
                | (Socio.codigo_qr == limpio)
                | (Socio.codigo_qr == raw_codigo.strip())
            ),
        )
        .first()
    )


@ingresos_bp.route('/verificar', methods=['POST'])
@token_required
def verificar_y_registrar_ingreso():
    """
    Endpoint principal para el puesto de ingreso (DNI en teclado o lector QR).
    Evalúa el estado del socio según las reglas del club (día límite de pago,
    desafectación, apto médico, comportamiento y límite semanal), registra el
    movimiento en `ingresos` y devuelve el veredicto inmediato.
    """
    try:
        club_id = g.current_user['club_id']
        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 403

        datos = request.get_json(silent=True) or {}
        identificador = str(
            datos.get('identificador') or datos.get('dni') or datos.get('codigo') or ''
        ).strip()
        metodo_acceso = str(datos.get('metodo_acceso') or 'dni').strip().lower()

        if not identificador:
            return jsonify({
                "habilitado": False,
                "status": "DENEGADO",
                "mensaje": "Ingresá un DNI o escaneá la credencial QR"
            }), 400

        socio = _buscar_socio_por_identificador(club, identificador)
        ahora_utc = datetime.now(timezone.utc)

        if not socio:
            return jsonify({
                "habilitado": False,
                "status": "DENEGADO",
                "mensaje": "Socio no encontrado o inactivo en esta institución"
            }), 404

        # Evalúa estado actualizado según fecha límite del club (ej. día 10)
        nuevo_estado = evaluar_estado_socio(socio, forzar_habilitacion=False)
        aplicar_estado_y_desafectacion(socio, nuevo_estado)

        motivo_denegacion = None
        advertencia = None

        if socio.estado_dinamico == EstadoSocio.DENEGADO or getattr(socio, 'desafectado', False):
            dia_limite = int(getattr(club, 'dia_limite_pago', 10) or 10)
            motivo_denegacion = (
                f"Cuota impaga (vencida el día {dia_limite}) — Socio moroso y desafectado"
            )
        elif not socio.apto_comportamiento:
            motivo_denegacion = "Acceso restringido por sanción disciplinaria"
        elif not socio.apto_medico:
            motivo_denegacion = "Apto médico vencido o pendiente de presentación"
        elif socio.estado_dinamico == EstadoSocio.SUSPENDIDO:
            advertencia = "Socio en período de gracia — recordar regularizar cuota"

        # Validación de límite semanal si la disciplina tiene cupo configurado (ej. Gimnasio)
        nombre_disciplina = socio.disciplina or "General"
        if not motivo_denegacion and socio.disciplina_id:
            disc_obj = db.session.get(Disciplina, socio.disciplina_id)
            if disc_obj:
                nombre_disciplina = disc_obj.nombre
                if disc_obj.limite_semanal is not None:
                    inicio_semana_utc = _inicio_semana_local_utc()
                    ingresos_semana = (
                        db.session.query(func.count(Ingreso.id))
                        .filter(
                            Ingreso.club_id == club_id,
                            Ingreso.socio_id == socio.id,
                            Ingreso.disciplina == disc_obj.nombre,
                            Ingreso.resultado == 'permitido',
                            Ingreso.fecha_hora >= inicio_semana_utc,
                        )
                        .scalar()
                    ) or 0
                    if ingresos_semana >= disc_obj.limite_semanal:
                        motivo_denegacion = (
                            f"Cupo semanal agotado ({ingresos_semana}/{disc_obj.limite_semanal} en {disc_obj.nombre})"
                        )

        resultado_str = 'denegado' if motivo_denegacion else 'permitido'

        nuevo_ingreso = Ingreso(
            club_id=club_id,
            socio_id=socio.id,
            disciplina=nombre_disciplina,
            metodo_acceso=metodo_acceso,
            resultado=resultado_str,
            motivo=motivo_denegacion or advertencia,
            fecha_hora=ahora_utc,
        )
        db.session.add(nuevo_ingreso)
        db.session.commit()

        payload_socio = {
            "id": socio.id,
            "numero_socio": socio.numero_socio,
            "nombre_apellido": socio.nombre_apellido,
            "dni": socio.dni,
            "disciplina": nombre_disciplina,
            "categoria": socio.categoria,
            "foto_url": socio.foto_url,
            "estado": socio.estado,
            "desafectado": bool(getattr(socio, 'desafectado', False)),
        }

        if motivo_denegacion:
            return jsonify({
                "habilitado": False,
                "status": "DENEGADO",
                "mensaje": motivo_denegacion,
                "socio": payload_socio,
            }), 200

        return jsonify({
            "habilitado": True,
            "status": "ADVERTENCIA" if advertencia else "PERMITIDO",
            "advertencia": bool(advertencia),
            "mensaje": advertencia or f"Bienvenido/a · {nombre_disciplina}",
            "socio": payload_socio,
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /ingresos/verificar: {e}")
        return jsonify({
            "habilitado": False,
            "mensaje": "Error interno al verificar el ingreso"
        }), 500


@ingresos_bp.route('/hoy', methods=['GET'])
@token_required
def get_ingresos_hoy():
    """Devuelve los ingresos del día calendario actual para el monitor en vivo."""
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

        inicio_hoy_utc = _inicio_dia_local_utc()

        registros = (
            db.session.query(Ingreso, Socio)
            .outerjoin(Socio, Ingreso.socio_id == Socio.id)
            .filter(
                Ingreso.club_id == club_id,
                Ingreso.fecha_hora >= inicio_hoy_utc,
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

            resultado.append({
                "id": ingreso.id,
                "socio_id": ingreso.socio_id,
                "numero_socio": socio.numero_socio if socio else None,
                "nombre": socio.nombre_apellido if socio else "Desconocido",
                "disciplina": ingreso.disciplina,
                "metodo_acceso": ingreso.metodo_acceso,
                "resultado": estado,
                "motivo": ingreso.motivo,
                "fecha_hora": ingreso.fecha_hora.isoformat() if ingreso.fecha_hora else None,
            })

        return jsonify({
            "total": len(registros),
            "permitidos": permitidos,
            "denegados": denegados,
            "ingresos": resultado,
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /ingresos/hoy: {e}")
        return jsonify({"error": "Error interno al obtener los ingresos del día"}), 500


@ingresos_bp.route('', methods=['GET'])
@token_required
def get_historial_ingresos():
    """Historial paginado de ingresos para auditoría del club."""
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
                "nombre": socio.nombre_apellido if socio else "Desconocido",
                "disciplina": ingreso.disciplina,
                "metodo_acceso": ingreso.metodo_acceso,
                "resultado": ingreso.resultado,
                "motivo": ingreso.motivo,
                "fecha_hora": ingreso.fecha_hora.isoformat() if ingreso.fecha_hora else None,
            }
            for ingreso, socio in registros
        ]

        return jsonify({
            "page": page,
            "per_page": per_page,
            "total": total_registros,
            "ingresos": items,
        }), 200

    except ValueError:
        return jsonify({"error": "Formato de fecha inválido. Use YYYY-MM-DD"}), 400
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en get_historial_ingresos: {e}")
        return jsonify({"error": "Error interno al consultar el historial"}), 500