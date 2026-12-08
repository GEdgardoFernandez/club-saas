# ──────────────────────────────────────────────
# backend/routes/superadmin.py
# Gestión comercial de Clubes, Planes y Suscripciones
# ──────────────────────────────────────────────

import re
from datetime import datetime
from flask import Blueprint, request, jsonify
from werkzeug.security import generate_password_hash
from config.database import db
from models.club import Club
from models.usuario import Usuario
from middlewares.auth_middleware import superadmin_required

superadmin_bp = Blueprint('superadmin', __name__, url_prefix='/admin')

PLANES_VALIDOS = {'BASICO', 'INTERMEDIO', 'AVANZADO'}
ESTADOS_VALIDOS = {'ACTIVO', 'SUSPENDIDO', 'VENCIDO'}


def _parse_fecha(fecha_str):
    if not fecha_str:
        return None
    try:
        return datetime.strptime(str(fecha_str)[:10], '%Y-%m-%d').date()
    except ValueError:
        return None


def _generar_prefijo(nombre: str) -> str:
    letras = re.sub(r'[^A-Za-z]', '', nombre or '').upper()
    return (letras[:3] or 'CLB').ljust(3, 'X')


@superadmin_bp.route('/clubes', methods=['GET'])
@superadmin_required
def listar_clubes():
    clubes = Club.query.order_by(Club.id.asc()).all()
    return jsonify({"clubes": [c.to_dict() for c in clubes]}), 200


@superadmin_bp.route('/clubes', methods=['POST'])
@superadmin_required
def crear_club():
    data = request.get_json(silent=True) or {}
    nombre = (data.get('nombre') or '').strip()
    slug = (data.get('slug') or '').strip().lower()

    if not nombre or not slug:
        return jsonify({"error": "Nombre y slug son obligatorios"}), 400

    if Club.query.filter_by(slug=slug).first():
        return jsonify({"error": f"Ya existe un club con el slug '{slug}'"}), 409

    plan = (data.get('plan') or data.get('plan_saas') or 'INTERMEDIO').upper()
    if plan not in PLANES_VALIDOS:
        plan = 'INTERMEDIO'

    estado = (data.get('estado_suscripcion') or 'ACTIVO').upper()
    if estado not in ESTADOS_VALIDOS:
        estado = 'ACTIVO'

    prefijo = (data.get('prefijo_socio') or _generar_prefijo(nombre)).upper()[:10]

    nuevo_club = Club(
        nombre=nombre,
        slug=slug,
        prefijo_socio=prefijo,
        plan_saas=plan,
        estado_suscripcion=estado,
        activo=(estado == 'ACTIVO'),
        vencimiento_membresia=_parse_fecha(data.get('vencimiento_membresia')),
        motivo_suspension=(data.get('motivo_suspension') or '').strip() if estado == 'SUSPENDIDO' else None,
        color_primario=data.get('color_primario') or '#0f172a',
        color_secundario=data.get('color_secundario') or '#334155',
        color_acento=data.get('color_acento') or '#0284c7',
    )

    try:
        db.session.add(nuevo_club)
        db.session.flush()

        # Si se envían credenciales iniciales desde el modal, crea el ADMIN del club
        admin_email = (data.get('admin_email') or '').strip().lower()
        admin_password = (data.get('admin_password') or '').strip()
        admin_nombre = (data.get('admin_nombre') or f"Admin {nombre}").strip()

        if admin_email and admin_password:
            if Usuario.query.filter_by(email=admin_email).first():
                db.session.rollback()
                return jsonify({"error": f"El email '{admin_email}' ya está registrado"}), 409

            nuevo_admin = Usuario(
                nombre=admin_nombre,
                email=admin_email,
                password=generate_password_hash(admin_password),
                rol='ADMIN',
                club_id=nuevo_club.id,
                activo=True,
            )
            db.session.add(nuevo_admin)

        db.session.commit()
        return jsonify({
            "mensaje": "Club creado correctamente",
            "club": nuevo_club.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": f"Error al crear el club: {str(e)}"}), 500


@superadmin_bp.route('/clubes/<int:club_id>', methods=['PUT'])
@superadmin_required
def actualizar_club(club_id):
    club = db.session.get(Club, club_id)
    if not club:
        return jsonify({"error": "Club no encontrado"}), 404

    data = request.get_json(silent=True) or {}

    if 'nombre' in data and data['nombre'].strip():
        club.nombre = data['nombre'].strip()

    if 'slug' in data and data['slug'].strip():
        nuevo_slug = data['slug'].strip().lower()
        existente = Club.query.filter(Club.slug == nuevo_slug, Club.id != club_id).first()
        if existente:
            return jsonify({"error": f"El slug '{nuevo_slug}' ya está en uso"}), 409
        club.slug = nuevo_slug

    plan = (data.get('plan') or data.get('plan_saas') or '').upper()
    if plan in PLANES_VALIDOS:
        club.plan_saas = plan

    estado = (data.get('estado_suscripcion') or '').upper()
    if estado in ESTADOS_VALIDOS:
        club.estado_suscripcion = estado
        club.activo = (estado == 'ACTIVO')
        club.motivo_suspension = (
            (data.get('motivo_suspension') or 'Falta de pago de membresía').strip()
            if estado == 'SUSPENDIDO'
            else None
        )

    if 'vencimiento_membresia' in data:
        club.vencimiento_membresia = _parse_fecha(data.get('vencimiento_membresia'))

    if 'color_primario' in data:
        club.color_primario = data['color_primario']
    if 'color_secundario' in data:
        club.color_secundario = data['color_secundario']
    if 'color_acento' in data:
        club.color_acento = data['color_acento']

    try:
        db.session.commit()
        return jsonify({
            "mensaje": "Club actualizado correctamente",
            "club": club.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": f"Error al actualizar club: {str(e)}"}), 500


@superadmin_bp.route('/clubes/<int:club_id>/estado', methods=['PATCH'])
@superadmin_required
def cambiar_estado_club(club_id):
    club = db.session.get(Club, club_id)
    if not club:
        return jsonify({"error": "Club no encontrado"}), 404

    data = request.get_json(silent=True) or {}
    nuevo_estado = (data.get('estado_suscripcion') or '').upper()
    if nuevo_estado not in ESTADOS_VALIDOS:
        return jsonify({"error": "Estado inválido"}), 400

    club.estado_suscripcion = nuevo_estado
    club.activo = (nuevo_estado == 'ACTIVO')
    club.motivo_suspension = (
        (data.get('motivo_suspension') or 'Falta de pago de membresía').strip()
        if nuevo_estado == 'SUSPENDIDO'
        else None
    )

    db.session.commit()
    return jsonify({
        "mensaje": f"Estado actualizado a {nuevo_estado}",
        "club": club.to_dict()
    }), 200


@superadmin_bp.route('/clubes/<int:club_id>', methods=['DELETE'])
@superadmin_required
def eliminar_club(club_id):
    club = db.session.get(Club, club_id)
    if not club:
        return jsonify({"error": "Club no encontrado"}), 404

    try:
        db.session.delete(club)
        db.session.commit()
        return jsonify({"mensaje": "Club eliminado correctamente"}), 200
    except Exception:
        db.session.rollback()
        return jsonify({
            "error": "No se puede eliminar un club con socios o movimientos asociados. Suspendelo en su lugar."
        }), 409