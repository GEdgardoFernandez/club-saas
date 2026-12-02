# ──────────────────────────────────────────────
# scheduler.py
# Ejecuta el recordatorio de vencimientos 1 vez por día, solo, dentro
# del mismo proceso de la app Flask.
#
# Variables de entorno (todas opcionales):
#   ENABLE_SCHEDULER=false   -> desactiva el job (ej: en un 2do servicio)
#   RECORDATORIOS_HORA=9     -> hora local (Argentina) de ejecución, 0-23
#
# Uso en app.py (después de crear app e inicializar db):
#   from scheduler import init_scheduler
#   init_scheduler(app)
# ──────────────────────────────────────────────

import logging
import os

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from services.recordatorio_service import enviar_recordatorios_vencimiento

logger = logging.getLogger(__name__)

ZONA_HORARIA = "America/Argentina/Buenos_Aires"
_scheduler = None


def init_scheduler(app):
    global _scheduler

    # Comando manual, siempre disponible:  flask enviar-recordatorios
    # (sirve para probar y también para usar un Cron Job externo)
    @app.cli.command("enviar-recordatorios")
    def comando_enviar_recordatorios():
        print(enviar_recordatorios_vencimiento())

    if _scheduler is not None:
        return
    if os.getenv("ENABLE_SCHEDULER", "true").lower() != "true":
        logger.info("Scheduler de recordatorios desactivado por ENABLE_SCHEDULER")
        return
    # Con el reloader de Flask en debug, la app arranca dos veces
    if app.debug and os.environ.get("WERKZEUG_RUN_MAIN") != "true":
        return

    def job():
        with app.app_context():
            try:
                enviar_recordatorios_vencimiento()
            except Exception:
                logger.exception("Falló el job de recordatorios de vencimiento")

    hora = int(os.getenv("RECORDATORIOS_HORA", "9"))
    _scheduler = BackgroundScheduler(timezone=ZONA_HORARIA)
    _scheduler.add_job(
        job,
        CronTrigger(hour=hora, minute=0, timezone=ZONA_HORARIA),
        id="recordatorios_vencimiento",
        replace_existing=True,
        coalesce=True,
        misfire_grace_time=3600,  # si el server estaba caído a la hora, corre igual hasta 1h después
    )
    _scheduler.start()
    logger.info("Scheduler iniciado: recordatorios todos los días a las %02d:00 (%s)", hora, ZONA_HORARIA)
