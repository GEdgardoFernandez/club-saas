# ──────────────────────────────────────────────
# backend/routes/usuarios.py
# Gestión de usuarios (ADMIN / RECEPCIONISTA) por club
# Aislado por club_id, con control de cupos por plan y baja lógica
# ──────────────────────────────────────────────

from flask import Blueprint, request, jsonify, g
from sqlalchemy.exc import IntegrityError
from werkzeug.security import generate_password_hash
from config.database import db
from models.club import Club
from models.usuario import Usuario
from middlewares.auth_middleware import token_required, roles_allowed

usuarios_bp = Blueprint('usuarios_bp', __name__, url_prefix='/usuarios')

ROLES_PERMITIDOS_CLUB = {'ADMIN', 'RECEPCIONISTA'}

LIMITES_USUARIOS_POR_PLAN = {
    'BASICO': 1,
    'INTERMEDIO': 5,
    'AVANZADO': None,
}


def _verificar_cupo_usuarios(club: Club):
    plan = (getattr(club, 'plan_saas', 'BASICO') or 'BASICO').upper()
    if plan == 'BASICO':
        return False, "La gestión de múltiples operadores requiere Plan Intermedio o Avanzado."

    limite = LIMITES_USUARIOS_POR_PLAN.get(plan)
    if limite is not None:
        activos = Usuario.query.filter_by(club_id=club.id, activo=True).count()
        if activos >= limite:
            return False, f"Alcanzaste el límite de {limite} usuarios activos para el plan {plan}."

    return True, None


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
            .order_by(Usuario.activo.desc(), Usuario.id.asc())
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
        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 403

        permitido, msg_plan = _verificar_cupo_usuarios(club)
        if not permitido:
            return jsonify({"error": msg_plan, "codigo": "LIMITE_PLAN_ALCANZADO"}), 403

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


@usuarios_bp.route('/<int:id>', methods=['PUT'])
@token_required
@roles_allowed(['ADMIN'])
def actualizar_usuario(id):
    """Modifica datos, rol, contraseña o estado activo de un usuario del club."""
    try:
        club_id = g.current_user['club_id']
        usuario_actual_id = g.current_user['user_id']

        usuario = Usuario.query.filter_by(id=id, club_id=club_id).first()
        if not usuario:
            return jsonify({"error": "Usuario no encontrado en esta institución"}), 404

        datos = request.get_json(silent=True) or {}

        if 'activo' in datos:
            nuevo_activo = bool(datos['activo'])
            if id == usuario_actual_id and not nuevo_activo:
                return jsonify({"error": "No podés desactivar tu propio usuario"}), 400

            if nuevo_activo and not usuario.activo:
                club = db.session.get(Club, club_id)
                if club:
                    permitido, msg_plan = _verificar_cupo_usuarios(club)
                    if not permitido:
                        return jsonify({"error": msg_plan, "codigo": "LIMITE_PLAN_ALCANZADO"}), 403

            usuario.activo = nuevo_activo

        if 'nombre' in datos and str(datos['nombre']).strip():
            usuario.nombre = str(datos['nombre']).strip()

        if 'email' in datos and str(datos['email']).strip():
            nuevo_email = str(datos['email']).strip().lower()
            if nuevo_email != usuario.email:
                if Usuario.query.filter_by(email=nuevo_email).first():
                    return jsonify({"error": "Ese correo electrónico ya está en uso"}), 409
                usuario.email = nuevo_email

        if 'rol' in datos and str(datos['rol']).strip():
            nuevo_rol = str(datos['rol']).strip().upper()
            if nuevo_rol not in ROLES_PERMITIDOS_CLUB:
                return jsonify({"error": "Rol inválido. Use ADMIN o RECEPCIONISTA"}), 400
            if id == usuario_actual_id and nuevo_rol != 'ADMIN':
                return jsonify({"error": "No podés quitarte el rol de Administrador a vos mismo"}), 400
            usuario.rol = nuevo_rol

        if datos.get('password'):
            nueva_pass = str(datos['password'])
            if len(nueva_pass) < 6:
                return jsonify({"error": "La nueva contraseña debe tener al menos 6 caracteres"}), 400
            usuario.password = generate_password_hash(nueva_pass)

        db.session.commit()
        return jsonify({
            "mensaje": "Usuario actualizado correctamente",
            "usuario": usuario.to_dict()
        }), 200

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "El correo electrónico ya está registrado"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en PUT /usuarios/{id}: {e}")
        return jsonify({"error": "Error interno al actualizar el usuario"}), 500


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