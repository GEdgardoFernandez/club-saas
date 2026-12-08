# ──────────────────────────────────────────────
# backend/cron/update_statuses.py
# Tareas diarias/mensuales Multi-Tenant:
# 1. Suspensión de clubes SaaS con membresía vencida
# 2. Generación idempotente de cuotas mensuales (Socio / Gimnasio)
# 3. Actualización de estados de socios morosos por club
# ──────────────────────────────────────────────

from datetime import date
from decimal import Decimal
from config.database import db
from models.club import Club
from models.socio import Socio, expirar_socios_vencidos
from models.disciplina import Disciplina
from models.cuota import Cuota, TipoCuota, EstadoCuota


def _calcular_vencimiento_mes(hoy: date, disciplina_nombre: str | None, plan_saas: str) -> date:
    texto = (disciplina_nombre or "").lower()
    es_voley = plan_saas != "BASICO" and ("voley" in texto or "vóley" in texto)
    dia = 10 if es_voley else 15
    return date(hoy.year, hoy.month, dia)


def generar_cuotas_mensuales_club(club: Club, hoy: date | None = None) -> int:
    """
    Genera de forma idempotente las cuotas ADEUDADO del mes actual para todos
    los socios activos REGULARES del club que posean disciplina con arancel > 0.
    """
    hoy = hoy or date.today()
    mes_actual = hoy.strftime("%Y-%m")
    plan_saas = (getattr(club, "plan_saas", "BASICO") or "BASICO").upper()

    socios_activos = Socio.query.filter(
        Socio.club_id == club.id,
        Socio.activo.is_(True),
        Socio.tipo_socio == "REGULAR",
        Socio.disciplina_id.isnot(None),
    ).all()

    if not socios_activos:
        return 0

    # Precarga disciplinas del club en memoria para evitar consultas N+1
    disciplinas_map = {
        d.id: d
        for d in Disciplina.query.filter_by(club_id=club.id, activo=True).all()
    }

    # Precarga IDs de socios que ya tienen cuota generada este mes
    socios_con_cuota_mes = {
        row[0]
        for row in db.session.query(Cuota.socio_id)
        .filter(
            Cuota.club_id == club.id,
            Cuota.mes == mes_actual,
        )
        .all()
    }

    creadas = 0
    for socio in socios_activos:
        if socio.id in socios_con_cuota_mes:
            continue

        disciplina = disciplinas_map.get(socio.disciplina_id)
        if not disciplina or Decimal(str(disciplina.monto or 0)) <= Decimal("0"):
            continue

        es_gimnasio = (
            bool(disciplina.plan)
            or bool(socio.plan_gimnasio)
            or "gimnasio" in (disciplina.nombre or "").lower()
            or "gym" in (disciplina.nombre or "").lower()
        )
        tipo_cuota = (
            TipoCuota.MEMBRESIA_GIMNASIO if es_gimnasio else TipoCuota.MENSUAL_SOCIO
        )
        fecha_venc = _calcular_vencimiento_mes(hoy, disciplina.nombre, plan_saas)

        nueva_cuota = Cuota(
            club_id=club.id,
            socio_id=socio.id,
            tipo_cuota=tipo_cuota,
            monto=disciplina.monto,
            estado=EstadoCuota.ADEUDADO,
            fecha_vencimiento=fecha_venc,
            mes=mes_actual,
        )
        db.session.add(nueva_cuota)
        creadas += 1

    if creadas:
        db.session.commit()

    return creadas


def ejecutar_actualizacion_diaria() -> dict:
    """
    Ejecuta el mantenimiento diario completo sobre todos los clubes del SaaS.
    """
    hoy = date.today()
    resumen = {
        "fecha": str(hoy),
        "clubes_suspendidos": 0,
        "cuotas_generadas": 0,
        "socios_expirados": 0,
    }

    clubes = Club.query.filter_by(activo=True).all()
    for club in clubes:
        # 1. Verificar vencimiento de membresía SaaS del club
        venc_club = getattr(club, "vencimiento_membresia", None)
        if venc_club and venc_club < hoy:
            if getattr(club, "estado_suscripcion", None) != "SUSPENDIDO":
                club.estado_suscripcion = "SUSPENDIDO"
                db.session.commit()
                resumen["clubes_suspendidos"] += 1
            continue

        # 2. Generar cuotas mensuales pendientes de forma idempotente
        resumen["cuotas_generadas"] += generar_cuotas_mensuales_club(club, hoy=hoy)

        # 3. Expirar socios fuera del período de gracia
        resumen["socios_expirados"] += expirar_socios_vencidos(club.id)

    return resumen