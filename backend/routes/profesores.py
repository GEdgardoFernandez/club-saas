# routes/profesores.py
from flask import Blueprint, request, jsonify
from config.database import db
from models.profesor import Profesor
from models.registro_horas import RegistroHoras
from models.asistencia_profesor import AsistenciaProfesor
from datetime import datetime

# Definimos el blueprint SIN url_prefix aquí
profesores_bp = Blueprint('profesores_routes', __name__)

@profesores_bp.route('/', methods=['POST'])
def crear_profesor():
    datos = request.json
    print("4. Backend - Datos crudos recibidos:", datos)
    if not datos:
        return jsonify({"error": "No se enviaron datos"}), 400

    nombre = datos.get('nombre_apellido')
    num_personal = datos.get('numero_personal')
    dni = datos.get('dni')
    disciplina_id = datos.get('disciplina_id')

    if not all([nombre, num_personal, dni, disciplina_id]):
        return jsonify({"error": "Faltan campos obligatorios"}), 400

    try:
        print(f"5. Backend - Intentando crear modelo con ID disciplina: {datos.get('disciplina_id')}")
        nuevo_profesor = Profesor(
            nombre_apellido=nombre,
            numero_personal=num_personal,
            dni=dni,
            disciplina_id=int(disciplina_id)
        )
        db.session.add(nuevo_profesor)
        db.session.commit()
        print("6. Backend - ¡Commit exitoso!")
        return jsonify({"mensaje": "Profesor creado con éxito", "id": nuevo_profesor.id}), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": f"Error al guardar: {str(e)}"}), 500

@profesores_bp.route('/marcar', methods=['POST'])
def marcar_asistencia():
    datos = request.json
    numero_personal = datos.get('numero_personal')
    accion = datos.get('accion') # 'ingreso' o 'salida' (según envíes desde la app)

    profesor = Profesor.query.filter_by(numero_personal=numero_personal).first()
    if not profesor:
        return jsonify({"error": "Número de personal no encontrado"}), 404

    try:
        # Creamos el registro adaptado a la estructura de la tabla 'asistencia_profesores'
        nueva_asistencia = AsistenciaProfesor(
            profesor_id=profesor.id,
            fecha=datetime.utcnow(),
            tipo=accion.upper() # Guardará 'ingreso' o 'salida' en el campo tipo de varchar
        )
        
        db.session.add(nueva_asistencia)
        db.session.commit()
        
        mensaje = f"Bienvenido {profesor.nombre_apellido}" if accion == 'ingreso' else f"Hasta luego {profesor.nombre_apellido}"
        return jsonify({"mensaje": mensaje, "tipo": "success"}), 201

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500