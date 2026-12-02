import os
from flask import Blueprint, request, jsonify
import mercadopago

# Definir el Blueprint para las rutas de pagos
pagos_bp = Blueprint('pagos_bp', __name__)

# 🔧 CORRECCIÓN: Usar una variable de entorno limpia y dejar el token de prueba como fallback seguro
access_token = os.environ.get("MP_ACCESS_TOKEN", "TEST-7c54d9f9-8509-4c54-ab37-95ab3759b846")
sdk = mercadopago.SDK(access_token)

@pagos_bp.route('/crear-preferencia-pago', methods=['POST'])
def crear_preferencia_pago():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"success": False, "error": "No se recibieron datos JSON"}), 400
        
        tipo_entrada = data.get('tipo_entrada', 'local')
        precio = float(data.get('precio', 0))
        dni_socio = data.get('dni_socio', None)
        cantidad = int(data.get('cantidad', 1))
        referencia_id = data.get('referencia_id', dni_socio)
        
        titulo = "Entrada Socio - Local (Club CO.DE.BA.)" if tipo_entrada == 'local' else "Entrada General - Visitante (Club CO.DE.BA.)"

        preference_data = {
            "items": [
                {
                    "title": titulo,
                    "quantity": cantidad,
                    "currency_id": "ARS",
                    "unit_price": precio / cantidad if cantidad > 0 else precio
                }
            ],
            "metadata": {
                "tipo_entrada": tipo_entrada,
                "dni_socio": dni_socio,
                "referencia_id": referencia_id,
                "cantidad": cantidad,
                "precio_total": precio
            },
            "back_urls": {
                "success": "https://sistemacodeba-production.up.railway.app/pago-exitoso",
                "failure": "https://sistemacodeba-production.up.railway.app/pago-fallido",
                "pending": "https://sistemacodeba-production.up.railway.app/pago-pendiente"
            },
            "auto_return": "approved",
        }

        # Petición a Mercado Pago
        preference_response = sdk.preference().create(preference_data)
        
        # 🛡️ Blindaje para capturar la respuesta del SDK de forma segura
        response_content = preference_response.get("response")
        
        if not response_content or 'init_point' not in response_content:
            print("❌ Error de Mercado Pago:", preference_response)
            return jsonify({
                "success": False, 
                "error": "Mercado Pago rechazó la preferencia. Verifique credenciales."
            }), 400
        
        return jsonify({
            "success": True,
            "preference_id": response_content.get('id'),
            "init_point": response_content.get('init_point')
        }), 200

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@pagos_bp.route('/webhook-mp', methods=['POST'])
def webhook_mp():
    try:
        data = request.json
        if data and data.get('type') == 'payment':
            payment_id = data.get('data', {}).get('id')
            
            payment_response = sdk.payment().get(payment_id)
            payment = payment_response.get("response")
            
            if payment and payment.get('status') == 'approved':
                metadata = payment.get('metadata', {})
                tipo_entrada = metadata.get('tipo_entrada')
                dni_socio = metadata.get('dni_socio')
                precio_total = payment.get('transaction_amount')
                
                # Nota: Asegúrate de tener importada y configurada tu conexión a la DB globalmente
                cursor = conexion.cursor()
                cursor.execute(
                    """
                    INSERT INTO pagos_entradas 
                    (preference_id, tipo_entrada, dni_socio, precio, estado, fecha_creacion) 
                    VALUES (%s, %s, %s, %s, 'aprobado', CURRENT_TIMESTAMP)
                    """,
                    (str(payment_id), tipo_entrada, dni_socio, precio_total)
                )
                conexion.commit()
                cursor.close()
                
    except Exception as e:
        print("Error al procesar el webhook de pago:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500

    return '', 200