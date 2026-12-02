import qrcode
import io
import base64

def generar_qr_socio(datos_identificación: str) -> str:
    """
    Genera un código QR en memoria a partir de una cadena de texto 
    (ej: DNI o UUID del socio) y lo retorna en formato Base64.
    """
    try:
        # Configuración del diseño del QR
        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_L, # Tolerancia a daños leves
            box_size=10, # Tamaño del bloque
            border=4,    # Margen exterior
        )
        
        # Inyectamos los datos únicos del socio
        qr.add_data(datos_identificación)
        qr.make(fit=True)

        # Creamos la imagen con colores institucionales (Negro y Blanco)
        img = qr.make_image(fill_color="black", back_color="white")
        
        # Guardamos la imagen en un buffer de memoria en lugar del disco rígido
        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        buffer.seek(0)
        
        # Codificamos los bytes de la imagen a un string Base64
        qr_base64 = base64.b64encode(buffer.getvalue()).decode('utf-8')
        
        return qr_base64

    except Exception as e:
        print(f"Error crítico al generar código QR: {str(e)}")
        raise e