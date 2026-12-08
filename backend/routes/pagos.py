# ──────────────────────────────────────────────
# backend/routes/pagos.py
# Boletería y cobros con Mercado Pago (Multi-Tenant)
# Cada club opera con su propio Access Token y datos aislados
# ──────────────────────────────────────────────

import os
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from flask import Blueprint, request, jsonify, g
import mercadopago
from config.database import db
from config.settings import Settings
from models.club import Club
from models.socio import Socio
from models.entrada import Entrada
from middlewares.auth_middleware import token_required

pagos_bp = Blueprint('pagos_bp', __name__)

FRONTEND_BASE_URL = os.getenv(
    "FRONTEND_BASE_URL",
    Settings.CORS_ORIGINS[0] if Settings.CORS_ORIGINS else "http://localhost:8000"
).rstrip("/")


def _obtener_sdk_club(club: Club):
    """
    Construye el SDK de Mercado Pago usando el Access Token descifrado del club.
    Solo en entorno de desarrollo permite usar MP_TEST_ACCESS_TOKEN si el club aún no configuró el suyo.
    """
    token = club.get_mp_access_token()
    if not token and not Settings.IS_PRODUCTION:
        token = os.getenv("MP_TEST_ACCESS_TOKEN")

    if not token:
        return None
    return mercadopago.SDK(token)


@pagos_bp.route('/crear-preferencia-pago', methods=['POST'])
@token_required
def crear_preferencia_pago():
    """
    Crea una preferencia de pago en Mercado Pago para boletería/entradas
    usando la cuenta recaudadora configurada por el club autenticado.
    """
    try:
        club_id = g.current_user['club_id']
        club = db.session.get(Club, club_id)
        if not club or not club.activo:
            return jsonify({"success": False, "error": "Institución no encontrada o inactiva"}), 403

        plan = (getattr(club, "plan_saas", "BASICO") or "BASICO").upper()
        if plan == "BASICO":
            return jsonify({
                "success": False,
                "error": "El cobro de entradas con Mercado Pago requiere Plan Intermedio o Avanzado.",
                "codigo": "PLAN_INSUFICIENTE"
            }), 403

        sdk = _obtener_sdk_club(club)
        if not sdk:
            return jsonify({
                "success": False,
                "error": "Este club aún no tiene configuradas sus credenciales de Mercado Pago"
            }), 400

        data = request.get_json(silent=True) or {}
        if not data:
            return jsonify({"success": False, "error": "No se recibieron datos JSON"}), 400

        tipo_entrada = str(data.get('tipo_entrada', 'local')).strip().lower()
        if tipo_entrada not in ('local', 'visitante'):
            return jsonify({"success": False, "error": "Tipo de entrada inválido ('local' o 'visitante')"}), 400

        try:
            precio_total = Decimal(str(data.get('precio', 0)))
            cantidad = int(data.get('cantidad', 1))
        except (InvalidOperation, TypeError, ValueError):
            return jsonify({"success": False, "error": "Precio o cantidad inválidos"}), 400

        if precio_total <= Decimal('0') or cantidad < 1:
            return jsonify({"success": False, "error": "El precio y la cantidad deben ser mayores a 0"}), 400

        dni_socio = str(data.get('dni_socio')).strip() if data.get('dni_socio') else None
        referencia_id = str(data.get('referencia_id') or dni_socio or '').strip() or None

        etiqueta_tipo = "Entrada Socio - Local" if tipo_entrada == 'local' else "Entrada General - Visitante"
        titulo = f"{etiqueta_tipo} ({club.nombre})"
        precio_unitario = float((precio_total / Decimal(str(cantidad))).quantize(Decimal('0.01')))

        preference_data = {
            "items": [
                {
                    "title": titulo,
                    "quantity": cantidad,
                    "currency_id": "ARS",
                    "unit_price": precio_unitario
                }
            ],
            "external_reference": f"club:{club.id}|tipo:{tipo_entrada}|ref:{referencia_id or ''}",
            "metadata": {
                "club_id": club.id,
                "club_slug": club.slug,
                "tipo_entrada": tipo_entrada,
                "dni_socio": dni_socio,
                "referencia_id": referencia_id,
                "cantidad": cantidad,
                "precio_total": float(precio_total)
            },
            "back_urls": {
                "success": f"{FRONTEND_BASE_URL}/pago-exitoso",
                "failure": f"{FRONTEND_BASE_URL}/pago-fallido",
                "pending": f"{FRONTEND_BASE_URL}/pago-pendiente"
            },
            "auto_return": "approved",
        }

        preference_response = sdk.preference().create(preference_data)
        response_content = preference_response.get("response") or {}

        if 'init_point' not in response_content:
            print("❌ Error de Mercado Pago al crear preferencia:", preference_response)
            return jsonify({
                "success": False,
                "error": "Mercado Pago rechazó la preferencia. Verificá las credenciales del club."
            }), 400

        return jsonify({
            "success": True,
            "preference_id": response_content.get('id'),
            "init_point": response_content.get('init_point')
        }), 200

    except Exception as e:
        print(f"❌ Error en POST /crear-preferencia-pago: {e}")
        return jsonify({"success": False, "error": "Error interno al generar la preferencia de pago"}), 500


@pagos_bp.route('/webhook-mp/<club_slug>', methods=['POST'])
def webhook_mp(club_slug):
    """
    Webhook de Mercado Pago aislado por club_slug.
    Consulta el pago directamente en la API de Mercado Pago usando el token del club
    y registra la entrada aprobada de forma idempotente en la tabla 'entradas'.
    """
    try:
        club = Club.query.filter_by(slug=club_slug.lower().strip(), activo=True).first()
        if not club:
            return jsonify({"error": "Club no encontrado"}), 404

        sdk = _obtener_sdk_club(club)
        if not sdk:
            return jsonify({"error": "Credenciales de Mercado Pago no configuradas para el club"}), 400

        data = request.get_json(silent=True) or {}
        if data.get('type') != 'payment':
            return '', 200

        payment_id = data.get('data', {}).get('id')
        if not payment_id:
            return '', 200

        payment_id_str = str(payment_id)

        # Idempotencia: si ya procesamos este payment_id para este club, no duplicamos el registro
        existente = Entrada.query.filter_by(club_id=club.id, payment_id=payment_id_str).first()
        if existente:
            return '', 200

        payment_response = sdk.payment().get(payment_id)
        payment = payment_response.get("response") or {}

        if payment.get('status') == 'approved':
            metadata = payment.get('metadata') or {}
            tipo_entrada = str(metadata.get('tipo_entrada') or 'local').lower()
            dni_socio = str(metadata.get('dni_socio') or '').strip() or None
            cantidad = max(1, int(metadata.get('cantidad') or 1))
            monto_aprobado = Decimal(str(payment.get('transaction_amount') or 0))
            precio_unitario = (monto_aprobado / Decimal(str(cantidad))).quantize(Decimal('0.01'))
            preference_id = payment.get('order', {}).get('id')

            socio_id = None
            if dni_socio:
                socio = Socio.query.filter_by(club_id=club.id, dni=dni_socio).first()
                if socio:
                    socio_id = socio.id

            nueva_entrada = Entrada(
                club_id=club.id,
                socio_id=socio_id,
                dni_comprador=dni_socio,
                payment_id=payment_id_str,
                preference_id=str(preference_id) if preference_id else None,
                tipo=tipo_entrada,
                cantidad=cantidad,
                precio_unitario=precio_unitario,
                precio_total=monto_aprobado,
                metodo_pago='MERCADO_PAGO',
                estado='APROBADO',
                created_at=datetime.now(timezone.utc),
            )
            db.session.add(nueva_entrada)
            db.session.commit()

        return '', 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en webhook_mp ({club_slug}): {e}")
        return jsonify({"success": False, "error": "Error al procesar el webhook de pago"}), 500