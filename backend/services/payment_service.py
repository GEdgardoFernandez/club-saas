# ──────────────────────────────────────────────
# backend/services/payment_service.py
# Servicio de cálculo de morosidad y actualización de estados (Multi-Tenant)
# Respeta dias_gracia_suspension y dias_bloqueo_mora de cada Club
# ──────────────────────────────────────────────

from datetime import datetime
from zoneinfo import ZoneInfo
from sqlalchemy.orm import joinedload
from config.database import db
from config.settings import Settings
from models.club import Club
from models.socio import Socio, EstadoSocio


def _fecha_hoy_local() -> datetime.date:
    """Devuelve la fecha de hoy según la zona horaria configurada de la aplicación."""
    tz = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    return datetime.now(tz).date()


def calcular_dias_atraso(socio: Socio, hoy=None) -> int:
    """
    Calcula cuántos días de atraso tiene un socio respecto a su fecha_vencimiento.
    Devuelve 0 si está al día o no tiene fecha de vencimiento.
    """
    if not socio or not socio.fecha_vencimiento:
        return 0
    fecha_ref = hoy or _fecha_hoy_local()
    dias = (fecha_ref - socio.fecha_vencimiento).days
    return max(0, dias)


def evaluar_estado_socio(socio: Socio, hoy=None, forzar_habilitacion: bool = False) -> EstadoSocio:
    """
    Evalúa el estado correspondiente al socio según su fecha_vencimiento
    y los días de gracia/bloqueo configurados en su Club.
    """
    estado_actual = (
        socio.estado_dinamico
        if isinstance(socio.estado_dinamico, EstadoSocio)
        else EstadoSocio[str(socio.estado).upper()]
        if socio.estado and str(socio.estado).upper() in EstadoSocio.__members__
        else EstadoSocio.HABILITADO
    )

    # Si está suspendido manualmente y no se fuerza actualización, se preserva
    if estado_actual == EstadoSocio.SUSPENDIDO and not forzar_habilitacion:
        return EstadoSocio.SUSPENDIDO

    if not socio.fecha_vencimiento:
        return EstadoSocio.DENEGADO

    dias_atraso = calcular_dias_atraso(socio, hoy=hoy)
    club = socio.club
    dias_gracia = max(0, int(club.dias_gracia_suspension)) if club and club.dias_gracia_suspension is not None else 6
    dias_bloqueo = max(dias_gracia, int(club.dias_bloqueo_mora)) if club and club.dias_bloqueo_mora is not None else 7

    if dias_atraso == 0:
        return EstadoSocio.HABILITADO
    if dias_atraso <= dias_gracia:
        return EstadoSocio.SUSPENDIDO
    if dias_atraso >= dias_bloqueo:
        return EstadoSocio.DENEGADO

    return EstadoSocio.SUSPENDIDO


def _actualizar_club(club_id: int, hoy) -> dict:
    """Actualiza los estados de los socios activos de un único club."""
    socios = (
        Socio.query
        .options(joinedload(Socio.club))
        .filter_by(club_id=club_id, activo=True)
        .all()
    )

    actualizados = 0
    for socio in socios:
        estado_previo = socio.estado_dinamico.value if socio.estado_dinamico else socio.estado
        nuevo_estado = evaluar_estado_socio(socio, hoy=hoy, forzar_habilitacion=False)

        if (
            socio.estado != nuevo_estado.value
            or socio.estado_dinamico != nuevo_estado
        ):
            socio.estado = nuevo_estado.value
            socio.estado_dinamico = nuevo_estado
            if nuevo_estado.value != estado_previo:
                actualizados += 1

    return {
        "club_id": club_id,
        "total_socios": len(socios),
        "actualizados": actualizados,
    }


def actualizar_estados_todos(club_id: int | None = None) -> dict:
    """
    Actualiza el estado de los socios activos según días de atraso y reglas del club.
    - Si se pasa `club_id`, opera únicamente sobre ese club.
    - Si `club_id` es None, recorre todos los clubes activos de forma aislada.
    """
    try:
        hoy = _fecha_hoy_local()

        if club_id is not None:
            resumen = _actualizar_club(club_id, hoy)
            db.session.commit()
            return {
                "mensaje": "Estados actualizados correctamente",
                **resumen,
            }

        clubes = Club.query.filter_by(activo=True).order_by(Club.id.asc()).all()
        total_socios = 0
        total_actualizados = 0
        detalle_clubes = {}

        for club in clubes:
            resumen_club = _actualizar_club(club.id, hoy)
            detalle_clubes[club.slug] = resumen_club
            total_socios += resumen_club["total_socios"]
            total_actualizados += resumen_club["actualizados"]

        db.session.commit()
        return {
            "mensaje": "Estados actualizados correctamente",
            "total_socios": total_socios,
            "actualizados": total_actualizados,
            "por_club": detalle_clubes,
        }

    except Exception:
        db.session.rollback()
        raise