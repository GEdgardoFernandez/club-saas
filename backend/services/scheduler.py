# ──────────────────────────────────────────────
# backend/services/scheduler.py
# Planificador en segundo plano (APScheduler)
# Ejecuta mantenimiento diario de cuotas, socios y suscripciones SaaS
# ──────────────────────────────────────────────

import atexit
from apscheduler.schedulers.background import BackgroundScheduler
from cron.update_statuses import ejecutar_actualizacion_diaria

_scheduler = None


def iniciar_scheduler(app):
    """Inicializa el scheduler en segundo plano vinculado al contexto de Flask."""
    global _scheduler
    if _scheduler is not None:
        return _scheduler

    scheduler = BackgroundScheduler(timezone="America/Argentina/Buenos_Aires")

    def tarea_mantenimiento_diario():
        with app.app_context():
            try:
                resultado = ejecutar_actualizacion_diaria()
                print(f"✅ Mantenimiento diario SaaS completado: {resultado}")
            except Exception as e:
                print(f"❌ Error en tarea_mantenimiento_diario: {e}")

    # Ejecución diaria a las 02:00 AM (hora Argentina)
    scheduler.add_job(
        func=tarea_mantenimiento_diario,
        trigger="cron",
        hour=2,
        minute=0,
        id="mantenimiento_diario_saas",
        replace_existing=True,
    )

    scheduler.start()
    _scheduler = scheduler
    atexit.register(lambda: scheduler.shutdown(wait=False))
    return scheduler


# Alias para compatibilidad con app.py
init_scheduler = iniciar_scheduler