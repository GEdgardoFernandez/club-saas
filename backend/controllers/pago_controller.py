# ──────────────────────────────────────────────
# backend/controllers/pago_controller.py
# Controlador de pagos y cuotas de socios
# Aislado por club_id, con auditoría JWT y precisión Decimal
# ──────────────────────────────────────────────

from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request, g
from config.database import db
from models.cuota import Cuota
from models.socio import Socio
from middlewares.auth_middleware import token_required

pago_bp = Blueprint('pagos', __name__)

METODOS_PAGO_VALIDOS = {'EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'}


@pago_bp.route('/pagos/socio/<int:socio_id>', methods=['GET'])
@token_required
def get_pagos_socio(socio_id):
    """
    Devuelve el historial de pagos de un socio perteneciente al club autenticado,
    ordenado del más reciente al más antiguo.
    """
    try:
        club_id = g.current_user['club_id']

        socio = Socio.query.filter_by(id=socio_id, club_id=club_id).first()
        if not socio:
            return jsonify({"error": "Socio no encontrado en esta institución"}), 404

        pagos = (
            Cuota.query
            .filter_by(socio_id=socio.id, club_id=club_id)
            .order_by(Cuota.fecha_pago.desc(), Cuota.id.desc())
            .all()
        )
        return jsonify([p.to_dict() for p in pagos]), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en get_pagos_socio: {e}")
        return jsonify({"error": "Error interno al consultar los pagos del socio"}), 500


@pago_bp.route('/pagos', methods=['POST'])
@token_required
def registrar_pago():
    """
    Registra el pago de una cuota para un socio del club autenticado
    y actualiza su fecha de vencimiento y estado de acceso.
    """
    try:
        club_id = g.current_user['club_id']
        usuario_id = g.current_user['user_id']
        rol_usuario = (g.current_user.get('role') or '').upper()
        datos = request.get_json(silent=True) or {}

        socio_id = datos.get('socio_id')
        if not socio_id:
            return jsonify({"error": "El campo socio_id es obligatorio"}), 400

        if datos.get('monto') in (None, ''):
            return jsonify({"error": "El campo monto es obligatorio"}), 400

        # Validación de monto con precisión financiera (Decimal)
        try:
            monto = Decimal(str(datos['monto']))
        except (InvalidOperation, ValueError):
            return jsonify({"error": "Monto inválido"}), 400

        if monto <= Decimal('0'):
            return jsonify({"error": "El monto debe ser mayor a 0"}), 400

        # Validación de método de pago y restricción por rol
        metodo_pago = (datos.get('metodo_pago') or 'EFECTIVO').upper()
        if metodo_pago not in METODOS_PAGO_VALIDOS:
            return jsonify({
                "error": f"Método de pago inválido. Permitidos: {', '.join(METODOS_PAGO_VALIDOS)}"
            }), 400

        if rol_usuario == 'COMUN' and metodo_pago != 'EFECTIVO':
            return jsonify({
                "error": "Acceso denegado: tu rol solo permite registrar pagos en EFECTIVO"
            }), 403

        # Parseo de fechas
        fecha_pago = date.today()
        if datos.get('fecha_pago'):
            fecha_pago = datetime.strptime(datos['fecha_pago'], "%Y-%m-%d").date()

        fecha_venc = None
        if datos.get('fecha_vencimiento'):
            raw_venc = datos['fecha_vencimiento']
            fecha_venc = (
                datetime.strptime(raw_venc, "%Y-%m-%d").date()
                if isinstance(raw_venc, str) else raw_venc
            )

        mes = datos.get('mes')
        tipo_cuota = datos.get('tipo_cuota', 'Mensual Socio')

        # Bloquea la fila del socio dentro de la transacción para evitar condiciones de carrera
        socio = (
            Socio.query
            .filter_by(id=socio_id, club_id=club_id)
            .with_for_update()
            .first()
        )
        if not socio:
            return jsonify({"error": "Socio no encontrado en esta institución"}), 404

        # Prevención de cobros duplicados para el mismo mes y tipo de cuota
        if mes:
            pago_existente = Cuota.query.filter_by(
                club_id=club_id,
                socio_id=socio.id,
                mes=mes,
                tipo_cuota=tipo_cuota,
                estado='PAGO'
            ).first()
            if pago_existente:
                return jsonify({
                    "error": f"El socio ya tiene registrada como PAGA la cuota '{tipo_cuota}' correspondiente a {mes}"
                }), 409

        # Registro auditado con club_id y user_id extraídos del JWT
        nuevo_pago = Cuota(
            club_id=club_id,
            socio_id=socio.id,
            tipo_cuota=tipo_cuota,
            monto=monto,
            fecha_pago=fecha_pago,
            mes=mes,
            metodo_pago=metodo_pago,
            estado='PAGO',
            registrado_por=usuario_id
        )

        # Actualiza vencimiento y habilita el ingreso del socio
        if fecha_venc:
            socio.fecha_vencimiento = fecha_venc
            socio.actualizar_estado(forzar_habilitacion=True)

        db.session.add(nuevo_pago)
        db.session.commit()

        return jsonify({
            "mensaje": "Pago registrado correctamente",
            "pago": nuevo_pago.to_dict(),
            "socio": socio.to_dict()
        }), 201

    except ValueError:
        db.session.rollback()
        return jsonify({"error": "Formato de fecha inválido. Use YYYY-MM-DD"}), 400
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en registrar_pago: {e}")
        return jsonify({"error": "Error interno al registrar el pago"}), 500