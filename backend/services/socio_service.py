# ──────────────────────────────────────────────
# backend/services/socio_service.py
# Servicio de negocio para socios, cuotas y estado dinámico (Multi-Tenant)
# ──────────────────────────────────────────────

import logging
import re
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo
from config.database import db
from config.settings import Settings
from models.club import Club
from models.socio import Socio, EstadoSocio
from models.cuota import Cuota, TipoCuota, EstadoCuota
from utils.qr_generator import generar_qr_socio

logger = logging.getLogger(__name__)


def _hoy_local():
    tz = ZoneInfo(Settings.APP_TIMEZONE or "America/Argentina/Buenos_Aires")
    return datetime.now(tz).date()


def calcular_estado_dinamico(fecha_vencimiento, club: Club | None = None, hoy=None) -> EstadoSocio:
    """
    Calcula el estado del socio según días de atraso y las reglas del club:
    - HABILITADO: al día o sin fecha de vencimiento (o días de atraso <= 0).
    - SUSPENDIDO: entre 1 y `club.dias_gracia_suspension` días de atraso.
    - DENEGADO: a partir de `club.dias_bloqueo_mora` días de atraso.
    """
    if not fecha_vencimiento:
        return EstadoSocio.HABILITADO

    if isinstance(fecha_vencimiento, str):
        fecha_vencimiento = datetime.strptime(fecha_vencimiento, "%Y-%m-%d").date()

    fecha_ref = hoy or _hoy_local()
    dias_atraso = (fecha_ref - fecha_vencimiento).days

    if dias_atraso <= 0:
        return EstadoSocio.HABILITADO

    dias_gracia = (
        max(0, int(club.dias_gracia_suspension))
        if club and club.dias_gracia_suspension is not None
        else 6
    )
    dias_bloqueo = (
        max(dias_gracia, int(club.dias_bloqueo_mora))
        if club and club.dias_bloqueo_mora is not None
        else 7
    )

    if dias_atraso <= dias_gracia:
        return EstadoSocio.SUSPENDIDO
    if dias_atraso >= dias_bloqueo:
        return EstadoSocio.DENEGADO

    return EstadoSocio.SUSPENDIDO


def _generar_numero_socio_servicio(club: Club, dni: str | None) -> str:
    prefijo = (club.prefijo_socio or club.slug[:3] or "SOC").upper()
    socios_club = Socio.query.filter(
        Socio.club_id == club.id,
        Socio.numero_socio.ilike(f"{prefijo}%")
    ).all()

    numeros = []
    for s in socios_club:
        match = re.search(r"\d+", s.numero_socio or "")
        if match:
            numeros.append(int(match.group()))

    siguiente = max(numeros) + 1 if numeros else 1
    if dni:
        return f"{prefijo}-{siguiente:04d}"
    return f"{prefijo}-{siguiente:04d}"


def registrar_nuevo_socio(socio_data: dict, club_id: int) -> Socio:
    """
    Crea un socio nuevo aislado en `club_id` con su número correlativo, QR y vencimiento inicial.
    """
    club = db.session.get(Club, club_id)
    if not club or not club.activo:
        raise ValueError("Institución no encontrada o inactiva")

    dni = str(socio_data.get("dni") or "").strip()
    if not dni:
        raise ValueError("El DNI del socio es obligatorio")

    numero_socio = (
        str(socio_data.get("numero_socio")).strip().upper()
        if socio_data.get("numero_socio")
        else _generar_numero_socio_servicio(club, dni)
    )

    try:
        qr_codigo = generar_qr_socio(numero_socio)
    except Exception as exc:
        logger.warning("No se pudo generar QR para socio %s (club_id=%s): %s", numero_socio, club_id, exc)
        qr_codigo = None

    fecha_nac = socio_data.get("fecha_nacimiento")
    if isinstance(fecha_nac, str) and fecha_nac.strip():
        fecha_nac = datetime.strptime(fecha_nac.strip(), "%Y-%m-%d").date()
    elif not fecha_nac:
        fecha_nac = None

    hoy = _hoy_local()
    dias_venc = max(1, int(club.dias_aviso_vencimiento or 30))
    fecha_venc = hoy + timedelta(days=dias_venc)

    nombre_completo = str(
        socio_data.get("nombre_apellido") or socio_data.get("nombre") or ""
    ).strip()

    nuevo_socio = Socio(
        club_id=club.id,
        nombre_apellido=nombre_completo,
        dni=dni,
        fecha_nacimiento=fecha_nac,
        fecha_vencimiento=fecha_venc,
        email=str(socio_data.get("email") or "").strip() or None,
        telefono=str(socio_data.get("telefono") or "").strip() or None,
        numero_socio=numero_socio,
        codigo_qr=qr_codigo,
        tipo_socio=str(socio_data.get("tipo_socio") or "REGULAR").upper(),
        disciplina_id=socio_data.get("disciplina_id"),
        apto_medico=bool(socio_data.get("apto_medico", False)),
        apto_comportamiento=bool(socio_data.get("apto_comportamiento", True)),
        estado_dinamico=EstadoSocio.HABILITADO,
        estado=EstadoSocio.HABILITADO.value,
        foto_url=str(socio_data.get("foto_url") or "").strip() or None,
        activo=True,
    )

    db.session.add(nuevo_socio)
    db.session.commit()
    return nuevo_socio


def procesar_pago(socio_id: int, monto, mes: str, nueva_fecha_vencimiento, registrado_por, club_id: int):
    """
    Registra el pago de una cuota dentro de `club_id` y actualiza fecha de vencimiento y estado.
    """
    try:
        socio = Socio.query.filter_by(id=socio_id, club_id=club_id).first()
        if not socio:
            return None, "Socio no encontrado en esta institución"

        club = db.session.get(Club, club_id)

        try:
            monto_decimal = Decimal(str(monto))
        except (InvalidOperation, TypeError, ValueError):
            return None, "Monto de cuota inválido"

        if monto_decimal <= Decimal("0"):
            return None, "El monto debe ser mayor a cero"

        if isinstance(nueva_fecha_vencimiento, str) and nueva_fecha_vencimiento.strip():
            nueva_fecha_vencimiento = datetime.strptime(nueva_fecha_vencimiento.strip(), "%Y-%m-%d").date()

        hoy = _hoy_local()
        nuevo_pago = Cuota(
            club_id=club_id,
            socio_id=socio.id,
            tipo_cuota=TipoCuota.MENSUAL_SOCIO,
            monto=monto_decimal,
            fecha_pago=hoy,
            fecha_vencimiento=nueva_fecha_vencimiento or socio.fecha_vencimiento or hoy,
            mes=mes,
            estado=EstadoCuota.PAGADO,
            registrado_por=registrado_por,
        )

        if nueva_fecha_vencimiento:
            socio.fecha_vencimiento = nueva_fecha_vencimiento
            nuevo_estado = calcular_estado_dinamico(nueva_fecha_vencimiento, club=club, hoy=hoy)
            socio.estado_dinamico = nuevo_estado
            socio.estado = nuevo_estado.value

        db.session.add(nuevo_pago)
        db.session.commit()
        return nuevo_pago, None

    except Exception as exc:
        db.session.rollback()
        logger.exception("Error al procesar pago para socio_id=%s (club_id=%s): %s", socio_id, club_id, exc)
        return None, "Error interno al procesar el pago"


def get_resumen_deuda(socio_id: int, club_id: int):
    """
    Devuelve el resumen de estado y deuda de un socio perteneciente a `club_id`.
    """
    socio = Socio.query.filter_by(id=socio_id, club_id=club_id).first()
    if not socio:
        return None

    club = db.session.get(Club, club_id)
    hoy = _hoy_local()
    estado_actual = calcular_estado_dinamico(socio.fecha_vencimiento, club=club, hoy=hoy)

    if socio.estado_dinamico != estado_actual or socio.estado != estado_actual.value:
        socio.estado_dinamico = estado_actual
        socio.estado = estado_actual.value
        db.session.commit()

    dias_atraso = 0
    if socio.fecha_vencimiento:
        dias_atraso = max(0, (hoy - socio.fecha_vencimiento).days)

    return {
        "socio_id": socio.id,
        "club_id": club_id,
        "numero_socio": socio.numero_socio,
        "nombre": socio.nombre_apellido,
        "estado": estado_actual.value,
        "fecha_vencimiento": str(socio.fecha_vencimiento) if socio.fecha_vencimiento else None,
        "dias_atraso": dias_atraso,
        "qr_codigo": socio.codigo_qr,
    }