# ──────────────────────────────────────────────
# config/database.py
# Configuración de la base de datos
# Incluye reconexión automática para Supabase
# que cierra conexiones inactivas
# ──────────────────────────────────────────────

from flask_sqlalchemy import SQLAlchemy
from dotenv import load_dotenv
import os

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '.env'))

db = SQLAlchemy()

def init_db(app):
    app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    
    # ── Configuración para reconexión automática ──
    # Supabase cierra conexiones inactivas después
    # de un tiempo, esto hace que se reconecte solo
    app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {
        'pool_pre_ping': True,       # Verifica la conexión antes de usarla
        'pool_recycle': 300,         # Recicla conexiones cada 5 minutos
        'pool_timeout': 20,          # Timeout de 20 segundos
        'pool_size': 5,              # Máximo 5 conexiones simultáneas
        'max_overflow': 2            # 2 conexiones extra si es necesario
    }
    
    db.init_app(app)