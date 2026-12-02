# ──────────────────────────────────────────────
# backend/utils/email_sender.py
# Plantillas HTML y despacho de correos por institución (Multi-Tenant)
# ──────────────────────────────────────────────

import html as html_lib
import logging
from services.email_service import enviar_email

logger = logging.getLogger(__name__)


def enviar_correo_html(
    destinatario: str,
    asunto: str,
    cuerpo_html: str,
    texto_plano: str | None = None,
    smtp_config: dict | None = None,
    remitente_nombre: str | None = None,
) -> bool:
    """
    Despacha un correo HTML utilizando el motor central `services/email_service.py`.
    Devuelve True si el envío fue exitoso y False si ocurrió un error.
    """
    try:
        dest = (destinatario or "").strip()
        if not dest:
            logger.warning("Intento de envío de correo sin destinatario.")
            return False

        texto_fallback = texto_plano or (
            "Este mensaje requiere un cliente de correo compatible con HTML."
        )
        enviar_email(
            destinatario=dest,
            asunto=asunto,
            texto=texto_fallback,
            html=cuerpo_html,
            smtp_config=smtp_config,
            remitente_nombre=remitente_nombre,
        )
        return True
    except Exception as exc:
        logger.exception("Fallo en el motor de envíos de mail a %s: %s", destinatario, exc)
        return False


def enviar_aviso_vencimiento(
    mail_socio: str,
    nombre_socio: str,
    fecha_vencimiento: str,
    nombre_club: str = "el club",
    smtp_config: dict | None = None,
) -> bool:
    """
    Notificación previa al vencimiento de cuota adaptada al club del socio.
    """
    club_seguro = html_lib.escape((nombre_club or "el club").strip())
    nombre_seguro = html_lib.escape((nombre_socio or "socio/a").strip())
    fecha_segura = html_lib.escape(str(fecha_vencimiento or ""))

    asunto = f"{nombre_club} - Recordatorio de vencimiento de cuota"
    texto_plano = (
        f"Hola {nombre_socio},\n\n"
        f"Te recordamos desde {nombre_club} que tu cuota vence el {fecha_vencimiento}.\n"
        f"Regularizá el pago a tiempo para evitar inconvenientes en el ingreso.\n"
    )
    cuerpo = f"""
    <html>
        <body style="font-family: Arial, sans-serif; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                <h2 style="color: #0056b3; text-align: center;">Hola, {nombre_seguro}</h2>
                <p>Te contactamos desde <b>{club_seguro}</b> para recordarte que tu cuota está próxima a vencer.</p>
                <div style="background-color: #f8f9fa; padding: 15px; border-left: 5px solid #ffc107; margin: 20px 0;">
                    <p style="margin: 0;"><b>Fecha de Vencimiento:</b> {fecha_segura}</p>
                    <p style="margin: 5px 0 0 0;">Evitá demoras en recepción regularizando tu saldo a tiempo.</p>
                </div>
                <p>Podés abonar mediante los medios habilitados por la institución o en administración.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 12px; color: #777; text-align: center;">Mensaje automático de {club_seguro} — por favor no respondas a este correo.</p>
            </div>
        </body>
    </html>
    """
    return enviar_correo_html(
        destinatario=mail_socio,
        asunto=asunto,
        cuerpo_html=cuerpo,
        texto_plano=texto_plano,
        smtp_config=smtp_config,
        remitente_nombre=nombre_club,
    )


def enviar_alerta_suspension_mora(
    mail_socio: str,
    nombre_socio: str,
    dias_atraso: int,
    nombre_club: str = "el club",
    disciplina: str | None = None,
    smtp_config: dict | None = None,
) -> bool:
    """
    Notificación de restricción o mora severa adaptada al club y disciplina del socio.
    """
    club_seguro = html_lib.escape((nombre_club or "el club").strip())
    nombre_seguro = html_lib.escape((nombre_socio or "socio/a").strip())
    dias_seguros = max(0, int(dias_atraso or 0))
    detalle_actividad = (
        f" en <b>{html_lib.escape(disciplina.strip())}</b>"
        if disciplina and disciplina.strip()
        else ""
    )

    asunto = f"URGENTE: Estado de cuenta y regularización - {nombre_club}"
    texto_plano = (
        f"Hola {nombre_socio},\n\n"
        f"{nombre_club} registra {dias_seguros} días de atraso en tu cuota.\n"
        f"Tu acceso puede encontrarse restringido hasta regularizar tu situación en administración.\n"
    )
    cuerpo = f"""
    <html>
        <body style="font-family: Arial, sans-serif; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                <h2 style="color: #dc3545; text-align: center;">Notificación de Estado de Cuenta</h2>
                <p>Estimado/a <b>{nombre_seguro}</b>,</p>
                <p>El sistema de <b>{club_seguro}</b> registra un atraso de <b>{dias_seguros} días</b> en tu cuota{detalle_actividad}.</p>

                <p style="background-color: #f8d7da; color: #721c24; padding: 15px; border-radius: 5px; font-weight: bold; text-align: center;">
                    De acuerdo con las normas de {club_seguro}, tu ingreso podría verse restringido hasta regularizar la deuda.
                </p>

                <p>Para normalizar tu estado <b>HABILITADO</b>, acercate a la administración o enviá tu comprobante de pago.</p>

                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 12px; color: #777; text-align: center;">Administración — {club_seguro}</p>
            </div>
        </body>
    </html>
    """
    return enviar_correo_html(
        destinatario=mail_socio,
        asunto=asunto,
        cuerpo_html=cuerpo,
        texto_plano=texto_plano,
        smtp_config=smtp_config,
        remitente_nombre=nombre_club,
    )