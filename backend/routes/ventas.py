from datetime import datetime, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify, g
from config.database import db
from models.club import Club
from models.socio import Socio
from models.entrada import Entrada
from middlewares.auth_middleware import token_required

ventas_bp = Blueprint('ventas_bp', __name__, url_prefix='/ventas')

PRECIOS_DEFAULT = {
    'local': Decimal('3000.00'),
    'visitante': Decimal('5000.00'),
}


def _obtener_precios_club(club: Club) -> dict:
    precio_local = getattr(club, 'precio_entrada_local', None)
    precio_visitante = getattr(club, 'precio_entrada_visitante', None)
    return {
        'local': float(precio_local) if precio_local is not None else float(PRECIOS_DEFAULT['local']),
        'visitante': float(precio_visitante) if precio_visitante is not None else float(PRECIOS_DEFAULT['visitante']),
    }


@ventas_bp.route('/entradas/config', methods=['GET'])
@token_required
def obtener_config_entradas():
    """Devuelve precios vigentes de entradas para el club autenticado."""
    try:
        club_id = g.current_user['club_id']
        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 403

        return jsonify({
            "precios": _obtener_precios_club(club),
        }), 200
    except Exception as e:
        print(f"❌ Error en GET /ventas/entradas/config: {e}")
        return jsonify({"error": "Error al obtener configuración de entradas"}), 500


@ventas_bp.route('/entradas', methods=['GET'])
@token_required
def listar_entradas():
    """Lista las ventas de entradas del club autenticado."""
    try:
        club_id = g.current_user['club_id']
        entradas = (
            Entrada.query
            .filter_by(club_id=club_id)
            .order_by(Entrada.id.desc())
            .limit(200)
            .all()
        )
        return jsonify([e.to_dict() for e in entradas]), 200
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en GET /ventas/entradas: {e}")
        return jsonify({"error": "Error interno al obtener las entradas"}), 500


@ventas_bp.route('/entradas', methods=['POST'])
@token_required
def registrar_venta_entradas():
    """Registra una venta de entradas en boletería (Local o Visitante) para el club autenticado."""
    try:
        club_id = g.current_user['club_id']
        usuario_id = g.current_user.get('user_id')

        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"error": "Institución no encontrada o inactiva"}), 403

        plan = (getattr(club, 'plan_saas', 'BASICO') or 'BASICO').upper()
        if plan == 'BASICO':
            return jsonify({
                "error": "La venta de entradas requiere Plan Intermedio o Avanzado.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403

        datos = request.get_json(silent=True) or {}

        tipo = str(datos.get('tipo', 'visitante')).strip().lower()
        if tipo not in {'local', 'visitante'}:
            return jsonify({"error": "Tipo de entrada inválido. Use 'local' o 'visitante'"}), 400

        try:
            cantidad = int(datos.get('cantidad', 1))
        except (TypeError, ValueError):
            return jsonify({"error": "Cantidad inválida"}), 400

        if cantidad < 1:
            return jsonify({"error": "La cantidad debe ser al menos 1"}), 400

        metodo_pago = str(datos.get('metodo_pago', 'EFECTIVO')).strip().upper()
        if metodo_pago not in {'EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'}:
            return jsonify({"error": "Método de pago inválido"}), 400

        if metodo_pago == 'TRANSFERENCIA' and plan != 'AVANZADO':
            return jsonify({
                "error": "El cobro por transferencia en boletería requiere Plan Avanzado.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403

        if metodo_pago == 'MERCADO_PAGO' and plan != 'AVANZADO':
            return jsonify({
                "error": "El cobro con Mercado Pago requiere Plan Avanzado.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403

        precios_club = _obtener_precios_club(club)
        precio_raw = datos.get('precio_unitario')
        if precio_raw is not None and str(precio_raw).strip() != '':
            precio_unitario = Decimal(str(precio_raw))
        else:
            precio_unitario = Decimal(str(precios_club[tipo]))

        if precio_unitario < Decimal('0'):
            return jsonify({"error": "El precio unitario no puede ser negativo"}), 400

        identificador = str(
            datos.get('dni') or datos.get('identificador') or ''
        ).strip()

        socio_id = None
        if tipo == 'local':
            if not identificador:
                return jsonify({"error": "El DNI del socio es obligatorio para entrada Local"}), 400

            socio = Socio.query.filter_by(
                club_id=club_id,
                dni=identificador,
                activo=True
            ).first()
            if not socio:
                return jsonify({"error": "No se encontró un socio activo con ese DNI"}), 404

            socio_id = socio.id
        else:
            if not identificador:
                return jsonify({"error": "Ingresá el nombre o DNI del visitante"}), 400

        precio_total = precio_unitario * Decimal(cantidad)

        nueva_entrada = Entrada(
            club_id=club_id,
            socio_id=socio_id,
            dni_comprador=identificador[:20],
            tipo=tipo,
            cantidad=cantidad,
            precio_unitario=precio_unitario,
            precio_total=precio_total,
            metodo_pago=metodo_pago,
            estado='APROBADO',
            registrado_por=usuario_id,
            created_at=datetime.now(timezone.utc),
        )

        db.session.add(nueva_entrada)
        db.session.commit()

        return jsonify({
            "mensaje": "Venta de entradas registrada con éxito",
            "entrada": nueva_entrada.to_dict(),
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /ventas/entradas: {e}")
        return jsonify({"error": "Error interno al registrar la venta de entradas"}), 500