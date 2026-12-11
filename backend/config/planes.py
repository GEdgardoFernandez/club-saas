# ──────────────────────────────────────────────
# backend/config/planes.py
# Configuración centralizada de límites y permisos por Plan SaaS
# ──────────────────────────────────────────────

PLANES_CONFIG = {
    'BASICO': {
        'max_usuarios': 1,
        'gestion_usuarios': False,
        'gestion_disciplinas': False,
        'finanzas': False,
        'venta_entradas': False,
        'ingresos_vivo': False,
        'eliminar_socios': False,
        'medios_pago': {'EFECTIVO'},
    },
    'INTERMEDIO': {
        'max_usuarios': 5,
        'gestion_usuarios': True,
        'gestion_disciplinas': True,
        'finanzas': True,
        'venta_entradas': True,
        'ingresos_vivo': True,
        'eliminar_socios': False,
        'medios_pago': {'EFECTIVO', 'TRANSFERENCIA'},
    },
    'AVANZADO': {
        'max_usuarios': None,  # Ilimitado
        'gestion_usuarios': True,
        'gestion_disciplinas': True,
        'finanzas': True,
        'venta_entradas': True,
        'ingresos_vivo': True,
        'eliminar_socios': True,
        'medios_pago': {'EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'},
    },
}


def normalizar_plan(plan_raw: str | None) -> str:
    clave = str(plan_raw or 'BASICO').strip().upper()
    if clave in {'BASIC', 'BASICO', 'INICIAL', 'STARTER'}:
        return 'BASICO'
    if clave in {'INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'}:
        return 'INTERMEDIO'
    if clave in {'AVANZADO', 'ENTERPRISE', 'FULL'}:
        return 'AVANZADO'
    return 'BASICO'


def obtener_config_plan(club) -> dict:
    codigo = normalizar_plan(getattr(club, 'plan_saas', 'BASICO'))
    return {
        'codigo': codigo,
        **PLANES_CONFIG[codigo],
    }