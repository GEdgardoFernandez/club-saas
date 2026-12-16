import html as html_lib
import logging
from sqlalchemy.orm import joinedload
from config.database import db
from models.club import Club
from models.socio import Socio, EstadoSocio
from models.notificacion_cuota import NotificacionCuota
from services.payment_service import (
    _fecha_hoy_local,
    socio_tiene_cuota_mes_paga,
    aplicar_estado_y_desafectacion,
)
from utils.email_sender import enviar_correo_html

logger = logging.getLogger(__name__)

MESES_ES = [
    "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
]


def _datos_actividad_socio(socio: Socio) -> tuple[str, str, float]:
    disc_rel = getattr(socio, 'disciplina_rel', None)
    nombre_disc = (
        getattr(disc_rel, 'nombre', None)
        or socio.disciplina
        or "Actividad deportiva"
    )
    categoria = (
        getattr(disc_rel, 'categoria', None)
        or socio.categoria
        or "General"
    )
    precio = float(getattr(disc_rel, 'precio_mensual', 0) or 0)
    return (nombre_disc, categoria, precio)


def _construir_email_etapa(
    club: Club,
    socio: Socio,
    etapa: str,
    mes_nombre: str,
    anio: int,
) -> tuple[str, str, str]:
    nombre_club = club.nombre or "Tu Club"
    club_esc = html_lib.escape(nombre_club)
    socio_esc = html_lib.escape(socio.nombre_apellido)
    color_primario = getattr(club, 'color_primario', None) or "#0f172a"

    disciplina, categoria, monto = _datos_actividad_socio(socio)
    disc_esc = html_lib.escape(disciplina)
    cat_esc = html_lib.escape(categoria)
    monto_txt = f"${monto:,.0f}".replace(",", ".") if monto > 0 else "según arancel vigente"

    if etapa == 'DIA_1_RECORDATORIO':
        asunto = f"{nombre_club} - Recordatorio de cuota {mes_nombre} {anio} (Vencimiento día 10)"
        badge_color = "#0284c7"
        badge_texto = "PERÍODO DE PAGO HABILITADO (1 AL 10)"
        titulo = f"Recordatorio de Cuota — {mes_nombre} {anio}"
        texto_plano = (
            f"Hola {socio.nombre_apellido}, te recordamos desde {nombre_club} que podés abonar "
            f"tu cuota de {mes_nombre} {anio} ({disciplina} - {categoria}) del 1 al 10 de {mes_nombre}."
        )
        cuerpo = f"""
            <p>Hola <strong>{socio_esc}</strong>,</p>
            <p>Te recordamos que ya está habilitado el pago de la cuota correspondiente a
            <strong>{mes_nombre} {anio}</strong> para <strong>{disc_esc} — Categoría {cat_esc}</strong>.</p>
            <div style="background:#f8fafc;border-left:4px solid #0284c7;padding:12px 14px;border-radius:6px;margin:14px 0;">
                <p style="margin:0 0 4px 0;"><strong>Plazo de pago en término:</strong> del 1 al 10 de {mes_nombre}</p>
                <p style="margin:0;"><strong>Importe:</strong> {monto_txt}</p>
            </div>
            <p>Abonando dentro de este plazo mantenés tu ingreso habilitado y tu participación activa en el equipo.</p>
        """

    elif etapa == 'DIA_5_ULTIMO_AVISO':
        asunto = f"{nombre_club} - Cuota vencida {mes_nombre}: último plazo día 10 para no quedar desafectado"
        badge_color = "#d97706"
        badge_texto = "ÚLTIMO PLAZO: DÍA 10"
        titulo = "Aviso de Cuota Vencida — Último Término Día 10"
        texto_plano = (
            f"Hola {socio.nombre_apellido}, tu cuota de {mes_nombre} {anio} ({disciplina} - {categoria}) "
            f"se encuentra vencida. Para no quedar desafectado de los partidos, debés abonar hasta el día 10 como último término."
        )
        cuerpo = f"""
            <p>Hola <strong>{socio_esc}</strong>,</p>
            <p>Te informamos que tu cuota de <strong>{mes_nombre} {anio}</strong>
            correspondiente a <strong>{disc_esc} — Categoría {cat_esc}</strong> ({monto_txt}) se encuentra vencida.</p>
            <div style="background:#fef3c7;border-left:4px solid #d97706;padding:12px 14px;border-radius:6px;margin:14px 0;">
                <p style="margin:0 0 6px 0;"><strong>Atención — Último término de pago: Día 10 de {mes_nombre}</strong></p>
                <p style="margin:0;">Para no quedar <strong>desafectado de los partidos</strong> de <strong>{disc_esc} ({cat_esc})</strong>,
                deberás regularizar tu pago hasta el <strong>día 10</strong> como último plazo.</p>
            </div>
            <p>Pasada esa fecha el sistema te registrará automáticamente como moroso y se restringirá el ingreso al club.</p>
        """

    else:  # POST_10_MOROSO_DESAFECTADO
        asunto = f"URGENTE: Estado Moroso y Desafectación del Equipo - {nombre_club}"
        badge_color = "#dc2626"
        badge_texto = "SOCIO MOROSO · ACCESO PROHIBIDO"
        titulo = "Notificación de Morosidad y Desafectación Deportiva"
        texto_plano = (
            f"Hola {socio.nombre_apellido}, habiendo pasado el día 10 sin registrar el pago de {mes_nombre} {anio}, "
            f"tu estado pasó a MOROSO: queda prohibido el ingreso al club y quedás desafectado del equipo de "
            f"{disciplina} ({categoria}) hasta regularizar tu situación."
        )
        cuerpo = f"""
            <p>Estimado/a <strong>{socio_esc}</strong>,</p>
            <p>Habiendo vencido el plazo máximo del <strong>día 10 de {mes_nombre}</strong> sin registrar el pago de tu cuota
            ({monto_txt}), tu cuenta ha pasado a estado <strong>MOROSO</strong>.</p>
            <div style="background:#fee2e2;border-left:4px solid #dc2626;padding:12px 14px;border-radius:6px;margin:14px 0;color:#7f1d1d;">
                <p style="margin:0 0 6px 0;"><strong>Medidas vigentes hasta regularizar tu deuda:</strong></p>
                <ul style="margin:0;padding-left:18px;">
                    <li><strong>Prohibición de ingreso al club</strong> en recepción y control de accesos.</li>
                    <li><strong>Desafectación del equipo</strong> de <strong>{disc_esc} — Categoría {cat_esc}</strong> para los partidos oficiales y amistosos.</li>
                </ul>
            </div>
            <p>En cuanto regularices el pago en la administración del club, tu estado volverá a <strong>HABILITADO</strong>
            y quedarás reincorporado automáticamente a tu categoría.</p>
        """

    html = f"""
    <html>
      <body style="font-family: Arial, sans-serif; color: #1e293b; margin: 0; padding: 16px;">
        <div style="max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background: {color_primario}; color: #ffffff; padding: 18px 22px;">
            <h2 style="margin: 0; font-size: 18px;">{club_esc}</h2>
            <span style="display: inline-block; margin-top: 8px; background: {badge_color}; color: #ffffff; font-size: 11px; font-weight: bold; padding: 4px 10px; border-radius: 999px;">
              {badge_texto}
            </span>
          </div>
          <div style="padding: 22px; font-size: 14px; line-height: 1.55;">
            <h3 style="margin-top: 0; color: #0f172a;">{titulo}</h3>
            {cuerpo}
          </div>
          <div style="background: #f8fafc; padding: 12px 22px; font-size: 12px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0;">
            Mensaje automático de {club_esc} — por favor no respondas a este correo.
          </div>
        </div>
      </body>
    </html>
    """
    return asunto, texto_plano, html


def procesar_notificaciones_y_morosidad_diaria(
    club_id: int | None = None,
    dia_forzado: int | None = None,
) -> dict:
    """
    Ciclo diario institucional (1 al 10):
    - Día 1: Recordatorio de apertura de pago (1 al 10).
    - Día 5: Aviso de cuota vencida y advertencia de desafectación si no paga el día 10 como último término.
    - Día >= 11: Marca como MOROSO (DENEGADO + desafectado=True), prohíbe ingreso al club y envía notificación.
    """
    hoy = _fecha_hoy_local()
    dia_eval = dia_forzado if dia_forzado is not None else hoy.day
    anio = hoy.year
    mes = hoy.month
    periodo_ym = f"{anio:04d}-{mes:02d}"
    mes_nombre = MESES_ES[mes]

    if dia_eval == 1:
        etapa = 'DIA_1_RECORDATORIO'
    elif dia_eval == 5:
        etapa = 'DIA_5_ULTIMO_AVISO'
    elif dia_eval >= 11:
        etapa = 'POST_10_MOROSO_DESAFECTADO'
    else:
        etapa = None

    query_clubes = Club.query.filter_by(activo=True)
    if club_id is not None:
        query_clubes = query_clubes.filter_by(id=club_id)
    clubes = query_clubes.all()

    resumen = {
        "fecha": hoy.isoformat(),
        "periodo": periodo_ym,
        "etapa": etapa or "SIN_ENVIO_PROGRAMADO_HOY",
        "enviados": 0,
        "omitidos_ya_notificados": 0,
        "pasados_a_moroso": 0,
        "errores": 0,
    }

    if not etapa:
        return resumen

    for club in clubes:
    dia_inicio = int(getattr(club, 'dia_inicio_cobro', 1) or 1)
    dia_aviso = int(getattr(club, 'dia_aviso_vencimiento', 5) or 5)
    dia_limite = int(getattr(club, 'dia_limite_pago', 10) or 10)

    if dia_eval == dia_inicio:
        etapa = 'DIA_1_RECORDATORIO'
    elif dia_eval == dia_aviso:
        etapa = 'DIA_5_ULTIMO_AVISO'
    elif dia_eval > dia_limite:
        etapa = 'POST_10_MOROSO_DESAFECTADO'
    else:
        continue  # Hoy no corresponde envío para este club en particular
        socios = (
            Socio.query
            .options(joinedload(Socio.disciplina_rel))
            .filter_by(club_id=club.id, activo=True)
            .all()
        )

        for socio in socios:
            # Si ya pagó el mes corriente ("YYYY-MM"), no se notifica ni se sanciona
            if socio_tiene_cuota_mes_paga(socio.id, club.id, periodo_ym):
                continue

            # Si tiene arancel $0 (categoría exenta), no corresponde deuda
            disc_rel = getattr(socio, 'disciplina_rel', None)
            if disc_rel is not None and getattr(disc_rel, 'precio_mensual', None) is not None:
                if float(disc_rel.precio_mensual) <= 0:
                    continue

            # Pasado el día 10: pasa a MOROSO (DENEGADO) y queda desafectado del equipo
            if etapa == 'POST_10_MOROSO_DESAFECTADO':
                if aplicar_estado_y_desafectacion(socio, EstadoSocio.DENEGADO):
                    resumen["pasados_a_moroso"] += 1

            email_socio = str(socio.email or "").strip()
            if not email_socio or "@" not in email_socio:
                continue

            ya_enviado = NotificacionCuota.query.filter_by(
                club_id=club.id,
                socio_id=socio.id,
                periodo=periodo_ym,
                etapa=etapa,
            ).first()

            if ya_enviado and ya_enviado.enviado_ok:
                resumen["omitidos_ya_notificados"] += 1
                continue

            asunto, texto_plano, html = _construir_email_etapa(
                club, socio, etapa, mes_nombre, anio
            )

        ok = enviar_correo_html(
             destinatario=email_socio,
             asunto=asunto,
             cuerpo_html=html,
             texto_plano=texto_plano,
             smtp_config=club.obtener_smtp_config(),
             remitente_nombre=club.nombre,
        )

            if ok:
                if ya_enviado:
                    ya_enviado.enviado_ok = True
                    ya_enviado.detalle_error = None
                else:
                    db.session.add(NotificacionCuota(
                        club_id=club.id,
                        socio_id=socio.id,
                        periodo=periodo_ym,
                        etapa=etapa,
                        email_destino=email_socio,
                        enviado_ok=True,
                    ))
                resumen["enviados"] += 1
            else:
                if not ya_enviado:
                    db.session.add(NotificacionCuota(
                        club_id=club.id,
                        socio_id=socio.id,
                        periodo=periodo_ym,
                        etapa=etapa,
                        email_destino=email_socio,
                        enviado_ok=False,
                        detalle_error="Fallo en enviar_correo_html",
                    ))
                resumen["errores"] += 1

    db.session.commit()
    return resumen