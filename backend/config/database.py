# ──────────────────────────────────────────────
# backend/config/database.py
# Configuración de la base de datos y migraciones
# Optimizado para Supabase (PostgreSQL + Pooler)
# ──────────────────────────────────────────────

import os
from pathlib import Path
from dotenv import load_dotenv
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate

# Carga el archivo .env desde la carpeta raíz de backend/
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(dotenv_path=BASE_DIR / '.env')

db = SQLAlchemy()
migrate = Migrate()


def init_db(app):
    database_url = os.getenv('DATABASE_URL')

    if not database_url:
        raise RuntimeError(
            "❌ Error crítico: Falta la variable DATABASE_URL en el archivo .env"
        )

    # Normaliza el prefijo por si el proveedor entrega 'postgres://'
    if database_url.startswith("postgres://"):
        database_url = database_url.replace("postgres://", "postgresql://", 1)

    app.config['SQLALCHEMY_DATABASE_URI'] = database_url
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

    # ── Configuración del Pool de Conexiones ──
    # Soporta tráfico concurrente de múltiples clubes y reconexión automática
    app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {
        'pool_pre_ping': True,        # Verifica que la conexión siga viva antes de usarla
        'pool_recycle': 280,          # Recicla conexiones antes del timeout de Supabase (300s)
        'pool_timeout': 20,           # Espera máxima de 20s por una conexión libre
        'pool_size': 10,              # Conexiones base activas
        'max_overflow': 10,           # Picos de tráfico (ej: ingreso masivo en partidos)
        'connect_args': {
            'connect_timeout': 10,
            'options': '-c timezone=utc'  # Fuerza todas las fechas/horas de BD a UTC
        }
    }

    db.init_app(app)
    migrate.init_app(app, db)