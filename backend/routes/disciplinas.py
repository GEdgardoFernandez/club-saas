# ──────────────────────────────────────────────
# backend/routes/disciplinas.py
# Gestión de disciplinas, categorías y aranceles individuales por club
# ──────────────────────────────────────────────

from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request, g
from config.database import db
from models.disciplina import Disciplina
from middlewares.auth_middleware import token_required, roles_allowed

disciplinas_bp = Blueprint('disciplinas', __name__, url_prefix='/disciplinas')


def _parsear_monto(valor, default=Decimal('0')):
    if valor is None or valor == '':
        return default, None
    try:
        monto = Decimal(str(valor))
    except (InvalidOperation, ValueError):
        return None, "Monto inválido"
    if monto < Decimal('0'):
        return None, "El monto no puede ser negativo"
    return monto, None


def _normalizar_categorias_con_precio(raw, monto_base: Decimal):
    """
    Convierte strings, listas de strings o listas de dicts {nombre, monto}
    en una lista normalizada de dicts [{'nombre': str, 'monto': Decimal}].
    """
    if not raw:
        return []

    if isinstance(raw, str):
        items = [{"nombre": c.strip(), "monto": monto_base} for c in raw.split(',')]
    elif isinstance(raw, list):
        items = []
        for elem in raw:
            if isinstance(elem, dict):
                nom = str(elem.get('nombre') or elem.get('categoria') or '').strip()
                m, err = _parsear_monto(
                    elem.get('monto') if 'monto' in elem else elem.get('precio_mensual'),
                    default=monto_base,
                )
                if err:
                    m = monto_base
                items.append({"nombre": nom, "monto": m})
            else:
                items.append({"nombre": str(elem).strip(), "monto": monto_base})
    else:
        return []

    vistos = set()
    resultado = []
    for item in items:
        nom = item["nombre"]
        if nom and nom.lower() not in vistos:
            vistos.add(nom.lower())
            resultado.append({"nombre": nom, "monto": item["monto"]})
    return resultado


@disciplinas_bp.route('', methods=['GET'])
@token_required
def obtener_todas_las_disciplinas():
    try:
        club_id = g.current_user['club_id']
        incluir_inactivas = request.args.get('incluir_inactivas', 'false').lower() == 'true'

        query = Disciplina.query.filter_by(club_id=club_id)
        if not incluir_inactivas:
            query = query.filter_by(activo=True)

        lista = query.order_by(
            Disciplina.nombre.asc(),
            Disciplina.rama.asc(),
            Disciplina.id.asc(),
        ).all()

        return jsonify([d.to_dict() for d in lista]), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al obtener disciplinas: {e}")
        return jsonify({"error": "Error interno al obtener las disciplinas"}), 500


@disciplinas_bp.route('', methods=['POST'])
@token_required
@roles_allowed(['ADMIN'])
def crear_disciplina():
    """
    Crea una disciplina con sus categorías y el arancel específico de cada una
    (permite arancel = 0 para categorías becadas como Primera o Reserva).
    """
    try:
        club_id = g.current_user['club_id']
        datos = request.get_json(silent=True) or {}

        nombre = str(datos.get('nombre', '')).strip()
        if not nombre:
            return jsonify({"error": "El nombre de la disciplina es obligatorio"}), 400

        valor_base = datos.get('precio_mensual') if 'precio_mensual' in datos else datos.get('monto', 0)
        monto_base, err_monto = _parsear_monto(valor_base, default=Decimal('0'))
        if err_monto:
            return jsonify({"error": err_monto}), 400

        rama = str(datos.get('rama', '')).strip() or None
        plan = str(datos.get('plan', '')).strip() or None

        categorias_items = _normalizar_categorias_con_precio(datos.get('categorias'), monto_base)
        categoria_unica = str(datos.get('categoria', '')).strip() or None
        if not categorias_items and categoria_unica:
            categorias_items = [{"nombre": categoria_unica, "monto": monto_base}]

        nombres_cats = [c["nombre"] for c in categorias_items]
        creadas = []

        if categorias_items:
            for item in categorias_items:
                cat_nombre = item["nombre"]
                cat_monto = item["monto"]

                existente = Disciplina.query.filter(
                    Disciplina.club_id == club_id,
                    db.func.lower(Disciplina.nombre) == nombre.lower(),
                    db.func.lower(Disciplina.categoria) == cat_nombre.lower(),
                ).first()

                if existente:
                    existente.monto = cat_monto
                    existente.categorias = nombres_cats
                    existente.activo = True
                    creadas.append(existente)
                else:
                    nueva = Disciplina(
                        club_id=club_id,
                        nombre=nombre,
                        rama=rama,
                        categoria=cat_nombre,
                        categorias=nombres_cats,
                        plan=plan,
                        monto=cat_monto,
                        activo=True,
                    )
                    db.session.add(nueva)
                    creadas.append(nueva)
        else:
            existente_sin_cat = Disciplina.query.filter(
                Disciplina.club_id == club_id,
                db.func.lower(Disciplina.nombre) == nombre.lower(),
                Disciplina.categoria.is_(None),
            ).first()

            if existente_sin_cat:
                existente_sin_cat.monto = monto_base
                existente_sin_cat.activo = True
                creadas.append(existente_sin_cat)
            else:
                nueva = Disciplina(
                    club_id=club_id,
                    nombre=nombre,
                    rama=rama,
                    categoria=None,
                    categorias=[],
                    plan=plan,
                    monto=monto_base,
                    activo=True,
                )
                db.session.add(nueva)
                creadas.append(nueva)

        db.session.commit()
        return jsonify({
            "mensaje": "Disciplina y aranceles guardados correctamente",
            "disciplina": creadas[0].to_dict(),
            "registros": [d.to_dict() for d in creadas],
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al crear disciplina: {e}")
        return jsonify({"error": "Error interno al crear la disciplina"}), 500


@disciplinas_bp.route('/<int:id>', methods=['PUT'])
@token_required
@roles_allowed(['ADMIN'])
def actualizar_disciplina(id):
    """
    Actualiza individualmente una categoría/arancel específico sin pisar
    los aranceles de las demás categorías de la misma disciplina.
    """
    try:
        club_id = g.current_user['club_id']
        disciplina = Disciplina.query.filter_by(id=id, club_id=club_id).first()
        if not disciplina:
            return jsonify({"error": "Categoría o disciplina no encontrada"}), 404

        datos = request.get_json(silent=True) or {}

        if 'nombre' in datos and str(datos['nombre']).strip():
            disciplina.nombre = str(datos['nombre']).strip()

        if 'categoria' in datos:
            disciplina.categoria = str(datos['categoria']).strip() or None

        if 'rama' in datos:
            disciplina.rama = str(datos['rama']).strip() or None

        if 'precio_mensual' in datos or 'monto' in datos:
            valor = datos.get('precio_mensual') if 'precio_mensual' in datos else datos.get('monto')
            nuevo_monto, err_monto = _parsear_monto(valor, default=Decimal('0'))
            if err_monto:
                return jsonify({"error": err_monto}), 400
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
    """Desactiva (baja lógica) una categoría específica de la disciplina."""
    try:
        club_id = g.current_user['club_id']
        disciplina = Disciplina.query.filter_by(id=id, club_id=club_id).first()
        if not disciplina:
            return jsonify({"error": "Categoría o disciplina no encontrada"}), 404

        disciplina.activo = False
        db.session.commit()
        return jsonify({"mensaje": "Categoría desactivada correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al desactivar disciplina: {e}")
        return jsonify({"error": "Error interno al desactivar la categoría"}), 500