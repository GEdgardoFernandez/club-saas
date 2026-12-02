# ──────────────────────────────────────────────
# backend/app.py
# Punto de entrada principal de club-saas (Multi-Tenant)
# ──────────────────────────────────────────────

from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.security import check_password_hash
from config.database import db, init_db
from config.settings import Settings
from middlewares.auth_middleware import generar_token
from services.scheduler import init_scheduler

# Importación de todos los modelos para que SQLAlchemy / Alembic los detecte
from models.club import Club
from models.usuario import Usuario
from models.disciplina import Disciplina
from models.socio import Socio
from models.cuota import Cuota
from models.ingreso import Ingreso
from models.profesor import Profesor
from models.asistencia_profesor import AsistenciaProfesor
from models.registro_horas import RegistroHoras, LiquidacionMensual
from models.pago_entrada import PagoEntrada


def create_app():
    app = Flask(__name__)

    # ── Configuración Base ──
    app.config['SECRET_KEY'] = Settings.SECRET_KEY
    app.url_map.strict_slashes = False

    # ── CORS Restringido a los dominios del Frontend ──
    CORS(
        app,
        resources={r"/*": {"origins": Settings.CORS_ORIGINS}},
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"]
    )

    # ── Inicialización de Base de Datos, Migraciones y Scheduler ──
    init_db(app)
    init_scheduler(app)

    with app.app_context():
        # En desarrollo crea tablas si no existen; en producción usar `flask db upgrade`
        if not Settings.IS_PRODUCTION:
            db.create_all()

    # ── Registro de Blueprints (sin prefijos duplicados) ──
    from routes.socios import socios_bp
    from routes.disciplinas import disciplinas_bp
    from routes.usuarios import usuarios_bp
    from routes.pagos import pagos_bp
    from routes.finanzas import finanzas_bp
    from routes.asistencia_publica import asistencia_pub_bp
    from controllers.pago_controller import pago_bp
    from controllers.profesor_controller import profesores_bp
    from controllers.ingreso_controller import ingreso_bp

    app.register_blueprint(socios_bp)
    app.register_blueprint(disciplinas_bp)
    app.register_blueprint(usuarios_bp)
    app.register_blueprint(pagos_bp)
    app.register_blueprint(finanzas_bp)
    app.register_blueprint(asistencia_pub_bp)
    app.register_blueprint(pago_bp)
    app.register_blueprint(profesores_bp)
    app.register_blueprint(ingreso_bp)

    # ── Healthcheck del servidor ──
    @app.route('/test', methods=['GET'])
    def test():
        return jsonify({
            "status": "ok",
            "environment": Settings.ENVIRONMENT,
            "mensaje": "API club-saas funcionando correctamente"
        }), 200

    # ── Autenticación Multi-Tenant ──
    @app.route('/login', methods=['POST'])
    def login():
        datos = request.get_json(silent=True) or {}
        email = str(datos.get('email', '')).strip().lower()
        password = str(datos.get('password', ''))

        if not email or not password:
            return jsonify({"error": "Ingresá email y contraseña"}), 400

        usuario = Usuario.query.filter_by(email=email).first()
        if not usuario:
            return jsonify({"error": "Credenciales inválidas"}), 401

        if not usuario.activo:
            return jsonify({"error": "Tu usuario está desactivado. Contactá al administrador"}), 403

        password_valida = False
        if usuario.password and usuario.password.startswith(('pbkdf2:', 'scrypt:')):
            password_valida = check_password_hash(usuario.password, password)
        else:
            password_valida = (usuario.password == password)

        if not password_valida:
            return jsonify({"error": "Credenciales inválidas"}), 401

        club_data = None
        if usuario.rol.upper() != 'SUPERADMIN':
            club = db.session.get(Club, usuario.club_id) if usuario.club_id else None
            if not club or not club.activo:
                return jsonify({
                    "error": "La suscripción de esta institución se encuentra suspendida o inactiva"
                }), 403
            club_data = club.to_dict()

        token = generar_token(
            user_id=usuario.id,
            username=usuario.nombre,
            role=usuario.rol,
            club_id=usuario.club_id
        )

        return jsonify({
            "token": token,
            "usuario": usuario.to_dict(),
            "club": club_data
        }), 200

    return app


app = create_app()

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=Settings.DEBUG)