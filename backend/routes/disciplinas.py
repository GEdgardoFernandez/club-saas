# ──────────────────────────────────────────────
# routes/disciplinas.py
# ──────────────────────────────────────────────
from flask import Blueprint, jsonify, request
from config.database import db
from models.disciplina import Disciplina
from middlewares.auth_middleware import token_required
from flask_cors import cross_origin

disciplinas_bp = Blueprint('disciplinas', __name__, url_prefix='/disciplinas')

@disciplinas_bp.route('/', methods=['GET'])
@cross_origin()
@token_required  # Protegido con tu token de sesión
def obtener_todas_las_disciplinas():
    try:
        # Traemos todas las disciplinas de la base de datos
        lista_disciplinas = Disciplina.query.all()
        
        # Las convertimos a diccionario usando el método to_dict() que creamos antes
        return jsonify([d.to_dict() for d in lista_disciplinas]), 200
        
    except Exception as e:
        print(f"❌ Error al obtener disciplinas: {str(e)}")
        return jsonify({"error": f"Error en el servidor: {str(e)}"}), 500
    
 
@disciplinas_bp.route('/<int:id>', methods=['PUT'])
@cross_origin()
@token_required
def actualizar_disciplina(id):
    try:
        disciplina = Disciplina.query.get(id)
        if not disciplina:
            return jsonify({"error": "Disciplina no encontrada"}), 404

        datos = request.json

        # Actualizamos el precio (monto) si viene en el body
        if 'monto' in datos:
            disciplina.monto = datos['monto']

        db.session.commit()
        return jsonify(disciplina.to_dict()), 200

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error al actualizar disciplina: {str(e)}")
        return jsonify({"error": f"Error en el servidor: {str(e)}"}), 500    