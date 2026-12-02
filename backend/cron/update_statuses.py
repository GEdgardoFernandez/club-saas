# ──────────────────────────────────────────────
# Script Cron - Ejecución Diaria Automatizada
# Sincroniza estados dinámicos y dispara mails
# ──────────────────────────────────────────────

import sys
import os
from datetime import date

# Agregamos el directorio raíz del backend al PATH de Python 
# para poder hacer las importaciones locales sin errores de módulo
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

# Importamos la app de Flask para heredar la conexión y el contexto de la BD
from app import app  
from config.database import db
from models.socio import Socio
from services.socio_service import calcular_estado_dinamico
from utils.email_sender import enviar_aviso_vencimiento, enviar_alerta_suspension_mora

def ejecutar_cron_diario():
    print(f"[{date.today()}] 🚀 Iniciando proceso de auditoría de socios...")
    
    # Abrimos el bloque de contexto de Flask para poder usar db.session
    with app.app_context():
        try:
            # Traemos únicamente a los socios que tienen una fecha de vencimiento asignada
            socios = db.session.query(Socio).filter(Socio.fecha_vencimiento != None).all()
            
            contador_estados_cambiados = 0
            avisos_vencimiento_enviados = 0
            alertas_mora_enviadas = 0
            
            for socio in socios:
                # 1. Evaluación y actualización del estado dinámico en la BD
                estado_calculado = calcular_estado_dinamico(socio.fecha_vencimiento)
                estado_anterior = socio.estado
                
                if estado_calculado != estado_anterior:
                    socio.estado = estado_calculado
                    contador_estados_cambiados += 1
                
                # 2. Control de alertas automáticas (Evitamos SPAM calculando el día EXACTO)
                hoy = date.today()
                dias_atraso = (hoy - socio.fecha_vencimiento).days
                
                # Regla de Negocio A: Aviso preventivo 7 días corridos antes del vencimiento
                # (Si falta una semana exacta para que venza, dias_atraso será -7)
                if dias_atraso == -7:
                    print(f"-> Enviando aviso preventivo a: {socio.nombre}")
                    enviar_aviso_vencimiento(
                        mail_socio=socio.mail,
                        nombre_socio=socio.nombre,
                        fecha_vencimiento=str(socio.fecha_vencimiento)
                    )
                    avisos_vencimiento_enviados += 1
                
                # Regla de Negocio B: Alerta de suspensión por Mora Severa (Exactamente al día 7 de atraso)
                # Al cumplirse el día 7, su estado pasa a DENEGADO y se le avisa la restricción de molinetes
                elif dias_atraso == 7:
                    print(f"-> Enviando alerta de suspensión por mora a: {socio.nombre}")
                    enviar_alerta_suspension_mora(
                        mail_socio=socio.mail,
                        nombre_socio=socio.nombre,
                        dias_atraso=dias_atraso
                    )
                    alertas_mora_enviadas += 1
            
            # Impactamos todos los cambios de estados consolidados en Supabase
            db.session.commit()
            
            print(f"[{date.today()}] ✅ Proceso finalizado con éxito.")
            print(f"   - Estados actualizados en BD: {contador_estados_cambiados}")
            print(f"   - Correos de aviso de vencimiento: {avisos_vencimiento_enviados}")
            print(f"   - Correos de suspensión por mora: {alertas_mora_enviadas}\n")
            
        except Exception as e:
            db.session.rollback()
            print(f"[{date.today()}] ❌ ERROR CRÍTICO EN EL CRON: {str(e)}", file=sys.stderr)

if __name__ == "__main__":
    ejecutar_cron_diario()