import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app import app
from config.database import db
from models.club import Club
from models.socio import Socio, EstadoSocio
from models.cuota import Cuota, EstadoCuota
from models.notificacion_cuota import NotificacionCuota
from services.recordatorio_service import _construir_email_etapa, MESES_ES
from services.payment_service import evaluar_estado_socio, aplicar_estado_y_desafectacion
from utils.email_sender import enviar_correo_html
from datetime import date

EMAIL_PRUEBA = "tu_email_real@gmail.com"  # <-- Poné acá tu casilla para recibir los 3 mails

with app.app_context():
    club = Club.query.filter_by(activo=True).first()
    assert club is not None, "No hay ningún club activo en la base de datos."

    # 1. Crear o reutilizar un socio ficticio de prueba
    socio = Socio.query.filter_by(club_id=club.id, dni="99999999").first()
    if not socio:
        socio = Socio(
            club_id=club.id,
            numero_socio="TEST-999",
            nombre="Juan",
            apellido="Prueba",
            dni="99999999",
            email=EMAIL_PRUEBA,
            disciplina="Fútbol",
            categoria="Primera",
            estado="HABILITADO",
            estado_dinamico=EstadoSocio.HABILITADO,
            desafectado=False,
            fecha_vencimiento=date(2026, 12, 10),
            activo=True,
        )
        db.session.add(socio)
    else:
        socio.email = EMAIL_PRUEBA
        socio.estado = "HABILITADO"
        socio.estado_dinamico = EstadoSocio.HABILITADO
        socio.desafectado = False
        socio.fecha_vencimiento = date(2026, 12, 10)

    # Limpiar pagos y notificaciones previas del socio de prueba en 2026-12
    Cuota.query.filter_by(club_id=club.id, socio_id=socio.id, mes="2026-12").delete()
    NotificacionCuota.query.filter_by(club_id=club.id, socio_id=socio.id, periodo="2026-12").delete()
    db.session.commit()

    print(f"Club: {club.nombre} | Socio prueba ID={socio.id} | Email={socio.email}")

    # 2. Probar envío de las 3 etapas (Día 1, Día 5 y Post Día 10)
    for etapa in ["DIA_1_RECORDATORIO", "DIA_5_ULTIMO_AVISO", "POST_10_MOROSO_DESAFECTADO"]:
        asunto, texto_plano, html = _construir_email_etapa(
            club=club,
            socio=socio,
            etapa=etapa,
            mes_nombre=MESES_ES[12],
            anio=2026,
        )
        ok = enviar_correo_html(
            destinatario=socio.email,
            asunto=f"[TEST {etapa}] {asunto}",
            cuerpo_html=html,
            texto_plano=texto_plano,
            remitente_nombre=club.nombre,
        )
        print(f" -> Etapa {etapa}: enviado={ok}")

    # 3. Verificar transición de estado al día 11 de diciembre (pasado el día 10)
    nuevo_estado = evaluar_estado_socio(socio, hoy=date(2026, 12, 11))
    aplicar_estado_y_desafectacion(socio, nuevo_estado)
    db.session.commit()
    print(f" -> Estado post día 10: estado={socio.estado} | desafectado={socio.desafectado}")
    assert socio.estado == "DENEGADO" and socio.desafectado is True

    # 4. Simular pago en recepción y verificar reincorporación automática
    socio.fecha_vencimiento = date(2027, 1, 10)
    socio.actualizar_estado(forzar_habilitacion=True)
    db.session.commit()
    print(f" -> Estado tras cobrar cuota: estado={socio.estado} | desafectado={socio.desafectado}")
    assert socio.estado == "HABILITADO" and socio.desafectado is False

    print("✅ Prueba completa finalizada con éxito.")