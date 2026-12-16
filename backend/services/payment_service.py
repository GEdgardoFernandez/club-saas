# ──────────────────────────────────────────────
# backend/services/payment_service.py
# Servicio de cálculo de morosidad y actualización de estados (Multi-Tenant)
# Respeta dias_gracia_suspension y dias_bloqueo_mora de cada Club
# ──────────────────────────────────────────────
from datetime import datetime, date
from zoneinfo import ZoneInfo
from sqlalchemy.orm import joinedload
from config.database import db
from config.settings import Settings
from models.club import Club
from models.socio import Socio, EstadoSocio
from models.cuota import Cuota, EstadoCuota


def _fecha_hoy_local() -> date:
    tz = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    return datetime.now(tz).date()


def socio_tiene_cuota_mes_paga(socio_id: int, club_id: int, periodo_ym: str) -> bool:
    """Verifica en Cuota (mes='YYYY-MM') si el socio ya pagó el período."""
    pago = Cuota.query.filter_by(
        club_id=club_id,
        socio_id=socio_id,
        mes=periodo_ym,
        estado=EstadoCuota.PAGO,
    ).first()
    return pago is not None


def calcular_dias_atraso(socio: Socio, hoy=None) -> int:
    if not socio or not socio.fecha_vencimiento:
        return 0
    fecha_ref = hoy or _fecha_hoy_local()
    return max(0, (fecha_ref - socio.fecha_vencimiento).days)


def evaluar_estado_socio(socio: Socio, hoy=None, forzar_habilitacion: bool = False) -> EstadoSocio:
    """
    - Del 1 al 10 de cada mes: el socio está en plazo para pagar su cuota mensual (HABILITADO),
      salvo que arrastre deuda de meses anteriores.
    - Pasado el día 10 sin haber abonado el mes corriente: pasa a DENEGADO (Moroso),
      se bloquea su ingreso al club y queda desafectado del equipo hasta regularizar.
    """
    fecha_ref = hoy or _fecha_hoy_local()

    estado_actual = (
        socio.estado_dinamico
        if isinstance(socio.estado_dinamico, EstadoSocio)
        else EstadoSocio[str(socio.estado).upper()]
        if socio.estado and str(socio.estado).upper() in EstadoSocio.__members__
        else EstadoSocio.HABILITADO
    )

    if estado_actual == EstadoSocio.SUSPENDIDO and not forzar_habilitacion:
        return EstadoSocio.SUSPENDIDO

    # Categorías con arancel $0 (ej. senior/exento) no entran en mora
    disc_obj = getattr(socio, 'disciplina_rel', None)
    if disc_obj is not None and getattr(disc_obj, 'precio_mensual', None) is not None:
        if float(disc_obj.precio_mensual) <= 0:
            return EstadoSocio.HABILITADO

    periodo_actual = fecha_ref.strftime("%Y-%m")
    if socio_tiene_cuota_mes_paga(socio.id, socio.club_id, periodo_actual):
        return EstadoSocio.HABILITADO

    # En payment_service.py -> dentro de evaluar_estado_socio(socio, hoy):
    club = getattr(socio, 'club', None)
    dia_limite = int(getattr(club, 'dia_limite_pago', 10) or 10)

     if fecha_ref.day <= dia_limite:
         if socio.fecha_vencimiento and socio.fecha_vencimiento < date(fecha_ref.year, fecha_ref.month, 1):
             return EstadoSocio.DENEGADO
        return EstadoSocio.HABILITADO

    return EstadoSocio.DENEGADO


def aplicar_estado_y_desafectacion(socio: Socio, nuevo_estado: EstadoSocio) -> bool:
    estado_previo = socio.estado_dinamico.value if socio.estado_dinamico else socio.estado
    es_moroso = (nuevo_estado == EstadoSocio.DENEGADO)

    socio.estado = nuevo_estado.value
    socio.estado_dinamico = nuevo_estado
    socio.desafectado = es_moroso

    return nuevo_estado.value != estado_previo


def _actualizar_club(club_id: int, hoy: date) -> dict:
    socios = (
        Socio.query
        .options(joinedload(Socio.club), joinedload(Socio.disciplina_rel))
        .filter_by(club_id=club_id, activo=True)
        .all()
    )

    actualizados = 0
    for socio in socios:
        nuevo_estado = evaluar_estado_socio(socio, hoy=hoy, forzar_habilitacion=False)
        if aplicar_estado_y_desafectacion(socio, nuevo_estado):
            actualizados += 1

    return {
        "club_id": club_id,
        "total_socios": len(socios),
        "actualizados": actualizados,
    }


def actualizar_estados_todos(club_id: int | None = None) -> dict:
    try:
        hoy = _fecha_hoy_local()

        if club_id is not None:
            resumen = _actualizar_club(club_id, hoy)
            db.session.commit()
            return {"mensaje": "Estados actualizados correctamente", **resumen}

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