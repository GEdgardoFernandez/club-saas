    from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, g
from config.database import db
from middlewares.auth_middleware import token_required
from models.club import Club
from models.socio import Socio
from models.entrada import Entrada

ventas_bp = Blueprint('ventas', __name__, url_prefix='/ventas')


@ventas_bp.route('', methods=['POST'])
@token_required
def registrar_venta_entrada():
    """Registra una venta de entradas de boletería aislada por club_id."""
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
        tipo = str(datos.get('tipo') or 'visitante').strip().lower()
        if tipo not in ('local', 'visitante'):
            return jsonify({"error": "El tipo de entrada debe ser 'local' o 'visitante'"}), 400

        try:
            cantidad = int(datos.get('cantidad', 1))
            total = float(datos.get('total', 0))
        except (TypeError, ValueError):
            return jsonify({"error": "Cantidad o monto total inválidos"}), 400

        if cantidad <= 0 or total <= 0:
            return jsonify({"error": "La cantidad y el total deben ser mayores a cero"}), 400

        dni_limpio = str(datos.get('dni') or '').strip() or None
        socio_id = None
        if dni_limpio:
            socio = Socio.query.filter_by(club_id=club_id, dni=dni_limpio).first()
            if socio:
                socio_id = socio.id

        metodo = str(datos.get('metodo') or datos.get('metodo_pago') or 'EFECTIVO').upper().strip()
        precio_unitario = round(total / cantidad, 2)

        nueva_entrada = Entrada(
            club_id=club_id,
            socio_id=socio_id,
            dni_comprador=dni_limpio,
            tipo=tipo,
            cantidad=cantidad,
            precio_unitario=precio_unitario,
            precio_total=total,
            metodo_pago=metodo,
            estado='APROBADO',
            registrado_por=g.current_user.get('user_id'),
            created_at=datetime.now(timezone.utc),
        )

        db.session.add(nueva_entrada)
        db.session.commit()

        return jsonify({
            "mensaje": "Venta de entradas registrada con éxito",
            "venta": nueva_entrada.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /ventas: {e}")
        return jsonify({"error": "Error interno al registrar la venta de entradas"}), 500


@ventas_bp.route('', methods=['GET'])
@token_required
def listar_ventas_entradas():
    """Lista las últimas ventas de entradas del club autenticado."""
    try:
        club_id = g.current_user['club_id']
        ventas = (
            Entrada.query.filter_by(club_id=club_id)
            .order_by(Entrada.created_at.desc())
            .limit(100)
            .all()
        )
        return jsonify([v.to_dict() for v in ventas]), 200
    except Exception as e:
        print(f"❌ Error en GET /ventas: {e}")
        return jsonify({"error": "Error interno al listar ventas"}), 500