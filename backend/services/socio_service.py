# ──────────────────────────────────────────────
# services/socio_service.py
# Actualizado para el nuevo modelo de socio
# ──────────────────────────────────────────────

from models.socio import Socio, EstadoSocio
from models.cuota import Cuota
from config.database import db
from datetime import date, datetime
from utils.qr_generator import generar_qr_socio

def calcular_estado_dinamico(fecha_vencimiento):
    """
    Calcula el estado del socio según días de atraso.
    HABILITADO: al día
    SUSPENDIDO: 1 a 6 días de atraso
    DENEGADO: 7+ días de atraso
    """
    if not fecha_vencimiento:
        return EstadoSocio.HABILITADO

    if isinstance(fecha_vencimiento, str):
        fecha_vencimiento = datetime.strptime(fecha_vencimiento, "%Y-%m-%d").date()

    hoy = date.today()
    dias_atraso = (hoy - fecha_vencimiento).days

    if dias_atraso <= 0:
        return EstadoSocio.HABILITADO
    elif 1 <= dias_atraso <= 6:
        return EstadoSocio.SUSPENDIDO
    else:
        return EstadoSocio.DENEGADO


def registrar_nuevo_socio(socio_data):
    """
    Crea un socio nuevo con el nuevo modelo.
    """
    dni = socio_data.get('dni')
    numero_socio = socio_data.get('numero_socio', f"COD-{dni}")

    # Generamos el QR
    try:
        qr_base64 = generar_qr_socio(numero_socio)
    except:
        qr_base64 = None

    # Fecha de nacimiento
    fecha_nac = socio_data.get('fecha_nacimiento')
    if isinstance(fecha_nac, str) and fecha_nac:
        fecha_nac = datetime.strptime(fecha_nac, "%Y-%m-%d").date()

    # Fecha de vencimiento — por defecto 30 días desde hoy
    from datetime import timedelta
    fecha_venc = date.today() + timedelta(days=30)

    nuevo_socio = Socio(
        nombre_apellido=socio_data.get('nombre'),
        dni=dni,
        fecha_nacimiento=fecha_nac,
        fecha_vencimiento=fecha_venc,
        email=socio_data.get('email'),
        telefono=socio_data.get('telefono'),
        numero_socio=numero_socio,
        codigo_qr=qr_base64,
        club=socio_data.get('club', 'codeba').upper(),
        tipo_socio=socio_data.get('tipo_socio', 'REGULAR'),
        disciplina_id=socio_data.get('disciplina_id'),
        apto_medico=socio_data.get('apto_medico', False),
        apto_comportamiento=socio_data.get('apto_comportamiento', False),
        estado_dinamico=EstadoSocio.HABILITADO,
        foto_url=socio_data.get('foto_url', '')
    )

    db.session.add(nuevo_socio)
    db.session.commit()
    return nuevo_socio


def procesar_pago(socio_id, monto, mes, nueva_fecha_vencimiento, registrado_por):
    """
    Procesa el pago de una cuota.
    """
    socio = db.session.query(Socio).get(socio_id)
    if not socio:
        return None, "Socio no encontrado"

    if isinstance(nueva_fecha_vencimiento, str):
        nueva_fecha_vencimiento = datetime.strptime(nueva_fecha_vencimiento, "%Y-%m-%d").date()

    nuevo_pago = Cuota(
        socio_id=socio_id,
        monto=monto,
        fecha_pago=date.today(),
        mes=mes,
        estado='pagado',
        registrado_por=registrado_por
    )

    if nueva_fecha_vencimiento:
        socio.fecha_vencimiento = nueva_fecha_vencimiento
        socio.estado_dinamico = calcular_estado_dinamico(nueva_fecha_vencimiento)

    db.session.add(nuevo_pago)
    db.session.commit()

    return nuevo_pago, None


def get_resumen_deuda(socio_id):
    """
    Devuelve el resumen de deuda de un socio.
    """
    socio = db.session.query(Socio).get(socio_id)
    if not socio:
        return None

    estado_actual = calcular_estado_dinamico(socio.fecha_vencimiento)
    if socio.estado_dinamico != estado_actual:
        socio.estado_dinamico = estado_actual
        db.session.commit()

    dias_atraso = 0
    if socio.fecha_vencimiento:
        dias_atraso = max(0, (date.today() - socio.fecha_vencimiento).days)

    return {
        "socio_id": socio.id,
        "numero_socio": socio.numero_socio,
        "nombre": socio.nombre_apellido,
        "estado": socio.estado_dinamico.value if socio.estado_dinamico else "HABILITADO",
        "fecha_vencimiento": str(socio.fecha_vencimiento) if socio.fecha_vencimiento else None,
        "dias_atraso": dias_atraso,
        "qr_codigo": socio.codigo_qr
    }