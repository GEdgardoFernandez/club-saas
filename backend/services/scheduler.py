from apscheduler.schedulers.background import BackgroundScheduler
from zoneinfo import ZoneInfo
from config.settings import Settings
from services.payment_service import actualizar_estados_todos
from services.recordatorio_service import procesar_notificaciones_y_morosidad_diaria


def init_scheduler(app):
    tz = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    scheduler = BackgroundScheduler(timezone=tz)

    def tarea_diaria_cuotas():
        with app.app_context():
            actualizar_estados_todos()
            procesar_notificaciones_y_morosidad_diaria()

    # Se ejecuta todos los días a las 08:30 AM
    scheduler.add_job(
        tarea_diaria_cuotas,
        trigger='cron',
        hour=8,
        minute=30,
        id='tarea_diaria_cuotas_y_mails',
        replace_existing=True,
    )
    scheduler.start()
    return scheduler


iniciar_scheduler = init_scheduler