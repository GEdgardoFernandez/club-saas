from datetime import datetime, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify, g
from config.database import db
from models.club import Club
from models.entrada import Entrada
from middlewares.auth_middleware import token_required

ventas_bp = Blueprint('ventas_bp', __name__, url_prefix='/ventas')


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
    """Registra una venta de entradas en boletería para el club autenticado."""
    try:
        club_id = g.current_user['club_id']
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

        tipo_evento = str(datos.get('tipo_evento', '')).strip()
        if not tipo_evento:
            return jsonify({"error": "El nombre del evento o jornada es obligatorio"}), 400

        try:
            cantidad = int(datos.get('cantidad', 1))
            precio_unitario = Decimal(str(datos.get('precio_unitario', 0)))
        except Exception:
            return jsonify({"error": "Cantidad o precio unitario inválido"}), 400

        if cantidad < 1 or precio_unitario <= Decimal('0'):
            return jsonify({"error": "La cantidad debe ser >= 1 y el precio mayor a 0"}), 400

        metodo_pago = str(datos.get('metodo_pago', 'EFECTIVO')).strip().upper()
        if metodo_pago == 'TRANSFERENCIA' and plan == 'BASICO':
            return jsonify({
                "error": "El cobro por transferencia requiere Plan Intermedio o superior.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403
        if metodo_pago == 'MERCADO_PAGO' and plan != 'AVANZADO':
            return jsonify({
                "error": "El cobro con Mercado Pago requiere Plan Avanzado.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403

        monto_total = precio_unitario * Decimal(cantidad)

        nueva_entrada = Entrada(
            club_id=club_id,
            tipo_evento=tipo_evento,
            cantidad=cantidad,
            precio_unitario=precio_unitario,
            monto_total=monto_total,
            metodo_pago=metodo_pago,
            estado='PAGADO',
            comprador_nombre=str(datos.get('comprador_nombre') or '').strip() or None,
            comprador_dni=str(datos.get('comprador_dni') or '').strip() or None,
            comprador_email=str(datos.get('comprador_email') or '').strip() or None,
            fecha_venta=datetime.now(timezone.utc),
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