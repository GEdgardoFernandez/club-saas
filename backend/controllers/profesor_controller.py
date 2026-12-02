from flask import Blueprint, request, jsonify

from models.profesor import Profesor

from config.database import db



# Definimos el blueprint.

# Si en app.py registras este BP sin prefijo, la ruta será /admin/profesores

# Si le pones url_prefix='/profesores', la ruta será /profesores/admin/profesores

profesores_bp = Blueprint('profesores_bp', __name__)



# Crear un nuevo profesor

@profesores_bp.route('/profesores', methods=['POST'])

def crear_profesor():

    datos = request.json

    print("📥 Datos recibidos en el backend:", datos) # Log de depuración

   

    try:

        nuevo_profesor = Profesor(

            nombre_apellido=datos.get('nombre_apellido'),

            numero_personal=datos.get('numero_personal'),

            dni=datos.get('dni'),

            disciplina_id=datos.get('disciplina_id')

        )

        db.session.add(nuevo_profesor)

        db.session.commit()

        return jsonify({"mensaje": "Profesor creado con éxito"}), 201

    except Exception as e:

        db.session.rollback()

        print("❌ Error al guardar:", str(e))

        return jsonify({"error": f"Error al guardar: {str(e)}"}), 400



# Eliminar un profesor

@profesores_bp.route('/admin/profesores/<int:id>', methods=['DELETE'])

def eliminar_profesor(id):

    try:

        profesor = Profesor.query.get(id)

        if not profesor:

            return jsonify({"error": "Profesor no encontrado"}), 404

       

        db.session.delete(profesor)

        db.session.commit()

        return jsonify({"mensaje": "Profesor eliminado correctamente"}), 200

    except Exception as e:

        db.session.rollback()

        return jsonify({"error": str(e)}), 500 

