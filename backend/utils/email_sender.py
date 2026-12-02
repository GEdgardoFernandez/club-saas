import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

# Configuración del servidor de correo obtenida del entorno (.env)
SMTP_SERVER = os.getenv("SMTP_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", 587))
SMTP_USER = os.getenv("SMTP_USER", "tu_correo_club@gmail.com")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "tu_contraseña_de_aplicacion")

def enviar_correo_html(destinatario: str, asunto: str, cuerpo_html: str) -> bool:
    """
    Función genérica para despachar correos electrónicos en formato HTML.
    """
    try:
        # Configuración del mensaje
        msg = MIMEMultipart()
        msg['From'] = SMTP_USER
        msg['To'] = destinatario
        msg['Subject'] = asunto

        # Adjuntamos el cuerpo en formato HTML para un diseño profesional
        msg.attach(MIMEText(cuerpo_html, 'html'))

        # Conexión segura al servidor SMTP
        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls() # Cifrado TLS obligado
        server.login(SMTP_USER, SMTP_PASSWORD)
        
        # Envío y cierre de conexión
        server.sendmail(SMTP_USER, destinatario, msg.as_string())
        server.quit()
        return True

    except Exception as e:
        print(f"Fallo en el motor de envíos de mail: {str(e)}")
        return False


# =========================================================================
# PLANTILLAS DE CORREO AUTOMÁTICAS (Reglas de Negocio del Club)
# =========================================================================

def enviar_aviso_vencimiento(mail_socio: str, nombre_socio: str, fecha_vencimiento: str):
    """
    Notificación automatizada previa al vencimiento (Ej: 5 o 7 días antes).
    """
    asunto = f"Club CODEBA - Recordatorio de Vencimiento de Cuota"
    
    cuerpo = f"""
    <html>
        <body style="font-family: Arial, sans-serif; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                <h2 style="color: #0056b3; text-align: center;">Hola, {nombre_socio} 🏅</h2>
                <p>Te contactamos desde el <b>Club CODEBA</b> para recordarte que tu cuota mensual está próxima a vencer.</p>
                <div style="background-color: #f8f9fa; padding: 15px; border-left: 5px solid #ffc107; margin: 20px 0;">
                    <p style="margin: 0;"><b>Fecha de Vencimiento:</b> {fecha_vencimiento}</p>
                    <p style="margin: 5px 0 0 0;">Evitá demoras en recepción regularizando tu saldo a tiempo.</p>
                </div>
                <p>Recordá que podés abonar mediante transferencia, Mercado Pago o directamente en la caja de recepción en efectivo.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 12px; color: #777; text-align: center;">Este es un mensaje automático, por favor no lo respondas.</p>
            </div>
        </body>
    </html>
    """
    return enviar_correo_html(mail_socio, asunto, cuerpo)


def enviar_alerta_suspension_mora(mail_socio: str, nombre_socio: str, dias_atraso: int):
    """
    Notificación ejecutada cuando el cron job detecta mora severa (Ej: >= 7 días de atraso).
    """
    asunto = "URGENTE: Estado de Cuenta Regularización Obligatoria - Club CODEBA"
    
    cuerpo = f"""
    <html>
        <body style="font-family: Arial, sans-serif; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                <h2 style="color: #dc3545; text-align: center;">Notificación de Restricción de Acceso ⚠️</h2>
                <p>Estimado/a <b>{nombre_socio}</b>,</p>
                <p>El sistema informático del club registra un retraso de <b>{dias_atraso} días</b> en el pago de tus cuotas obligatorias.</p>
                
                <p style="background-color: #f8d7da; color: #721c24; padding: 15px; border-radius: 5px; font-weight: bold; text-align: center;">
                    De acuerdo con el reglamento interno, tu credencial QR de ingreso ha sido TEMPORALMENTE SUSPENDIDA en los molinetes de portería.
                </p>
                
                <p>Para recuperar tu estado <b>HABILITADO</b> y continuar asistiendo a tus disciplinas (Vóley / Newcom / Gimnasio), te solicitamos presentarte en la administración o enviar el comprobante de pago electrónico de manera urgente.</p>
                
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 12px; color: #777; text-align: center;">Administración Central - Sistema Integral Club CODEBA</p>
            </div>
        </body>
    </html>
    """
    return enviar_correo_html(mail_socio, asunto, cuerpo)