# ──────────────────────────────────────────────
# backend/routes/disciplinas.py
# Gestión de disciplinas, categorías y aranceles por club
# Aislado por club_id y protegido por roles
# ──────────────────────────────────────────────

from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request, g
from config.database import db
from models.disciplina import Disciplina
from middlewares.auth_middleware import token_required, roles_allowed

disciplinas_bp = Blueprint('disciplinas', __name__, url_prefix='/disciplinas')


@disciplinas_bp.route('', methods=['GET'])
@token_required
def obtener_todas_las_disciplinas():
    """
    Devuelve las disciplinas activas del club autenticado.
    Query param opcional: ?incluir_inactivas=true
    """
    try:
        club_id = g.current_user['club_id']
        incluir_inactivas = request.args.get('incluir_inactivas', 'false').lower() == 'true'

        query = Disciplina.query.filter_by(club_id=club_id)
        if not incluir_inactivas:
            query = query.filter_by(activo=True)

        lista_disciplinas = query.order_by(
            Disciplina.nombre.asc(),
            Disciplina.rama.asc(),
            Disciplina.categoria.asc()
        ).all()

        return jsonify([d.to_dict() for d in lista_disciplinas]), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al obtener disciplinas: {e}")
        return jsonify({"error": "Error interno al obtener las disciplinas"}), 500


@disciplinas_bp.route('', methods=['POST'])
@token_required
@roles_allowed(['ADMIN'])
def crear_disciplina():
    """
    Permite al administrador del club crear una nueva disciplina/categoría/plan
    con su arancel y límite semanal de ingresos.
    """
    try:
        club_id = g.current_user['club_id']
        datos = request.get_json(silent=True) or {}

        nombre = str(datos.get('nombre', '')).strip()
        if not nombre:
            return jsonify({"error": "El campo 'nombre' es obligatorio"}), 400

        try:
            monto = Decimal(str(datos.get('monto', 0)))
        except (InvalidOperation, ValueError):
            return jsonify({"error": "Monto inválido"}), 400

        if monto < Decimal('0'):
            return jsonify({"error": "El monto no puede ser negativo"}), 400

        limite_semanal = datos.get('limite_semanal')
        if limite_semanal is not None and limite_semanal != '':
            try:
                limite_semanal = int(limite_semanal)
                if limite_semanal < 1:
                    return jsonify({"error": "El límite semanal debe ser mayor o igual a 1"}), 400
            except (TypeError, ValueError):
                return jsonify({"error": "Límite semanal inválido"}), 400
        else:
            limite_semanal = None

        rama = str(datos.get('rama', '')).strip() or None
        categoria = str(datos.get('categoria', '')).strip() or None
        plan = str(datos.get('plan', '')).strip() or None

        nueva_disciplina = Disciplina(
            club_id=club_id,
            nombre=nombre,
            rama=rama,
            categoria=categoria,
            plan=plan,
            limite_semanal=limite_semanal,
            monto=monto,
            activo=True
        )

        db.session.add(nueva_disciplina)
        db.session.commit()

        return jsonify(nueva_disciplina.to_dict()), 201

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al crear disciplina: {e}")
        return jsonify({"error": "Error interno al crear la disciplina"}), 500


@disciplinas_bp.route('/<int:id>', methods=['PUT'])
@token_required
@roles_allowed(['ADMIN'])
def actualizar_disciplina(id):
    """
    Actualiza los datos o el arancel de una disciplina perteneciente al club autenticado.
    """
    try:
        club_id = g.current_user['club_id']
        disciplina = Disciplina.query.filter_by(id=id, club_id=club_id).first()
        if not disciplina:
            return jsonify({"error": "Disciplina no encontrada en esta institución"}), 404

        datos = request.get_json(silent=True) or {}

        if 'nombre' in datos and str(datos['nombre']).strip():
            disciplina.nombre = str(datos['nombre']).strip()

        if 'rama' in datos:
            disciplina.rama = str(datos['rama']).strip() or None

        if 'categoria' in datos:
            disciplina.categoria = str(datos['categoria']).strip() or None

        if 'plan' in datos:
            disciplina.plan = str(datos['plan']).strip() or None

        if 'limite_semanal' in datos:
            lim = datos['limite_semanal']
            if lim is None or lim == '':
                disciplina.limite_semanal = None
            else:
                try:
                    lim_int = int(lim)
                    if lim_int < 1:
                        return jsonify({"error": "El límite semanal debe ser mayor o igual a 1"}), 400
                    disciplina.limite_semanal = lim_int
                except (TypeError, ValueError):
                    return jsonify({"error": "Límite semanal inválido"}), 400

        if 'monto' in datos:
            try:
                nuevo_monto = Decimal(str(datos['monto']))
            except (InvalidOperation, ValueError):
                return jsonify({"error": "Monto inválido"}), 400

            if nuevo_monto < Decimal('0'):
                return jsonify({"error": "El monto no puede ser negativo"}), 400
            disciplina.monto = nuevo_monto

        if 'activo' in datos:
            disciplina.activo = bool(datos['activo'])

        db.session.commit()
        return jsonify(disciplina.to_dict()), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al actualizar disciplina: {e}")
        return jsonify({"error": "Error interno al actualizar la disciplina"}), 500


@disciplinas_bp.route('/<int:id>', methods=['DELETE'])
@token_required
@roles_allowed(['ADMIN'])
def eliminar_disciplina(id):
    """
    Desactiva (baja lógica) una disciplina del club para conservar
    el historial de socios y pagos asociados a ella.
    """
    try:
        club_id = g.current_user['club_id']
        disciplina = Disciplina.query.filter_by(id=id, club_id=club_id).first()
        if not disciplina:
            return jsonify({"error": "Disciplina no encontrada en esta institución"}), 404

        disciplina.activo = False
        db.session.commit()
        return jsonify({"mensaje": "Disciplina desactivada correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al desactivar disciplina: {e}")
        return jsonify({"error": "Error interno al desactivar la disciplina"}), 500