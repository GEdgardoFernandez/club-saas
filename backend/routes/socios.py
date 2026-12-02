import uuid
import base64
import re
import unicodedata
from flask import Blueprint, request, jsonify
from config.database import db
from models.socio import Socio, EstadoSocio, expirar_socios_vencidos
from models.disciplina import Disciplina
from models.cuota import Cuota, TipoCuota, EstadoCuota
from models.ingreso import Ingreso
from datetime import datetime, timedelta
from config.supabase import supabase_client

socios_bp = Blueprint('socios', __name__, url_prefix='/socios')


def normalizar_disciplina_texto(valor):
    """Red de seguridad: si por algún motivo la disciplina llega como texto libre
    (sin pasar por el catálogo), la normalizamos igual para evitar duplicados
    como 'voley' / 'Voley' / 'Vóley'."""
    if not valor:
        return None
    sin_acentos = unicodedata.normalize('NFKD', valor.strip().lower()).encode('ascii', 'ignore').decode('utf-8')
    if sin_acentos == 'voley':
        return 'Vóley'
    if sin_acentos == 'gimnasio':
        return 'Gimnasio'
    if sin_acentos == 'newcom':
        return 'Newcom'
    if sin_acentos in ('ninguno', ''):
        return None
    return valor

# 👁️ Ruta para listar todos los socios
@socios_bp.route('/', methods=['GET'])
def obtener_todos_los_socios():
    try:
        # 🌟 NUEVO: antes de listar, marcamos como DENEGADO a cualquier socio
        # cuya cuota ya venció y seguía figurando HABILITADO
        expirar_socios_vencidos()

        lista_socios = Socio.query.all()
        return jsonify([socio.to_dict() for socio in lista_socios]), 200
    except Exception as e:
        import traceback
        print("\n❌ ─── ERROR REAL EN GET /SOCIOS/ ───")
        traceback.print_exc()
        print("────────────────────────────────────────\n")
        return jsonify({"error": f"Error al obtener el listado de socios: {str(e)}"}), 500

def generar_numero_socio(club):
    """Calcula el próximo número de socio disponible según el club (COD o UNA)."""
    prefijo = 'COD' if club and club.lower() == 'codeba' else 'UNA'
    
    socios_del_club = Socio.query.filter(Socio.numero_socio.like(f'{prefijo}%')).all()
    
    numeros_existentes = []
    for s in socios_del_club:
        match = re.search(r'\d+', s.numero_socio)
        if match:
            numeros_existentes.append(int(match.group()))
    
    siguiente_numero = max(numeros_existentes) + 1 if numeros_existentes else 1
    return f"{prefijo}{siguiente_numero}"

# 🌟 Ruta para registrar un nuevo socio (Con soporte para Fotos de Webcam + Supabase)
@socios_bp.route('/', methods=['POST'])
def registrar_socio():
    datos = request.json
    if not datos:
        return jsonify({"error": "No se recibieron datos"}), 400
    
    id_disciplina = datos.get('disciplina_id')
    disciplina_db = None
    if id_disciplina:
        disciplina_db = Disciplina.query.get(id_disciplina)

    # 🛡️ Validación segura de la fecha de nacimiento (si se provee)
    fecha_nacimiento_valida = None
    fecha_nacimiento_str = datos.get('fecha_nacimiento')
    if fecha_nacimiento_str:
        try:
            fecha_nacimiento_valida = datetime.strptime(fecha_nacimiento_str, '%Y-%m-%d').date()
        except ValueError:
            return jsonify({"error": "El formato de fecha de nacimiento debe ser YYYY-MM-DD"}), 400

    # 📷 PROCESAMIENTO DE IMAGEN (WEBCAM BASE64 -> SUPABASE STORAGE)
    foto_base64 = datos.get('foto') or datos.get('foto_url')
    url_final_foto = "https://tu-dominio.com/default-avatar.png"  # Fallback por defecto

    if foto_base64 and foto_base64.startswith('data:image'):
        try:
            encabezado, datos_imagen = foto_base64.split(',', 1)
            archivo_binario = base64.b64decode(datos_imagen)
            
            dni_socio = datos.get('dni', 'sin_dni')
            nombre_archivo = f"socios/{dni_socio}_{uuid.uuid4().hex}.jpg"
            
            bucket_name = "fotos-carnet"
            supabase_client.storage.from_(bucket_name).upload(
                path=nombre_archivo,
                file=archivo_binario,
                file_options={"content-type": "image/jpeg"}
            )
            
            url_final_foto = supabase_client.storage.from_(bucket_name).get_public_url(nombre_archivo)
            
        except Exception as img_err:
            print(f"\n⚠️ Error procesando la imagen de la webcam: {str(img_err)}")

    elif foto_base64:
        url_final_foto = foto_base64

    try:
        nuevo_socio = Socio(
            numero_socio=generar_numero_socio(datos.get('club', 'codeba')),
            nombre_apellido=datos.get('nombre'),
            dni=datos.get('dni'),
            fecha_nacimiento=fecha_nacimiento_valida,
            fecha_vencimiento=(datetime.now() + timedelta(days=10)).date(),
            foto_url=url_final_foto,
            email=datos.get('email'),
            telefono=datos.get('telefono'),
            club=datos.get('club', 'codeba'),
            rama=datos.get('rama'),
            categoria=datos.get('categoria'),
            tipo_socio=datos.get('tipo_socio', 'REGULAR'),
            apto_medico=datos.get('apto_medico', False),
            apto_comportamiento=datos.get('apto_comportamiento', False),
            disciplina_id=disciplina_db.id if disciplina_db else None,
            disciplina=disciplina_db.nombre if disciplina_db else normalizar_disciplina_texto(datos.get('disciplina')),
            estado_dinamico=EstadoSocio.HABILITADO,
            estado=datos.get('estado', 'HABILITADO')
        )
        
        db.session.add(nuevo_socio)
        db.session.flush() 

        if disciplina_db:
            hoy = datetime.now()
            cuota_inicial = Cuota(
                socio_id=nuevo_socio.id,
                tipo_cuota=TipoCuota.MENSUAL_SOCIO,
                monto=disciplina_db.monto, 
                estado=EstadoCuota.ADEUDADO,
                fecha_vencimiento=(hoy + timedelta(days=10)).date(), 
                mes=hoy.strftime("%B %Y") 
            )
            db.session.add(cuota_inicial)
            
        db.session.commit() 

        return jsonify({"mensaje": "Socio inscrito con éxito", "socio": nuevo_socio.to_dict()}), 201

    except Exception as e:
        db.session.rollback()
        import traceback
        print("\n❌ ─── ERROR REAL EN POST /SOCIOS/ ───")
        traceback.print_exc()
        print("────────────────────────────────────────\n")

        # 🛡️ Detectamos específicamente el caso de DNI duplicado para dar un mensaje claro
        if 'socios_dni_key' in str(e) or 'duplicate key' in str(e).lower():
            return jsonify({"error": f"Ya existe un socio registrado con el DNI {datos.get('dni')}. Verificá antes de cargarlo de nuevo."}), 409

        return jsonify({"error": f"Error al procesar la inscripción: {str(e)}"}), 500


@socios_bp.route('/verificar/<dni>', methods=['GET'])
def verificar_socio(dni):
    try:
        # 🌟 NUEVO: mismo chequeo automático antes de decidir si el socio puede entrar
        expirar_socios_vencidos()

        socio = Socio.query.filter_by(dni=dni).first()
        if not socio:
            return jsonify({"habilitado": False, "mensaje": "Socio no registrado en el sistema."}), 404
        
        # 🛡️ Blindaje seguro para el estado del socio
        estado_str = ""
        if getattr(socio, 'estado', None):
            estado_str = str(socio.estado)
        elif getattr(socio, 'estado_dinamico', None):
            if hasattr(socio.estado_dinamico, 'name'):
                estado_str = str(socio.estado_dinamico.name)
            else:
                estado_str = str(socio.estado_dinamico)
                
        estado_normalizado = estado_str.upper().strip()

        cuota_al_dia = estado_normalizado in ['HABILITADO', 'AL DIA', 'AL DÍA', 'SUSPENDIDO']
        tiene_apto_medico = bool(getattr(socio, 'apto_medico', False))
        tiene_apto_comportamiento = bool(getattr(socio, 'apto_comportamiento', False))

        todo_en_regla = cuota_al_dia and tiene_apto_medico and tiene_apto_comportamiento

        resultado_ingreso = 'permitido' if todo_en_regla else 'denegado'
        motivos = []
        
        if not todo_en_regla:
            if not cuota_al_dia:
                motivos.append("Posee deuda en su cuota")
            if not tiene_apto_medico:
                motivos.append("Falta presentar Apto Médico")
            if not tiene_apto_comportamiento:
                motivos.append("Falta firmar Apto de Comportamiento")
            
            nombre_mostrar = getattr(socio, 'nombre_apellido', None) or getattr(socio, 'nombre', None) or "Socio"
            mensaje_error = f"Ingreso Denegado a {nombre_mostrar}. Motivo: {', '.join(motivos)}."
        else:
            mensaje_error = None

        try:
            nombre_disc = "Sin Disciplina"
            if getattr(socio, 'disciplina', None):
                if hasattr(socio.disciplina, 'name'):
                    nombre_disc = str(socio.disciplina.name)
                elif hasattr(socio.disciplina, 'nombre'):
                    nombre_disc = str(socio.disciplina.nombre)
                else:
                    nombre_disc = str(socio.disciplina)

            nuevo_ingreso = Ingreso(
                socio_id=socio.id,
                disciplina=nombre_disc,
                metodo_acceso='dni',
                resultado=resultado_ingreso,
                motivo=mensaje_error,
                fecha_hora=datetime.now()
            )
            db.session.add(nuevo_ingreso)
            db.session.commit()
        except Exception as db_err:
            db.session.rollback()
            print(f"⚠️ Alerta: No se pudo asentar el log de ingreso en la DB: {str(db_err)}")

        # Verificamos si el modelo Socio tiene el método to_dict(), de lo contrario devolvemos un diccionario básico
        datos_socio_dict = socio.to_dict() if hasattr(socio, 'to_dict') else {"id": socio.id, "dni": dni}

        if not todo_en_regla:
            return jsonify({
                "habilitado": False, 
                "mensaje": mensaje_error,
                "socio": datos_socio_dict
            }), 200

        nombre_bienvenida = getattr(socio, 'nombre_apellido', None) or getattr(socio, 'nombre', None) or "Socio"
        return jsonify({
            "habilitado": True, 
            "mensaje": f"¡Acceso Permitido! Bienvenido, {nombre_bienvenida}.",
            "socio": datos_socio_dict
        }), 200

    except Exception as e:
        import traceback
        print("\n❌ ─── ERROR EN VERIFICAR SOCIO ───")
        traceback.print_exc()
        return jsonify({"error": f"Error interno al verificar: {str(e)}"}), 500


# 🌟 Ruta para modificar datos completos, estado y aptos de un Socio Individual
@socios_bp.route('/<int:socio_id>', methods=['PUT', 'OPTIONS'])
@socios_bp.route('/<int:socio_id>/', methods=['PUT', 'OPTIONS'])
def modificar_socio(socio_id):
    if request.method == 'OPTIONS':
        return '', 200

    try:
        socio = Socio.query.get(socio_id)
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404

        datos = request.json
        if not datos:
            return jsonify({"error": "No se proporcionaron datos para actualizar"}), 400

        # Actualización de campos personales e identificatorios
        if 'nombre' in datos: socio.nombre = datos['nombre']
        if 'apellido' in datos: socio.apellido = datos['apellido']
        if 'dni' in datos: socio.dni = datos['dni']
        if 'email' in datos: socio.email = datos['email']
        if 'telefono' in datos: socio.telefono = datos['telefono']
        if 'categoria' in datos: socio.categoria = datos['categoria']
        if 'medio_pago' in datos: socio.medio_pago = datos['medio_pago']

        # 🌟 club, disciplina y rama
        if 'club' in datos:
            socio.club = datos['club']

        if 'disciplina_id' in datos and datos['disciplina_id']:
            disciplina_db = Disciplina.query.get(datos['disciplina_id'])
            if disciplina_db:
                socio.disciplina_id = disciplina_db.id
                socio.disciplina = disciplina_db.nombre
                # La rama viene del catálogo si esa disciplina la define (ej: Vóley)
                if disciplina_db.rama:
                    socio.rama = disciplina_db.rama

        if 'rama' in datos and datos['rama']:
            socio.rama = datos['rama']
        
        # Procesamiento de foto si viene modificada desde el modal o carga masiva
        if 'foto' in datos or 'foto_url' in datos:
            nueva_foto = datos.get('foto') or datos.get('foto_url')
            if nueva_foto and nueva_foto.startswith('data:image'):
                try:
                    _, datos_imagen = nueva_foto.split(',', 1)
                    archivo_binario = base64.b64decode(datos_imagen)
                    nombre_archivo = f"socios/{socio.dni}_{uuid.uuid4().hex}.jpg"
                    bucket_name = "fotos-carnet"
                    supabase_client.storage.from_(bucket_name).upload(
                        path=nombre_archivo,
                        file=archivo_binario,
                        file_options={"content-type": "image/jpeg"}
                    )
                    url_foto = supabase_client.storage.from_(bucket_name).get_public_url(nombre_archivo)
                    socio.foto = url_foto
                    socio.foto_url = url_foto
                except Exception as img_err:
                    print(f"⚠️ Error actualizando foto en Supabase: {str(img_err)}")
            elif nueva_foto:
                socio.foto = nueva_foto
                socio.foto_url = nueva_foto

        # Reconstruir nombre_apellido si cambian nombre o apellido
        if 'nombre' in datos or 'apellido' in datos:
            socio.nombre_apellido = f"{socio.nombre or ''} {socio.apellido or ''}".strip()

        if 'apto_medico' in datos:
            socio.apto_medico = datos.get('apto_medico')
            
        if 'apto_comportamiento' in datos:
            socio.apto_comportamiento = datos.get('apto_comportamiento')

        if 'estado' in datos:
            nuevo_estado_str = datos.get('estado')
            socio.estado = nuevo_estado_str
            try:
                if hasattr(EstadoSocio, nuevo_estado_str):
                    socio.estado_dinamico = EstadoSocio[nuevo_estado_str]
                else:
                    socio.estado_dinamico = nuevo_estado_str
            except Exception:
                socio.estado_dinamico = nuevo_estado_str

        db.session.commit()
        return jsonify({
            "mensaje": "Socio actualizado correctamente", 
            "socio": socio.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        import traceback
        print("\n❌ ─── ERROR REAL EN PUT /SOCIOS/<ID> ───")
        traceback.print_exc()
        print("────────────────────────────────────────\n")
        return jsonify({"error": f"Error al actualizar el socio: {str(e)}"}), 500


# 🗑️ NUEVA Ruta para eliminar un socio definitivamente (con confirmación desde el frontend)
@socios_bp.route('/<int:socio_id>', methods=['DELETE', 'OPTIONS'])
@socios_bp.route('/<int:socio_id>/', methods=['DELETE', 'OPTIONS'])
def eliminar_socio(socio_id):
    if request.method == 'OPTIONS':
        return '', 200

    try:
        socio = Socio.query.get(socio_id)
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404

        # Borramos también sus cuotas e ingresos asociados para no dejar registros huérfanos
        Cuota.query.filter_by(socio_id=socio_id).delete()
        Ingreso.query.filter_by(socio_id=socio_id).delete()

        db.session.delete(socio)
        db.session.commit()

        return jsonify({"mensaje": "Socio eliminado correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        import traceback
        print("\n❌ ─── ERROR REAL EN DELETE /SOCIOS/<ID> ───")
        traceback.print_exc()
        print("────────────────────────────────────────\n")
        return jsonify({"error": f"Error al eliminar el socio: {str(e)}"}), 500


@socios_bp.route('/buscar/<dni>', methods=['GET'])
def verificar_por_dni(dni):
    try:
        socio = Socio.query.filter_by(dni=dni).first()
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404
        return jsonify(socio.to_dict()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500