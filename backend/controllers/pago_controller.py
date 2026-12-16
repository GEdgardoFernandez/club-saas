# ──────────────────────────────────────────────
# backend/controllers/pago_controller.py
# Controlador de pagos y cuotas de socios
# Aislado por club_id, con auditoría JWT y precisión Decimal
# ──────────────────────────────────────────────

from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from flask import Blueprint, jsonify, request, g
from config.database import db
from models.cuota import Cuota, TipoCuota, EstadoCuota
from models.socio import Socio
from middlewares.auth_middleware import token_required

pago_bp = Blueprint('pagos', __name__)

METODOS_PAGO_VALIDOS = {'EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'}


def _resolver_tipo_cuota(tipo_raw: str | None, socio: Socio) -> TipoCuota:
    """Convierte el texto recibido al Enum TipoCuota o detecta si es membresía de gimnasio."""
    if tipo_raw:
        normalizado = str(tipo_raw).strip().lower()
        for item in TipoCuota:
            if item.value.lower() == normalizado or item.name.lower() == normalizado:
                return item

    disciplina_txt = (socio.disciplina or "").lower()
    if socio.plan_gimnasio or "gimnasio" in disciplina_txt or "gym" in disciplina_txt:
        return TipoCuota.MEMBRESIA_GIMNASIO

    return TipoCuota.MENSUAL_SOCIO


@pago_bp.route('/pagos/socio/<int:socio_id>', methods=['GET'])
@token_required
def get_pagos_socio(socio_id):
    """
    Devuelve el historial de cuotas/pagos de un socio perteneciente al club autenticado,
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
            .order_by(Cuota.fecha_pago.desc().nullslast(), Cuota.id.desc())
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
    Registra el pago de una cuota para un socio del club autenticado.
    Si el socio posee una cuota ADEUDADO pendiente, la liquida (ADEUDADO -> PAGO)
    para mantener consistente el cálculo de morosidad en Finanzas.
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

        try:
            monto = Decimal(str(datos['monto']))
        except (InvalidOperation, ValueError):
            return jsonify({"error": "Monto inválido"}), 400

        if monto <= Decimal('0'):
            return jsonify({"error": "El monto debe ser mayor a 0"}), 400

        metodo_pago = (datos.get('metodo_pago') or datos.get('tipo_pago') or 'EFECTIVO').upper().strip()
        if metodo_pago not in METODOS_PAGO_VALIDOS:
            return jsonify({
                "error": f"Método de pago inválido. Permitidos: {', '.join(METODOS_PAGO_VALIDOS)}"
            }), 400

        if rol_usuario == 'COMUN' and metodo_pago != 'EFECTIVO':
            return jsonify({
                "error": "Acceso denegado: tu rol solo permite registrar pagos en EFECTIVO"
            }), 403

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

        mes = datos.get('mes') or fecha_pago.strftime("%Y-%m")

        socio = (
            Socio.query
            .filter_by(id=socio_id, club_id=club_id)
            .with_for_update()
            .first()
        )
        if not socio:
            return jsonify({"error": "Socio no encontrado en esta institución"}), 404

        tipo_cuota_enum = _resolver_tipo_cuota(datos.get('tipo_cuota'), socio)

        # Prevención de cobros duplicados para el mismo mes y tipo de cuota
        pago_existente = Cuota.query.filter_by(
            club_id=club_id,
            socio_id=socio.id,
            mes=mes,
            tipo_cuota=tipo_cuota_enum,
            estado=EstadoCuota.PAGO
        ).first()
        if pago_existente:
            return jsonify({
                "error": f"El socio ya tiene registrada como PAGA la cuota '{tipo_cuota_enum.value}' correspondiente a {mes}"
            }), 409

        # Si existe una cuota ADEUDADO abierta (ej. generada al inscribir al socio o por el cron mensual), la saldamos
        cuota_adeudada = (
            Cuota.query
            .filter_by(
                club_id=club_id,
                socio_id=socio.id,
                estado=EstadoCuota.ADEUDADO
            )
            .order_by(Cuota.fecha_vencimiento.asc())
            .first()
        )

        if cuota_adeudada:
            cuota_adeudada.tipo_cuota = tipo_cuota_enum
            cuota_adeudada.monto = monto
            cuota_adeudada.mes = mes
            if fecha_venc:
                cuota_adeudada.fecha_vencimiento = fecha_venc
            cuota_adeudada.marcar_como_pagada(
                tipo_pago=metodo_pago,
                fecha_pago=fecha_pago,
                usuario_id=usuario_id
            )
            registro_cuota = cuota_adeudada
        else:
            registro_cuota = Cuota(
                club_id=club_id,
                socio_id=socio.id,
                tipo_cuota=tipo_cuota_enum,
                monto=monto,
                estado=EstadoCuota.PAGO,
                fecha_vencimiento=fecha_venc or socio.fecha_vencimiento or fecha_pago,
                mes=mes,
                fecha_pago=fecha_pago,
                tipo_pago=metodo_pago,
                registrado_por=usuario_id
            )
            db.session.add(registro_cuota)

# Actualiza vencimiento, habilita el ingreso al club y levanta la desafectación deportiva
        if fecha_venc:
            socio.fecha_vencimiento = fecha_venc
        elif not socio.fecha_vencimiento or socio.fecha_vencimiento < fecha_pago:
            # Extiende la vigencia hasta el día 10 del mes siguiente al período abonado
            anio_p, mes_p = map(int, mes.split('-'))
            if mes_p == 12:
                socio.fecha_vencimiento = date(anio_p + 1, 1, 10)
            else:
                socio.fecha_vencimiento = date(anio_p, mes_p + 1, 10)

        socio.actualizar_estado(forzar_habilitacion=True)

        db.session.commit()

        return jsonify({
            "mensaje": "Pago registrado correctamente",
            "pago": registro_cuota.to_dict(),
            "socio": socio.to_dict()
        }), 201

    except ValueError:
        db.session.rollback()
        return jsonify({"error": "Formato de fecha inválido. Use YYYY-MM-DD"}), 400
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en registrar_pago: {e}")
        return jsonify({"error": "Error interno al registrar el pago"}), 500