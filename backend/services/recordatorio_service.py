# ──────────────────────────────────────────────
# backend/services/recordatorio_service.py
# Recordatorio diario de vencimiento de cuota (Multi-Tenant)
# Filtra por club_id, usa dias_aviso_vencimiento y nombre de cada Club
# ──────────────────────────────────────────────

import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy import and_, or_
from config.database import db
from config.settings import Settings
from models.club import Club
from models.socio import Socio
from services.email_service import enviar_email

logger = logging.getLogger(__name__)


def _armar_mensaje(nombre: str, nombre_club: str, dias_aviso: int, fecha_vencimiento):
    nombre_limpio = (nombre or "socio/a").strip()
    club_limpio = (nombre_club or "el club").strip()
    fecha_txt = fecha_vencimiento.strftime("%d/%m/%Y")
    plural = "día" if dias_aviso == 1 else "días"

    asunto = f"Tu cuota en {club_limpio} vence en {dias_aviso} {plural}"
    texto = (
        f"Hola {nombre_limpio},\n\n"
        f"Te recordamos que tu cuota en {club_limpio} vence el {fecha_txt} "
        f"(en {dias_aviso} {plural}).\n"
        f"Para seguir ingresando sin problemas, acercate a regularizarla "
        f"antes de esa fecha.\n\n"
        f"Si ya pagaste, ignorá este mensaje.\n\n"
        f"Saludos,\n{club_limpio}"
    )
    html = (
        f"<p>Hola <b>{nombre_limpio}</b>,</p>"
        f"<p>Te recordamos que tu cuota en <b>{club_limpio}</b> vence el <b>{fecha_txt}</b> "
        f"(en {dias_aviso} {plural}).</p>"
        f"<p>Para seguir ingresando sin problemas, acercate a regularizarla "
        f"antes de esa fecha.</p>"
        f"<p>Si ya pagaste, ignorá este mensaje.</p>"
        f"<p>Saludos,<br>{club_limpio}</p>"
    )
    return asunto, texto, html


def _no_avisado_aun(fecha_objetivo):
    return or_(
        Socio.recordatorio_enviado_para.is_(None),
        Socio.recordatorio_enviado_para != fecha_objetivo,
    )


def enviar_recordatorios_vencimiento(club_id: int | None = None) -> dict:
    """
    Envía recordatorios de vencimiento para un club específico (`club_id`)
    o para todos los clubes activos si se invoca sin `club_id`.
    Debe ejecutarse dentro de un app context de Flask.
    """
    if club_id is None:
        resumen_global = {}
        clubes = Club.query.filter_by(activo=True).order_by(Club.id.asc()).all()
        for club in clubes:
            resumen_global[club.slug] = enviar_recordatorios_vencimiento(club_id=club.id)
        return resumen_global

    club = Club.query.get(club_id)
    if not club or not club.activo:
        logger.warning("Club id=%s no encontrado o inactivo; se omiten recordatorios.", club_id)
        return {"club_id": club_id, "omitido": True, "motivo": "club_inactivo"}

    dias_aviso = max(0, int(club.dias_aviso_vencimiento or 5))
    zona = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    hoy = datetime.now(zona).date()
    objetivo = hoy + timedelta(days=dias_aviso)

    socios = Socio.query.filter(
        Socio.club_id == club.id,
        Socio.fecha_vencimiento == objetivo,
        Socio.activo.is_(True),
        Socio.email.isnot(None),
        Socio.email != "",
        _no_avisado_aun(objetivo),
    ).all()

    pendientes = [(s.id, s.nombre_apellido, (s.email or "").strip()) for s in socios]

    resumen = {
        "club_id": club.id,
        "club_slug": club.slug,
        "dias_aviso": dias_aviso,
        "fecha_objetivo": str(objetivo),
        "candidatos": len(pendientes),
        "enviados": 0,
        "fallidos": 0,
        "omitidos": 0,
    }

    for socio_id, nombre, email in pendientes:
        if not email:
            resumen["omitidos"] += 1
            continue

        # Reclamo atómico aislado por club_id
        reclamados = (
            Socio.query
            .filter(
                Socio.id == socio_id,
                Socio.club_id == club.id,
                _no_avisado_aun(objetivo)
            )
            .update({"recordatorio_enviado_para": objetivo}, synchronize_session=False)
        )
        db.session.commit()
        if reclamados == 0:
            resumen["omitidos"] += 1
            continue

        try:
            asunto, texto, html = _armar_mensaje(nombre, club.nombre, dias_aviso, objetivo)
            enviar_email(email, asunto, texto, html)
            resumen["enviados"] += 1
        except Exception:
            logger.exception(
                "No se pudo enviar recordatorio al socio id=%s (club_id=%s)",
                socio_id,
                club.id
            )
            Socio.query.filter(
                and_(
                    Socio.id == socio_id,
                    Socio.club_id == club.id,
                    Socio.recordatorio_enviado_para == objetivo
                )
            ).update({"recordatorio_enviado_para": None}, synchronize_session=False)
            db.session.commit()
            resumen["fallidos"] += 1

    logger.info("Recordatorios de vencimiento (%s): %s", club.slug, resumen)
    return resumen