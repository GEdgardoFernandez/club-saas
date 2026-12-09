# ──────────────────────────────────────────────
# backend/routes/socios.py
# Gestión de socios, fotos en Supabase Storage y control de acceso
# Aislado por club_id para arquitectura Multi-Tenant
# ──────────────────────────────────────────────

import base64
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify, g
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from config.database import db
from config.supabase import subir_archivo_club, obtener_url_firmada
from models.club import Club
from models.socio import Socio, EstadoSocio, expirar_socios_vencidos
from models.disciplina import Disciplina
from models.cuota import Cuota, TipoCuota, EstadoCuota
from models.ingreso import Ingreso
from middlewares.auth_middleware import token_required, roles_allowed

socios_bp = Blueprint('socios', __name__, url_prefix='/socios')

LIMITES_SOCIOS_POR_PLAN = {
    'BASICO': 150,
    'INTERMEDIO': 500,
    'AVANZADO': None,
}


def verificar_limite_socios(club: Club):
    """Valida si el club alcanzó el máximo de socios activos permitidos por su plan."""
    plan = (getattr(club, 'plan_saas', 'BASICO') or 'BASICO').upper()
    limite = LIMITES_SOCIOS_POR_PLAN.get(plan)

    if limite is not None:
        total_activos = Socio.query.filter_by(club_id=club.id, activo=True).count()
        if total_activos >= limite:
            return False, (
                f"Alcanzaste el límite de {limite} socios activos del plan {plan}. "
                "Actualizá tu plan para seguir incorporando socios."
            )

    return True, None


def normalizar_disciplina_texto(valor):
    """Normaliza texto de disciplina para evitar duplicados como 'voley' / 'Voley' / 'Vóley'."""
    if not valor:
        return None
    sin_acentos = (
        unicodedata.normalize('NFKD', str(valor).strip().lower())
        .encode('ascii', 'ignore')
        .decode('utf-8')
    )
    mapeo = {
        'voley': 'Vóley',
        'gimnasio': 'Gimnasio',
        'newcom': 'Newcom',
    }
    if sin_acentos in mapeo:
        return mapeo[sin_acentos]
    if sin_acentos in ('ninguno', ''):
        return None
    return str(valor).strip()


def generar_numero_socio(club: Club) -> str:
    """Calcula el próximo número correlativo dentro del club usando su prefijo."""
    prefijo = (club.prefijo_socio or club.slug[:3] or 'SOC').upper()
    socios_del_club = Socio.query.filter(
        Socio.club_id == club.id,
        Socio.numero_socio.ilike(f'{prefijo}%')
    ).all()

    numeros_existentes = []
    for s in socios_del_club:
        match = re.search(r'\d+', s.numero_socio or '')
        if match:
            numeros_existentes.append(int(match.group()))

    siguiente = max(numeros_existentes) + 1 if numeros_existentes else 1
    return f"{prefijo}{siguiente}"


def _procesar_foto_socio(club_id: int, foto_entrada: str | None) -> str | None:
    """Sube imagen base64 a Supabase Storage bajo la carpeta del club o conserva URL/ruta."""
    if not foto_entrada:
        return None

    if foto_entrada.startswith('data:image'):
        _, datos_imagen = foto_entrada.split(',', 1)
        archivo_binario = base64.b64decode(datos_imagen)
        return subir_archivo_club(
            club_id=club_id,
            carpeta="socios",
            file_bytes=archivo_binario,
            extension="jpg",
            content_type="image/jpeg"
        )

    return foto_entrada.strip()


def _serializar_socio(socio: Socio) -> dict:
    data = socio.to_dict()
    if socio.foto_url and not socio.foto_url.startswith(('http://', 'https://')):
        data["foto_url_firmada"] = obtener_url_firmada(socio.foto_url)
    else:
        data["foto_url_firmada"] = socio.foto_url
    return data


@socios_bp.route('', methods=['GET'])
@token_required
def obtener_todos_los_socios():
    """Lista los socios activos del club autenticado tras expirar cuotas vencidas."""
    try:
        club_id = g.current_user['club_id']
        expirar_socios_vencidos(club_id)

        incluir_inactivos = request.args.get('incluir_inactivos', 'false').lower() == 'true'
        query = Socio.query.filter_by(club_id=club_id)
        if not incluir_inactivos:
            query = query.filter(Socio.activo.is_(True))

        lista_socios = query.order_by(Socio.id.desc()).all()
        return jsonify([_serializar_socio(socio) for socio in lista_socios]), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /socios: {e}")
        return jsonify({"error": "Error interno al obtener el listado de socios"}), 500


@socios_bp.route('', methods=['POST'])
@token_required
def registrar_socio():
    """Registra un nuevo socio en el club autenticado, sube su foto y genera cuota inicial si corresponde."""
    try:
        club_id = g.current_user['club_id']
        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 403

        # ── Validación de límite de socios del Plan SaaS ──
        permitido, msg_limite = verificar_limite_socios(club)
        if not permitido:
            return jsonify({
                "error": msg_limite,
                "codigo": "LIMITE_PLAN_ALCANZADO"
            }), 403

        datos = request.get_json(silent=True) or {}
        if not datos:
            return jsonify({"error": "No se recibieron datos"}), 400

        nombre_raw = str(datos.get('nombre') or datos.get('nombre_apellido') or '').strip()
        apellido_raw = str(datos.get('apellido') or '').strip()
        dni_raw = str(datos.get('dni') or '').strip()

        if not nombre_raw or not dni_raw:
            return jsonify({"error": "Los campos 'nombre' y 'dni' son obligatorios"}), 400

        duplicado = Socio.query.filter_by(club_id=club_id, dni=dni_raw).first()
        if duplicado:
            return jsonify({
                "error": f"Ya existe un socio registrado con el DNI {dni_raw} en este club"
            }), 409

        fecha_nacimiento_valida = None
        fecha_nacimiento_str = datos.get('fecha_nacimiento')
        if fecha_nacimiento_str:
            fecha_nacimiento_valida = datetime.strptime(fecha_nacimiento_str, '%Y-%m-%d').date()

        id_disciplina = datos.get('disciplina_id')
        disciplina_db = None
        if id_disciplina:
            disciplina_db = Disciplina.query.filter_by(id=int(id_disciplina), club_id=club_id).first()
            if not disciplina_db:
                return jsonify({"error": "La disciplina seleccionada no pertenece a este club"}), 400

        foto_raw = datos.get('foto') or datos.get('foto_url')
        try:
            ruta_foto = _procesar_foto_socio(club_id, foto_raw)
        except Exception as img_err:
            print(f"⚠️ Error procesando imagen de socio: {img_err}")
            return jsonify({"error": "No se pudo procesar o subir la imagen del socio"}), 400

        ahora_utc = datetime.now(timezone.utc)
        vencimiento_inicial = (ahora_utc + timedelta(days=club.dias_aviso_vencimiento or 10)).date()

        nombre_final = nombre_raw
        apellido_final = apellido_raw
        if not apellido_final and ' ' in nombre_raw and not datos.get('nombre'):
            partes = nombre_raw.split(' ', 1)
            nombre_final, apellido_final = partes[0], partes[1]

        nuevo_socio = Socio(
            club_id=club_id,
            numero_socio=generar_numero_socio(club),
            nombre=nombre_final,
            apellido=apellido_final,
            dni=dni_raw,
            fecha_nacimiento=fecha_nacimiento_valida,
            fecha_vencimiento=vencimiento_inicial,
            foto_url=ruta_foto,
            email=str(datos.get('email') or '').strip() or None,
            telefono=str(datos.get('telefono') or '').strip() or None,
            rama=datos.get('rama') or (disciplina_db.rama if disciplina_db else None),
            categoria=datos.get('categoria') or (disciplina_db.categoria if disciplina_db else None),
            plan_gimnasio=datos.get('plan_gimnasio') or (disciplina_db.plan if disciplina_db else None),
            tipo_socio=str(datos.get('tipo_socio') or 'REGULAR').upper(),
            apto_medico=bool(datos.get('apto_medico', False)),
            apto_comportamiento=bool(datos.get('apto_comportamiento', True)),
            disciplina_id=disciplina_db.id if disciplina_db else None,
            disciplina=(
                disciplina_db.nombre
                if disciplina_db
                else normalizar_disciplina_texto(datos.get('disciplina'))
            ),
            estado_dinamico=EstadoSocio.HABILITADO,
            estado=str(datos.get('estado') or 'HABILITADO').upper(),
            activo=True,
            created_at=ahora_utc
        )

        db.session.add(nuevo_socio)
        db.session.flush()

        # Solo genera cuota inicial adeudada si la categoría tiene arancel mayor a $0
        if disciplina_db and Decimal(str(disciplina_db.monto or 0)) > Decimal('0'):
            es_gimnasio = (
                bool(disciplina_db.plan)
                or "gimnasio" in (disciplina_db.nombre or "").lower()
                or "gym" in (disciplina_db.nombre or "").lower()
            )
            tipo_cuota_inicial = (
                TipoCuota.MEMBRESIA_GIMNASIO if es_gimnasio else TipoCuota.MENSUAL_SOCIO
            )
            cuota_inicial = Cuota(
                club_id=club_id,
                socio_id=nuevo_socio.id,
                tipo_cuota=tipo_cuota_inicial,
                monto=disciplina_db.monto,
                estado=EstadoCuota.ADEUDADO,
                fecha_vencimiento=vencimiento_inicial,
                mes=ahora_utc.strftime("%Y-%m")
            )
            db.session.add(cuota_inicial)

        db.session.commit()

        return jsonify({
            "mensaje": "Socio inscrito con éxito",
            "socio": _serializar_socio(nuevo_socio)
        }), 201

    except ValueError:
        db.session.rollback()
        return jsonify({"error": "El formato de fecha debe ser YYYY-MM-DD"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Ya existe un socio registrado con ese DNI o número en este club"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /socios: {e}")
        return jsonify({"error": "Error interno al procesar la inscripción"}), 500


@socios_bp.route('/verificar/<valor>', methods=['GET'])
@token_required
def verificar_socio(valor):
    """Verifica el acceso de un socio del club autenticado por DNI, QR o número de socio."""
    try:
        club_id = g.current_user['club_id']
        expirar_socios_vencidos(club_id)

        valor_limpio = str(valor).strip()
        socio = Socio.query.filter(
            Socio.club_id == club_id,
            Socio.activo.is_(True),
            or_(
                Socio.dni == valor_limpio,
                Socio.codigo_qr == valor_limpio,
                Socio.numero_socio == valor_limpio.upper()
            )
        ).first()

        if not socio:
            return jsonify({"habilitado": False, "mensaje": "Socio no registrado en este club."}), 404

        if socio.codigo_qr == valor_limpio:
            metodo = 'qr'
        elif socio.numero_socio == valor_limpio.upper():
            metodo = 'numero_socio'
        else:
            metodo = 'dni'

        socio.actualizar_estado()

        estado_normalizado = (
            socio.estado_dinamico.value
            if hasattr(socio.estado_dinamico, 'value')
            else str(socio.estado or '')
        ).upper().strip()

        cuota_al_dia = estado_normalizado in {'HABILITADO', 'AL DIA', 'AL DÍA', 'SUSPENDIDO'}
        tiene_apto_medico = bool(socio.apto_medico)
        tiene_apto_comportamiento = bool(socio.apto_comportamiento)
        todo_en_regla = cuota_al_dia and tiene_apto_medico and tiene_apto_comportamiento

        motivos = []
        if not todo_en_regla:
            if not cuota_al_dia:
                motivos.append("Posee deuda en su cuota")
            if not tiene_apto_medico:
                motivos.append("Falta presentar Apto Médico")
            if not tiene_apto_comportamiento:
                motivos.append("Falta firmar Apto de Comportamiento")
            mensaje_respuesta = f"Ingreso Denegado a {socio.nombre_apellido}. Motivo: {', '.join(motivos)}."
        else:
            mensaje_respuesta = f"¡Acceso Permitido! Bienvenido, {socio.nombre_apellido}."

        nuevo_ingreso = Ingreso(
            club_id=club_id,
            socio_id=socio.id,
            disciplina=socio.disciplina or "Sin Disciplina",
            metodo_acceso=metodo,
            resultado='permitido' if todo_en_regla else 'denegado',
            motivo=", ".join(motivos) if motivos else None,
            fecha_hora=datetime.now(timezone.utc)
        )
        db.session.add(nuevo_ingreso)
        db.session.commit()

        return jsonify({
            "habilitado": todo_en_regla,
            "mensaje": mensaje_respuesta,
            "socio": _serializar_socio(socio)
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /socios/verificar/{valor}: {e}")
        return jsonify({"error": "Error interno al verificar el socio"}), 500


@socios_bp.route('/<int:socio_id>', methods=['PUT'])
@token_required
def modificar_socio(socio_id):
    """Actualiza datos personales, aptos, estado y foto de un socio del club autenticado."""
    try:
        club_id = g.current_user['club_id']
        socio = Socio.query.filter_by(id=socio_id, club_id=club_id).first()
        if not socio:
            return jsonify({"error": "Socio no encontrado en esta institución"}), 404

        datos = request.get_json(silent=True) or {}
        if not datos:
            return jsonify({"error": "No se proporcionaron datos para actualizar"}), 400

        # Si se intenta reactivar un socio dado de baja, validar límite del plan
        if 'activo' in datos and bool(datos['activo']) and not socio.activo:
            club = db.session.get(Club, club_id)
            if club:
                permitido, msg_limite = verificar_limite_socios(club)
                if not permitido:
                    return jsonify({
                        "error": msg_limite,
                        "codigo": "LIMITE_PLAN_ALCANZADO"
                    }), 403

        if 'nombre' in datos and datos['nombre'] is not None:
            socio.nombre = str(datos['nombre']).strip()
        if 'apellido' in datos and datos['apellido'] is not None:
            socio.apellido = str(datos['apellido']).strip()
        if 'dni' in datos and datos['dni'] is not None:
            socio.dni = str(datos['dni']).strip()
        if 'email' in datos:
            socio.email = str(datos['email']).strip() or None if datos['email'] else None
        if 'telefono' in datos:
            socio.telefono = str(datos['telefono']).strip() or None if datos['telefono'] else None
        if 'categoria' in datos:
            socio.categoria = datos['categoria']
        if 'plan_gimnasio' in datos:
            socio.plan_gimnasio = datos['plan_gimnasio']
        if 'rama' in datos:
            socio.rama = datos['rama']

        if 'disciplina_id' in datos and datos['disciplina_id']:
            disciplina_db = Disciplina.query.filter_by(id=int(datos['disciplina_id']), club_id=club_id).first()
            if not disciplina_db:
                return jsonify({"error": "La disciplina seleccionada no pertenece a este club"}), 400
            socio.disciplina_id = disciplina_db.id
            socio.disciplina = disciplina_db.nombre
            if disciplina_db.rama:
                socio.rama = disciplina_db.rama

        if 'foto' in datos or 'foto_url' in datos:
            nueva_foto = datos.get('foto') or datos.get('foto_url')
            socio.foto_url = _procesar_foto_socio(club_id, nueva_foto)

        if 'apto_medico' in datos:
            socio.apto_medico = bool(datos['apto_medico'])

        if 'apto_comportamiento' in datos:
            socio.apto_comportamiento = bool(datos['apto_comportamiento'])

        if 'activo' in datos:
            socio.activo = bool(datos['activo'])

        if 'estado' in datos and datos['estado']:
            nuevo_estado_str = str(datos['estado']).upper().strip()
            socio.estado = nuevo_estado_str
            if nuevo_estado_str in EstadoSocio.__members__:
                socio.estado_dinamico = EstadoSocio[nuevo_estado_str]

        db.session.commit()
        return jsonify({
            "mensaje": "Socio actualizado correctamente",
            "socio": _serializar_socio(socio)
        }), 200

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Ya existe otro socio en el club con ese DNI"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en PUT /socios/{socio_id}: {e}")
        return jsonify({"error": "Error interno al actualizar el socio"}), 500


@socios_bp.route('/<int:socio_id>', methods=['DELETE'])
@token_required
@roles_allowed(['ADMIN'])
def eliminar_socio(socio_id):
    """Desactiva (baja lógica) a un socio del club sin eliminar su historial."""
    try:
        club_id = g.current_user['club_id']
        socio = Socio.query.filter_by(id=socio_id, club_id=club_id).first()
        if not socio:
            return jsonify({"error": "Socio no encontrado en esta institución"}), 404

        socio.activo = False
        db.session.commit()
        return jsonify({"mensaje": "Socio desactivado correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en DELETE /socios/{socio_id}: {e}")
        return jsonify({"error": "Error interno al desactivar el socio"}), 500


@socios_bp.route('/buscar/<dni>', methods=['GET'])
@token_required
def verificar_por_dni(dni):
    """Busca un socio por DNI dentro del club autenticado y adjunta su cuota pendiente o arancel."""
    try:
        club_id = g.current_user['club_id']
        expirar_socios_vencidos(club_id)

        socio = Socio.query.filter_by(club_id=club_id, dni=str(dni).strip()).first()
        if not socio:
            return jsonify({"error": "Socio no encontrado en este club"}), 404

        cuota_pendiente = (
            Cuota.query
            .filter_by(club_id=club_id, socio_id=socio.id, estado=EstadoCuota.ADEUDADO)
            .order_by(Cuota.fecha_vencimiento.asc())
            .first()
        )

        monto_sugerido = None
        if cuota_pendiente:
            monto_sugerido = float(cuota_pendiente.monto)
        elif socio.disciplina_id:
            disc = Disciplina.query.filter_by(id=socio.disciplina_id, club_id=club_id).first()
            if disc and disc.monto:
                monto_sugerido = float(disc.monto)

        payload = _serializar_socio(socio)
        payload["monto_sugerido"] = monto_sugerido
        payload["cuota_pendiente"] = cuota_pendiente.to_dict() if cuota_pendiente else None
        return jsonify(payload), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /socios/buscar/{dni}: {e}")
        return jsonify({"error": "Error interno al buscar el socio"}), 500