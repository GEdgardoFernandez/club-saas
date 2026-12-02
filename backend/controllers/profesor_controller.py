# ──────────────────────────────────────────────
# backend/controllers/profesor_controller.py
# Controlador de profesores (Multi-Tenant)
# Protegido por JWT, roles y baja lógica para preservar historial
# ──────────────────────────────────────────────

from flask import Blueprint, request, jsonify, g
from sqlalchemy.exc import IntegrityError
from config.database import db
from models.profesor import Profesor
from models.disciplina import Disciplina
from middlewares.auth_middleware import token_required, roles_allowed

profesores_bp = Blueprint('profesores_bp', __name__)


@profesores_bp.route('/profesores', methods=['GET'])
@token_required
def listar_profesores():
    """
    Devuelve los profesores activos del club autenticado.
    Query param opcional: ?incluir_inactivos=true
    """
    try:
        club_id = g.current_user['club_id']
        incluir_inactivos = request.args.get('incluir_inactivos', 'false').lower() == 'true'

        query = Profesor.query.filter_by(club_id=club_id)
        if not incluir_inactivos:
            query = query.filter_by(activo=True)

        profesores = query.order_by(Profesor.nombre_apellido.asc()).all()
        return jsonify([p.to_dict() for p in profesores]), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al listar profesores: {e}")
        return jsonify({"error": "Error interno al obtener los profesores"}), 500


@profesores_bp.route('/profesores', methods=['POST'])
@token_required
@roles_allowed(['ADMIN'])
def crear_profesor():
    """
    Crea un nuevo profesor asociado exclusivamente al club del administrador.
    """
    try:
        club_id = g.current_user['club_id']
        datos = request.get_json(silent=True) or {}

        campos_obligatorios = ['nombre_apellido', 'numero_personal', 'dni']
        for campo in campos_obligatorios:
            if not str(datos.get(campo, '')).strip():
                return jsonify({"error": f"El campo '{campo}' es obligatorio"}), 400

        dni_limpio = str(datos['dni']).strip()
        numero_personal = str(datos['numero_personal']).strip()
        nombre_apellido = str(datos['nombre_apellido']).strip()
        disciplina_id = datos.get('disciplina_id')

        # Verifica que la disciplina exista y pertenezca a este mismo club
        if disciplina_id:
            disciplina = Disciplina.query.filter_by(id=disciplina_id, club_id=club_id).first()
            if not disciplina:
                return jsonify({"error": "La disciplina seleccionada no pertenece a este club"}), 400

        # Verifica duplicados dentro del mismo club (permite que el mismo profesor trabaje en otros clubes)
        duplicado = Profesor.query.filter(
            Profesor.club_id == club_id,
            (Profesor.dni == dni_limpio) | (Profesor.numero_personal == numero_personal)
        ).first()
        if duplicado:
            return jsonify({
                "error": "Ya existe un profesor registrado en este club con ese DNI o número de personal"
            }), 409

        nuevo_profesor = Profesor(
            club_id=club_id,
            nombre_apellido=nombre_apellido,
            numero_personal=numero_personal,
            dni=dni_limpio,
            disciplina_id=disciplina_id,
            activo=True
        )

        db.session.add(nuevo_profesor)
        db.session.commit()

        return jsonify({
            "mensaje": "Profesor creado con éxito",
            "profesor": nuevo_profesor.to_dict()
        }), 201

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Conflicto de datos: DNI o número de personal duplicado en el club"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al crear profesor: {e}")
        return jsonify({"error": "Error interno al guardar el profesor"}), 500


@profesores_bp.route('/profesores/<int:id>', methods=['PUT'])
@token_required
@roles_allowed(['ADMIN'])
def editar_profesor(id):
    """
    Actualiza los datos de un profesor perteneciente al club autenticado.
    """
    try:
        club_id = g.current_user['club_id']
        profesor = Profesor.query.filter_by(id=id, club_id=club_id).first()
        if not profesor:
            return jsonify({"error": "Profesor no encontrado en esta institución"}), 404

        datos = request.get_json(silent=True) or {}

        if 'nombre_apellido' in datos and str(datos['nombre_apellido']).strip():
            profesor.nombre_apellido = str(datos['nombre_apellido']).strip()
        if 'numero_personal' in datos and str(datos['numero_personal']).strip():
            profesor.numero_personal = str(datos['numero_personal']).strip()
        if 'dni' in datos and str(datos['dni']).strip():
            profesor.dni = str(datos['dni']).strip()
        if 'activo' in datos:
            profesor.activo = bool(datos['activo'])

        if 'disciplina_id' in datos:
            nueva_disc_id = datos['disciplina_id']
            if nueva_disc_id is not None:
                disciplina = Disciplina.query.filter_by(id=nueva_disc_id, club_id=club_id).first()
                if not disciplina:
                    return jsonify({"error": "La disciplina no pertenece a este club"}), 400
            profesor.disciplina_id = nueva_disc_id

        db.session.commit()
        return jsonify({
            "mensaje": "Profesor actualizado correctamente",
            "profesor": profesor.to_dict()
        }), 200

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Ya existe otro profesor en este club con ese DNI o número de personal"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al editar profesor: {e}")
        return jsonify({"error": "Error interno al actualizar el profesor"}), 500


@profesores_bp.route('/profesores/<int:id>', methods=['DELETE'])
@token_required
@roles_allowed(['ADMIN'])
def eliminar_profesor(id):
    """
    Desactiva (baja lógica) al profesor para conservar intacto su historial
    de asistencias y liquidaciones de días trabajados.
    """
    try:
        club_id = g.current_user['club_id']
        profesor = Profesor.query.filter_by(id=id, club_id=club_id).first()
        if not profesor:
            return jsonify({"error": "Profesor no encontrado en esta institución"}), 404

        profesor.activo = False
        db.session.commit()
        return jsonify({"mensaje": "Profesor desactivado correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al desactivar profesor: {e}")
        return jsonify({"error": "Error interno al desactivar el profesor"}), 500