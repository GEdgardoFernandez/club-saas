# ──────────────────────────────────────────────
# services/recordatorio_service.py
# Recordatorio de vencimiento de cuota.
#
# Toma de la tabla socios: nombre_apellido, email y fecha_vencimiento.
# Cada vez que corre, busca a los socios cuya cuota vence exactamente
# dentro de DIAS_ANTICIPACION días y les manda un mail.
#
# Anti-duplicados: la columna socios.recordatorio_enviado_para guarda
# la fecha de vencimiento ya avisada. Si el job corre dos veces el mismo
# día (reinicio del servidor, varios workers de gunicorn) no se manda
# dos veces: cada socio se "reclama" con un UPDATE atómico antes de
# enviarle el mail.
#
# Debe llamarse dentro de un app context de Flask.
# ──────────────────────────────────────────────

import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import or_

from config.database import db
from models.socio import Socio
from services.email_service import enviar_email

logger = logging.getLogger(__name__)

DIAS_ANTICIPACION = 5
# El servidor (Railway) corre en UTC: sin esto, "hoy" sería mañana
# a partir de las 21:00 hora argentina.
ZONA_HORARIA = ZoneInfo("America/Argentina/Buenos_Aires")


def _armar_mensaje(nombre, fecha_vencimiento):
    nombre = (nombre or "socio/a").strip()
    fecha_txt = fecha_vencimiento.strftime("%d/%m/%Y")
    asunto = f"Tu cuota vence en {DIAS_ANTICIPACION} días"
    texto = (
        f"Hola {nombre},\n\n"
        f"Te recordamos que tu cuota del club vence el {fecha_txt} "
        f"(en {DIAS_ANTICIPACION} días).\n"
        f"Para seguir ingresando sin problemas, acercate a regularizarla "
        f"antes de esa fecha.\n\n"
        f"Si ya pagaste, ignorá este mensaje.\n\n"
        f"Saludos,\nCO.DE.BA Club"
    )
    html = (
        f"<p>Hola <b>{nombre}</b>,</p>"
        f"<p>Te recordamos que tu cuota del club vence el <b>{fecha_txt}</b> "
        f"(en {DIAS_ANTICIPACION} días).</p>"
        f"<p>Para seguir ingresando sin problemas, acercate a regularizarla "
        f"antes de esa fecha.</p>"
        f"<p>Si ya pagaste, ignorá este mensaje.</p>"
        f"<p>Saludos,<br>CO.DE.BA Club</p>"
    )
    return asunto, texto, html


def _no_avisado_aun(fecha_objetivo):
    return or_(
        Socio.recordatorio_enviado_para.is_(None),
        Socio.recordatorio_enviado_para != fecha_objetivo,
    )


def enviar_recordatorios_vencimiento():
    hoy = datetime.now(ZONA_HORARIA).date()
    objetivo = hoy + timedelta(days=DIAS_ANTICIPACION)

    socios = Socio.query.filter(
        Socio.fecha_vencimiento == objetivo,
        Socio.activo.is_(True),
        Socio.email.isnot(None),
        Socio.email != "",
        _no_avisado_aun(objetivo),
    ).all()

    # Copiamos los datos antes de los commit (que expiran los objetos ORM)
    pendientes = [(s.id, s.nombre_apellido, (s.email or "").strip()) for s in socios]

    resumen = {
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

        # Reclamo atómico: si otro proceso ya lo tomó, devuelve 0 filas
        reclamados = (
            Socio.query
            .filter(Socio.id == socio_id, _no_avisado_aun(objetivo))
            .update({"recordatorio_enviado_para": objetivo}, synchronize_session=False)
        )
        db.session.commit()
        if reclamados == 0:
            resumen["omitidos"] += 1
            continue

        try:
            asunto, texto, html = _armar_mensaje(nombre, objetivo)
            enviar_email(email, asunto, texto, html)
            resumen["enviados"] += 1
        except Exception:
            logger.exception("No se pudo enviar el recordatorio al socio id=%s", socio_id)
            # Liberamos el reclamo para poder reintentar en la próxima corrida
            Socio.query.filter(Socio.id == socio_id).update(
                {"recordatorio_enviado_para": None}, synchronize_session=False
            )
            db.session.commit()
            resumen["fallidos"] += 1

    logger.info("Recordatorios de vencimiento: %s", resumen)
    return resumen
