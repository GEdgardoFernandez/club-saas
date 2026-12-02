# ──────────────────────────────────────────────
# controllers/pago_controller.py
# Controlador de pagos
# Maneja las operaciones de pagos de un socio:
# - Registrar un pago nuevo
# - Ver historial de pagos de un socio
#
# 🚫 IMPORTANTE: las rutas /finanzas/codeva, /finanzas/unap y /finanzas/total
# se ELIMINARON de este archivo porque duplicaban (y pisaban) las rutas
# equivalentes definidas en routes/finanzas.py. Como este blueprint se
# registraba antes en app.py, sus versiones viejas eran las que respondían
# siempre, dejando "muerto" el código correcto de finanzas.py.
# Ahora /finanzas/* vive únicamente en routes/finanzas.py.
# ──────────────────────────────────────────────

from flask import Blueprint, jsonify, request
from config.database import db
from models.cuota import Cuota
from models.socio import Socio
from datetime import date, datetime

# ─────── blueprint ───────
pago_bp = Blueprint('pagos', __name__)

# ── GET /pagos/socio/<id> ────────────────────────
# Devuelve el historial de pagos de un socio
@pago_bp.route('/pagos/socio/<int:socio_id>', methods=['GET'])
def get_pagos_socio(socio_id):
    try:
        socio = Socio.query.get(socio_id)
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404
        pagos = Cuota.query.filter_by(socio_id=socio_id).all()
        return jsonify([p.to_dict() for p in pagos]), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ── POST /pagos ────────────────────────────────
# Registra un pago nuevo
# Actualiza el estado del socio automáticamente
@pago_bp.route('/pagos', methods=['POST'])
def registrar_pago():
    try:
        datos = request.json or {}

        if not datos.get('socio_id'):
            return jsonify({"error": "Falta socio_id"}), 400
        if datos.get('monto') in (None, ''):
            return jsonify({"error": "Falta monto"}), 400

        # Verificamos que el socio existe
        socio = Socio.query.get(datos['socio_id'])
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404

        try:
            monto = float(datos['monto'])
        except (TypeError, ValueError):
            return jsonify({"error": "Monto inválido"}), 400

        # Fecha de pago: si el front manda una la respetamos (permite cargar
        # pagos retroactivos); si no, usamos la fecha de hoy.
        fecha_pago = date.today()
        if datos.get('fecha_pago'):
            fecha_pago = datetime.strptime(datos['fecha_pago'], "%Y-%m-%d").date()

        # Creamos el registro del pago
        nuevo_pago = Cuota(
            socio_id=datos['socio_id'],
            monto=monto,
            fecha_pago=fecha_pago,
            mes=datos.get('mes'),
            estado='PAGO',   # ✅ coincide con EstadoCuota
            registrado_por=datos.get('registrado_por')
        )
        # Actualizamos la fecha de vencimiento del socio
        # y recalculamos su estado automáticamente.
        # forzar_habilitacion=True: si está pagando, la intención es
        # habilitarlo aunque antes estuviera SUSPENDIDO.
        if datos.get('fecha_vencimiento'):
            fecha_venc = datos['fecha_vencimiento']
            if isinstance(fecha_venc, str):
                fecha_venc = datetime.strptime(fecha_venc, "%Y-%m-%d").date()
            socio.fecha_vencimiento = fecha_venc
            socio.actualizar_estado(forzar_habilitacion=True)

        db.session.add(nuevo_pago)
        db.session.commit()

        return jsonify({
            "mensaje": "Pago registrado correctamente",
            "pago": nuevo_pago.to_dict(),
            "socio": socio.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500