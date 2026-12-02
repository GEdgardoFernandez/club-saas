from flask import Flask, jsonify, request
from flask_cors import CORS
from config.database import db, init_db
from scheduler import init_scheduler
# Importación de modelos
from models.socio import Socio
from models.cuota import Cuota
from models.disciplina import Disciplina
from models.usuario import Usuario
from models.ingreso import Ingreso
from models.profesor import Profesor
from models.asistencia_profesor import AsistenciaProfesor
from models.registro_horas import RegistroHoras, LiquidacionMensual

def create_app():
    app = Flask(__name__)
    
    # ⚙️ Configuración básica
    app.url_map.strict_slashes = False 
    
    # ── CORS ──
    CORS(app, resources={r"/*": {"origins": "*"}}, 
         methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"], 
         headers=["Content-Type", "Authorization"])
    
    # ── Conexión base de datos ──
    init_db(app)
    init_scheduler(app)
    # ── Creación de tablas ──
    with app.app_context():
        db.create_all()
        print("✅ Tablas creadas correctamente")

    # ── Importación de controladores y rutas ──
    from controllers.pago_controller import pago_bp
    from routes.socios import socios_bp
    from routes.finanzas import finanzas_bp
    from routes.usuarios import usuarios_bp
    from routes.disciplinas import disciplinas_bp
    from routes.profesores import profesores_bp
    from routes.ingresos import ingresos_bp
    from routes.pagos import pagos_bp

    # ── Registro de Blueprints ──
    app.register_blueprint(pago_bp)
    app.register_blueprint(socios_bp)  
    app.register_blueprint(finanzas_bp)
    app.register_blueprint(usuarios_bp)
    app.register_blueprint(disciplinas_bp)
    app.register_blueprint(pagos_bp)
    # El prefijo '/profesores' se suma a '/admin/profesores'
    # Ruta final: /profesores/admin/profesores
    app.register_blueprint(profesores_bp, url_prefix='/profesores')
    
    app.register_blueprint(ingresos_bp, url_prefix='/ingresos')

    # ── Rutas de prueba y login ──
    @app.route('/test')
    def test():
        return jsonify({"mensaje": "Servidor funcionando correctamente"})

    @app.route('/login', methods=['POST'])
    def login():
        from models.usuario import Usuario
        datos = request.json
        usuario = Usuario.query.filter_by(email=datos.get('email')).first()
        if not usuario:
            return jsonify({"error": "Usuario no encontrado"}), 404
        if usuario.password != datos.get('password'):
            return jsonify({"error": "Contraseña incorrecta"}), 401
        from middlewares.auth_middleware import generar_token
        token = generar_token(usuario.id, usuario.nombre, usuario.rol)
        return jsonify({"token": token, "usuario": usuario.to_dict()}), 200
    
    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=5000, debug=True)