# ──────────────────────────────────────────────
# backend/services/scheduler.py
# Scheduler diario de morosidad y recordatorios de vencimiento (Multi-Tenant)
# ──────────────────────────────────────────────

import atexit
import logging
import os
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import text
from config.database import db
from config.settings import Settings
from models.club import Club
from services.payment_service import actualizar_estados_todos
from services.recordatorio_service import enviar_recordatorios_vencimiento

logger = logging.getLogger(__name__)

_scheduler = None
_lock_conn = None
_ADVISORY_LOCK_ID = 84729103


def _adquirir_lock_bd() -> bool:
    """Mantiene una conexión abierta con advisory lock de PostgreSQL durante el job."""
    global _lock_conn
    try:
        if db.engine.dialect.name != "postgresql":
            return True
        conn = db.engine.connect()
        locked = bool(
            conn.execute(
                text("SELECT pg_try_advisory_lock(:lock_id)"),
                {"lock_id": _ADVISORY_LOCK_ID}
            ).scalar()
        )
        if not locked:
            conn.close()
            return False
        _lock_conn = conn
        return True
    except Exception:
        logger.warning("No se pudo verificar advisory lock en BD; se continúa con la ejecución local.")
        return True


def _liberar_lock_bd() -> None:
    """Libera el advisory lock y cierra la conexión dedicada."""
    global _lock_conn
    if _lock_conn is None:
        return
    try:
        if db.engine.dialect.name == "postgresql":
            _lock_conn.execute(
                text("SELECT pg_advisory_unlock(:lock_id)"),
                {"lock_id": _ADVISORY_LOCK_ID}
            )
    except Exception:
        logger.debug("No se pudo liberar advisory lock al finalizar el job.")
    finally:
        try:
            _lock_conn.close()
        except Exception:
            pass
        _lock_conn = None


def ejecutar_job_diario_clubes() -> dict:
    """
    Ejecuta el ciclo diario para todos los clubes activos:
    1. Actualiza estados de morosidad según días de atraso de cada club.
    2. Envía recordatorios de vencimiento según dias_aviso_vencimiento de cada club.
    """
    if not _adquirir_lock_bd():
        logger.info("Otro worker ya está ejecutando el job diario; se omite.")
        return {"omitido": True, "motivo": "lock_activo"}

    resumen_por_club = {}
    try:
        clubes_activos = Club.query.filter_by(activo=True).order_by(Club.id.asc()).all()
        for club in clubes_activos:
            try:
                resumen_estados = actualizar_estados_todos(club_id=club.id)
                resumen_mails = enviar_recordatorios_vencimiento(club_id=club.id)
                resumen_por_club[club.slug] = {
                    "estados": resumen_estados,
                    "recordatorios": resumen_mails,
                }
            except Exception:
                db.session.rollback()
                logger.exception(
                    "Error en job diario para el club slug=%s (id=%s)",
                    club.slug,
                    club.id
                )
                resumen_por_club[club.slug] = {"error": "fallo_job_diario"}
        return resumen_por_club
    finally:
        _liberar_lock_bd()


def init_scheduler(app):
    global _scheduler

    @app.cli.command("enviar-recordatorios")
    def comando_enviar_recordatorios():
        """Ejecuta manualmente el ciclo diario de estados y recordatorios."""
        with app.app_context():
            print(ejecutar_job_diario_clubes())

    if _scheduler is not None:
        return

    if os.getenv("ENABLE_SCHEDULER", "true").strip().lower() != "true":
        logger.info("Scheduler desactivado por ENABLE_SCHEDULER")
        return

    if app.debug and os.environ.get("WERKZEUG_RUN_MAIN") != "true":
        return

    zona_horaria = os.getenv("RECORDATORIOS_TZ") or Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires"

    try:
        hora = int(os.getenv("RECORDATORIOS_HORA", "9"))
        if not 0 <= hora <= 23:
            raise ValueError("Hora fuera de rango 0-23")
    except ValueError:
        logger.warning("RECORDATORIOS_HORA inválido; se usa la hora por defecto (9)")
        hora = 9

    def job():
        with app.app_context():
            try:
                ejecutar_job_diario_clubes()
            except Exception:
                db.session.rollback()
                logger.exception("Falló el job diario de morosidad y recordatorios")

    _scheduler = BackgroundScheduler(timezone=zona_horaria)
    _scheduler.add_job(
        job,
        CronTrigger(hour=hora, minute=0, timezone=zona_horaria),
        id="job_diario_clubes",
        replace_existing=True,
        coalesce=True,
        misfire_grace_time=3600,
    )
    _scheduler.start()
    atexit.register(lambda: _scheduler.shutdown(wait=False) if _scheduler and _scheduler.running else None)
    logger.info("Scheduler iniciado: job diario todos los días a las %02d:00 (%s)", hora, zona_horaria)