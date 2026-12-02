# ──────────────────────────────────────────────
# backend/services/email_service.py
# Envío de correos SMTP (Multi-Tenant con fallback global)
# ──────────────────────────────────────────────

import logging
import os
import smtplib
from email.message import EmailMessage
from email.utils import formataddr
from config.settings import Settings

logger = logging.getLogger(__name__)


def enviar_email(
    destinatario: str,
    asunto: str,
    texto: str,
    html: str | None = None,
    smtp_config: dict | None = None,
    remitente_nombre: str | None = None,
):
    """
    Envía un correo electrónico por SMTP.
    `smtp_config` permite pasar credenciales propias del club; si no se pasan,
    utiliza las variables de entorno / Settings del SaaS.
    """
    if not destinatario:
        raise ValueError("Destinatario de correo vacío")

    if os.getenv("RECORDATORIOS_DRY_RUN", "false").strip().lower() == "true":
        logger.info("[DRY RUN] Mail a %s | Asunto: %s", destinatario, asunto)
        return

    cfg = smtp_config or {}
    host = cfg.get("host") or os.getenv("SMTP_HOST")
    port_raw = cfg.get("port") or os.getenv("SMTP_PORT", "587")
    usuario = cfg.get("user") or os.getenv("SMTP_USER")
    password = cfg.get("password") or os.getenv("SMTP_PASSWORD")
    correo_remitente = (
        cfg.get("mail_from")
        or os.getenv("MAIL_FROM")
        or usuario
        or Settings.DEFAULT_MAIL_SENDER
    )

    if not host or not usuario or not password:
        raise RuntimeError(
            "Configuración SMTP incompleta: faltan SMTP_HOST, SMTP_USER o SMTP_PASSWORD"
        )

    port = int(port_raw)
    from_header = (
        formataddr((remitente_nombre.strip(), correo_remitente))
        if remitente_nombre and remitente_nombre.strip()
        else correo_remitente
    )

    msg = EmailMessage()
    msg["Subject"] = asunto
    msg["From"] = from_header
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