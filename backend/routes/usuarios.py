from flask import Blueprint, request, jsonify
from config.database import db
from models.usuario import Usuario
from datetime import datetime  # 👈 Importamos datetime para procesar la fecha

usuarios_bp = Blueprint('usuarios_bp', __name__, url_prefix='/usuarios')

# 👥 OBTENER TODOS LOS USUARIOS
@usuarios_bp.route('', methods=['GET'])
def obtener_usuarios():
    try:
        usuarios = Usuario.query.all()
        return jsonify([u.to_dict() for u in usuarios]), 200
    except Exception as e:
        print(f"❌ Error en GET /usuarios: {str(e)}") # Log en consola
        return jsonify({"error": f"Error al obtener usuarios: {str(e)}"}), 500

# ➕ CREAR UN NUEVO USUARIO
@usuarios_bp.route('', methods=['POST'])
def crear_usuario():
    datos = request.json
    try:
        # 1. Validamos si el email ya existe
        if Usuario.query.filter_by(email=datos.get('email')).first():
            return jsonify({"error": "El correo electrónico ya está registrado"}), 400
        
        # 2. Inicializamos el objeto del modelo
        nuevo_usuario = Usuario(
            nombre=datos.get('nombre'),
            email=datos.get('email'),
            password=datos.get('password'),
            rol=datos.get('rol', 'recepcionista'),
            activo=datos.get('activo', True)
        )
        
        # 3. 🛠️ CORRECCIÓN DE FECHA: Convertimos el string 'YYYY-MM-DD' a un objeto date de Python
        fecha_str = datos.get('created_at')
        if fecha_str and hasattr(nuevo_usuario, 'created_at'):
            try:
                # Convierte "2026-06-23" en un objeto real de fecha que SQLAlchemy entiende
                nuevo_usuario.created_at = datetime.strptime(fecha_str, "%Y-%m-%d").date()
            except ValueError:
                print("⚠️ Formato de fecha recibido inválido, se usará la fecha por defecto de la DB.")

        # 4. Guardamos en la base de datos
        db.session.add(nuevo_usuario)
        db.session.commit()
        
        return jsonify({
            "mensaje": "Usuario creado con éxito", 
            "usuario": nuevo_usuario.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        # 🚨 CLAVE: Esto imprimirá el error real en tu terminal de Flask para que sepamos qué falló
        print("====== ❌ ERROR EN POST /USUARIOS ======")
        import traceback
        traceback.print_exc()
        print("========================================")
        return jsonify({"error": f"Error interno en el servidor: {str(e)}"}), 500

# ❌ ELIMINAR UN USUARIO
@usuarios_bp.route('/<int:id>', methods=['DELETE'])
def eliminar_usuario(id):
    try:
        usuario = Usuario.query.get(id)
        if not usuario:
            return jsonify({"error": "Usuario no encontrado"}), 404
            
        db.session.delete(usuario)
        db.session.commit()
        return jsonify({"mensaje": "Usuario eliminado correctamente"}), 200
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en DELETE /usuarios: {str(e)}")
        return jsonify({"error": f"Error al eliminar: {str(e)}"}), 500