# ──────────────────────────────────────────────
# Servicio de pagos y actualización de estados
# Contiene la lógica para:
# - Actualizar el estado de TODOS los socios
#   automáticamente según días de atraso
# - Este servicio corre todos los días solo
# ──────────────────────────────────────────────

from models.socio import Socio
from config.database import db
from datetime import date

def actualizar_estados_todos():
    """
    Recorre todos los socios activos y actualiza
    su estado según los días de atraso de la cuota.
    Este método se llama automáticamente todos los días.
    """
    socios = Socio.query.filter_by(activo=True).all()
    
    actualizados = 0
    for socio in socios:
        estado_anterior = socio.estado
        socio.actualizar_estado()
        if socio.estado != estado_anterior:
            actualizados += 1

    db.session.commit()
    return {
        "mensaje": f"Estados actualizados correctamente",
        "total_socios": len(socios),
        "actualizados": actualizados
    }

def calcular_dias_atraso(socio):
    """
    Calcula cuántos días de atraso tiene un socio.
    Devuelve 0 si está al día o no tiene fecha de vencimiento.
    """
    if not socio.fecha_vencimiento:
        return 0
    dias = (date.today() - socio.fecha_vencimiento).days
    return max(0, dias)