# ──────────────────────────────────────────────
# backend/routes/usuarios.py
# Gestión de usuarios (ADMIN / RECEPCIONISTA) por club
# Aislado por club_id, con contraseñas hasheadas y baja lógica
# ──────────────────────────────────────────────

from flask import Blueprint, request, jsonify, g
from sqlalchemy.exc import IntegrityError
from werkzeug.security import generate_password_hash
from config.database import db
from models.usuario import Usuario
from middlewares.auth_middleware import token_required, roles_allowed

usuarios_bp = Blueprint('usuarios_bp', __name__, url_prefix='/usuarios')

ROLES_PERMITIDOS_CLUB = {'ADMIN', 'RECEPCIONISTA'}


@usuarios_bp.route('', methods=['GET'])
@token_required
@roles_allowed(['ADMIN'])
def obtener_usuarios():
    """Devuelve los usuarios pertenecientes al club del administrador autenticado."""
    try:
        club_id = g.current_user['club_id']
        usuarios = (
            Usuario.query
            .filter_by(club_id=club_id)
            .order_by(Usuario.id.asc())
            .all()
        )
        return jsonify([u.to_dict() for u in usuarios]), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /usuarios: {e}")
        return jsonify({"error": "Error interno al obtener los usuarios"}), 500


@usuarios_bp.route('', methods=['POST'])
@token_required
@roles_allowed(['ADMIN'])
def crear_usuario():
    """Crea un nuevo usuario (ADMIN o RECEPCIONISTA) asociado al club autenticado."""
    try:
        club_id = g.current_user['club_id']
        datos = request.get_json(silent=True) or {}

        nombre = str(datos.get('nombre', '')).strip()
        email = str(datos.get('email', '')).strip().lower()
        password = str(datos.get('password', ''))
        rol = str(datos.get('rol', 'RECEPCIONISTA')).strip().upper()

        if not nombre or not email or not password:
            return jsonify({"error": "Los campos 'nombre', 'email' y 'password' son obligatorios"}), 400

        if len(password) < 6:
            return jsonify({"error": "La contraseña debe tener al menos 6 caracteres"}), 400

        if rol not in ROLES_PERMITIDOS_CLUB:
            return jsonify({
                "error": f"Rol inválido. Roles permitidos: {', '.join(ROLES_PERMITIDOS_CLUB)}"
            }), 400

        if Usuario.query.filter_by(email=email).first():
            return jsonify({"error": "El correo electrónico ya está registrado"}), 409

        nuevo_usuario = Usuario(
            club_id=club_id,
            nombre=nombre,
            email=email,
            password=generate_password_hash(password),
            rol=rol,
            activo=bool(datos.get('activo', True))
        )

        db.session.add(nuevo_usuario)
        db.session.commit()

        return jsonify({
            "mensaje": "Usuario creado con éxito",
            "usuario": nuevo_usuario.to_dict()
        }), 201

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "El correo electrónico ya está registrado"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /usuarios: {e}")
        return jsonify({"error": "Error interno al crear el usuario"}), 500


@usuarios_bp.route('/<int:id>', methods=['DELETE'])
@token_required
@roles_allowed(['ADMIN'])
def eliminar_usuario(id):
    """Desactiva (baja lógica) un usuario del club autenticado."""
    try:
        club_id = g.current_user['club_id']
        usuario_actual_id = g.current_user['user_id']

        if id == usuario_actual_id:
            return jsonify({"error": "No podés desactivar tu propio usuario"}), 400

        usuario = Usuario.query.filter_by(id=id, club_id=club_id).first()
        if not usuario:
            return jsonify({"error": "Usuario no encontrado en esta institución"}), 404

        usuario.activo = False
        db.session.commit()
        return jsonify({"mensaje": "Usuario desactivado correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en DELETE /usuarios/{id}: {e}")
        return jsonify({"error": "Error interno al desactivar el usuario"}), 500