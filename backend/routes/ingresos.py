from flask import Blueprint, request, jsonify
from config.database import db
from models.socio import Socio
from models.disciplina import Disciplina
from models.ingreso import Ingreso 
from datetime import datetime, timedelta, date
from sqlalchemy import func

ingresos_bp = Blueprint('ingresos_dashboard', __name__)

# 🚪 1. Obtener los ingresos del día de hoy para el Dashboard
@ingresos_bp.route('/hoy', methods=['GET'])
def obtener_ingresos_hoy():
    try:
        hoy = date.today()
        lista_ingresos = []
        
        print("🔍 Intento de lectura de la tabla Ingreso...")
        try:
            ingresos_db = Ingreso.query.all()
        except Exception as query_err:
            print(f"❌ Error al consultar la tabla Ingreso: {str(query_err)}")
            # Si la tabla está vacía o falla, devolvemos lista vacía para no romper el front
            return jsonify({"ingresos": []}), 200

        print(f"📊 Total de registros encontrados: {len(ingresos_db)}")

        for ingreso in ingresos_db:
            # Detectamos dinámicamente el campo de fecha
            fecha_obj = None
            for campo in ['fecha_ingreso', 'fecha_hora', 'created_at']:
                if hasattr(ingreso, campo):
                    fecha_obj = getattr(ingreso, campo)
                    break
            
            # Si no hay fecha o no coincide con el día de hoy, pasamos al siguiente
            if not fecha_obj:
                continue
                
            # Convertimos a objeto date seguro si viene como datetime
            if hasattr(fecha_obj, 'date'):
                if fecha_obj.date() != hoy:
                    continue
            else:
                # Si viene como string de Supabase
                try:
                    if str(fecha_obj)[:10] != str(hoy):
                        continue
                except:
                    continue

            # Búsqueda segura del socio
            nombre_socio = "Socio Desconocido"
            club_socio = "General"
            
            if getattr(ingreso, 'socio_id', None):
                try:
                    socio = Socio.query.get(ingreso.socio_id)
                    if socio:
                        nombre_socio = socio.nombre_apellido
                        club_socio = socio.club
                except Exception as socio_err:
                    print(f"⚠️ No se pudo obtener el socio ID {ingreso.socio_id}: {str(socio_err)}")

            # Búsqueda segura de la disciplina si no tiene club asignado
            if not club_socio and getattr(ingreso, 'disciplina_id', None):
                try:
                    disc = Disciplina.query.get(ingreso.disciplina_id)
                    if disc:
                        club_socio = disc.nombre
                except:
                    pass

            # Mapeo limpio hacia el frontend
            lista_ingresos.append({
                "id": ingreso.id,
                "socio_id": ingreso.socio_id,
                "nombre": nombre_socio,
                "club": club_socio or "General",
                "resultado": getattr(ingreso, 'resultado', 'permitido') or 'permitido',
                "motivo": getattr(ingreso, 'motivo', None),
                "fecha_hora": fecha_obj.isoformat() if hasattr(fecha_obj, 'isoformat') else str(fecha_obj)
            })
            
        # Ordenamos los ingresos del día de más reciente a más antiguo
        try:
            lista_ingresos.sort(key=lambda x: x['fecha_hora'], reverse=True)
        except:
            pass

        return jsonify({"ingresos": lista_ingresos}), 200
        
    except Exception as e:
        import traceback
        print("\n❌ ─── ERROR CRÍTICO FINAL EN GET /INGRESOS/HOY ───")
        traceback.print_exc()
        print("──────────────────────────────────────────────\n")
        return jsonify({"error": f"Error interno crítico: {str(e)}"}), 500


# 📝 2. Registrar un nuevo ingreso manual o por formulario
@ingresos_bp.route('/registrar', methods=['POST'])
def registrar_ingreso():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No se recibieron datos"}), 400

    socio_id = data.get("socio_id")
    disciplina_id = data.get("disciplina_id") 
    
    socio = Socio.query.get(socio_id)
    disciplina = Disciplina.query.get(disciplina_id)
    
    if not socio or not disciplina:
        return jsonify({"error": "Socio o Disciplina no encontrados"}), 404

    # Verificar si la disciplina tiene un límite semanal de accesos
    if disciplina.limite_semanal is not None:
        hoy = datetime.now()
        inicio_semana = hoy - timedelta(days=hoy.weekday())
        inicio_semana = inicio_semana.replace(hour=0, minute=0, second=0, microsecond=0)
        
        ingresos_esta_semana = db.session.query(func.count(Ingreso.id))\
            .filter(Ingreso.socio_id == socio_id)\
            .filter(Ingreso.disciplina_id == disciplina_id)\
            .filter(Ingreso.fecha_ingreso >= inicio_semana).scalar() or 0
            
        if ingresos_esta_semana >= disciplina.limite_semanal:
            return jsonify({
                "status": "DENEGADO",
                "motivo": f"Límite de plan excedido. Ya ingresó {ingresos_esta_semana} veces de las {disciplina.limite_semanal} permitidas esta semana."
            }), 403

    # Se registra el ingreso exitoso si pasa las validaciones
    nuevo_ingreso = Ingreso(
        socio_id=socio_id,
        disciplina_id=disciplina_id,
        fecha_ingreso=datetime.now()
    )
    db.session.add(nuevo_ingreso)
    db.session.commit()
    
    return jsonify({
        "status": "PERMITIDO",
        "mensaje": f"Ingreso exitoso a {disciplina.nombre}"
    }), 201