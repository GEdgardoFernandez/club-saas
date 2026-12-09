# ──────────────────────────────────────────────
# backend/app.py
# Punto de entrada principal de club-saas (Multi-Tenant)
# ──────────────────────────────────────────────

import os
from datetime import date
from flask import Flask, jsonify, request
from flask_cors import CORS
from sqlalchemy import func
from werkzeug.security import check_password_hash, generate_password_hash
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
from models.entrada import Entrada
from models.ingreso import Ingreso
from models.profesor import Profesor
from models.asistencia_profesor import AsistenciaProfesor
from models.registro_horas import RegistroHoras, LiquidacionMensual


def seed_empresa_admin():
    email = str(os.getenv("EMPRESA_ADMIN_EMAIL", "")).strip().lower()
    password = str(os.getenv("EMPRESA_ADMIN_PASSWORD", ""))
    nombre = str(os.getenv("EMPRESA_ADMIN_NOMBRE", "Administración Empresa")).strip()

    if not email or not password:
        return

    existente = Usuario.query.filter(func.lower(Usuario.email) == email).first()
    if not existente:
        admin_empresa = Usuario(
            nombre=nombre or "Administración Empresa",
            email=email,
            password=generate_password_hash(password),
            rol="SUPERADMIN",
            club_id=None,
            activo=True,
        )
        db.session.add(admin_empresa)
        db.session.commit()


def create_app():
    app = Flask(__name__)

    # ── Configuración Base ──
    app.config["SECRET_KEY"] = Settings.SECRET_KEY
    app.url_map.strict_slashes = False

    # ── CORS Restringido a los dominios del Frontend ──
    CORS(
        app,
        resources={r"/*": {"origins": Settings.CORS_ORIGINS}},
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    # ── Inicialización de Base de Datos, Migraciones y Scheduler ──
    init_db(app)
    init_scheduler(app)

    with app.app_context():
        if not Settings.IS_PRODUCTION:
            db.create_all()
            seed_empresa_admin()

    # ── Registro de Blueprints ──
    from routes.superadmin import superadmin_bp
    from routes.socios import socios_bp
    from routes.disciplinas import disciplinas_bp
    from routes.usuarios import usuarios_bp
    from routes.pagos import pagos_bp
    from routes.ventas import ventas_bp
    from routes.finanzas import finanzas_bp
    from routes.asistencia_publica import asistencia_pub_bp
    from controllers.pago_controller import pago_bp
    from controllers.profesor_controller import profesores_bp
    from controllers.ingreso_controller import ingreso_bp

    app.register_blueprint(superadmin_bp)
    app.register_blueprint(socios_bp)
    app.register_blueprint(disciplinas_bp)
    app.register_blueprint(usuarios_bp)
    app.register_blueprint(pagos_bp)
    app.register_blueprint(ventas_bp)
    app.register_blueprint(finanzas_bp)
    app.register_blueprint(asistencia_pub_bp)
    app.register_blueprint(pago_bp)
    app.register_blueprint(profesores_bp)
    app.register_blueprint(ingreso_bp)

    # ── Healthcheck del servidor ──
    @app.route("/test", methods=["GET"])
    def test():
        return jsonify({
            "status": "ok",
            "environment": Settings.ENVIRONMENT,
            "mensaje": "API club-saas funcionando correctamente",
        }), 200

    # ── Autenticación Multi-Tenant ──
    @app.route("/login", methods=["POST"])
    def login():
        datos = request.get_json(silent=True) or {}
        email = str(datos.get("email", "")).strip().lower()
        password = str(datos.get("password", ""))

        if not email or not password:
            return jsonify({"error": "Ingresá email y contraseña"}), 400

        usuario = Usuario.query.filter(func.lower(Usuario.email) == email).first()
        if not usuario:
            return jsonify({"error": "Credenciales inválidas"}), 401

        if not usuario.activo:
            return jsonify({
                "error": "Tu usuario está desactivado. Contactá al administrador"
            }), 403

        password_valida = False
        if usuario.password and usuario.password.startswith(("pbkdf2:", "scrypt:")):
            password_valida = check_password_hash(usuario.password, password)
        else:
            password_valida = usuario.password == password

        if not password_valida:
            return jsonify({"error": "Credenciales inválidas"}), 401

        club_data = None
        plan_activo = "AVANZADO"

        if usuario.rol.upper() != "SUPERADMIN":
            club = db.session.get(Club, usuario.club_id) if usuario.club_id else None
            if not club or not club.activo or getattr(club, "estado_suscripcion", "ACTIVO") == "SUSPENDIDO":
                motivo = getattr(club, "motivo_suspension", None) or "La suscripción de esta institución se encuentra suspendida o inactiva."
                return jsonify({"error": motivo}), 403

            vencimiento = getattr(club, "vencimiento_membresia", None)
            if vencimiento and vencimiento < date.today():
                return jsonify({
                    "error": "La membresía del club se encuentra vencida. Contactá al soporte para renovarla."
                }), 403

            club_data = club.to_dict()
            plan_activo = club_data.get("plan") or getattr(club, "plan_saas", None) or "BASICO"

        token = generar_token(
            user_id=usuario.id,
            username=usuario.nombre,
            role=usuario.rol,
            club_id=usuario.club_id,
        )

        return jsonify({
            "token": token,
            "usuario": usuario.to_dict(),
            "club": club_data,
            "plan": plan_activo,
        }), 200

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=Settings.DEBUG)