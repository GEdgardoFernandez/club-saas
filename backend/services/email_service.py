# ──────────────────────────────────────────────
# services/email_service.py
# Envío de mails por SMTP.
#
# Variables de entorno:
#   SMTP_HOST, SMTP_PORT (587 por defecto), SMTP_USER, SMTP_PASSWORD
#   MAIL_FROM (opcional, por defecto SMTP_USER)
#   RECORDATORIOS_DRY_RUN=true  -> no envía nada, solo loguea (para probar)
# ──────────────────────────────────────────────

import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger(__name__)


def enviar_email(destinatario, asunto, texto, html=None):
    """Envía un mail. Lanza excepción si falla (el que llama decide qué hacer)."""
    if os.getenv("RECORDATORIOS_DRY_RUN", "false").lower() == "true":
        logger.info("[DRY RUN] Mail a %s | %s", destinatario, asunto)
        return

    host = os.environ["SMTP_HOST"]
    port = int(os.getenv("SMTP_PORT", "587"))
    usuario = os.environ["SMTP_USER"]
    password = os.environ["SMTP_PASSWORD"]
    remitente = os.getenv("MAIL_FROM", usuario)

    msg = EmailMessage()
    msg["Subject"] = asunto
    msg["From"] = remitente
    msg["To"] = destinatario
    msg.set_content(texto)
    if html:
        msg.add_alternative(html, subtype="html")

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=20) as servidor:
            servidor.login(usuario, password)
            servidor.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=20) as servidor:
            servidor.starttls()
            servidor.login(usuario, password)
            servidor.send_message(msg)
