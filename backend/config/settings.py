# ──────────────────────────────────────────────
# backend/config/settings.py
# Configuración centralizada de la aplicación
# ──────────────────────────────────────────────

import os
from pathlib import Path
from dotenv import load_dotenv

CONFIG_DIR = Path(__file__).resolve().parent
BASE_DIR = CONFIG_DIR.parent

# Carga config/.env si existe; si no, intenta backend/.env
env_file = CONFIG_DIR / '.env'
if not env_file.exists():
    env_file = BASE_DIR / '.env'
load_dotenv(dotenv_path=env_file)


class Settings:
    # ── Entorno y Seguridad Base ──
    ENVIRONMENT = os.getenv('ENVIRONMENT', 'development').lower()
    IS_PRODUCTION = ENVIRONMENT == 'production'

    # En producción no se permiten claves por defecto ni modo debug
    DEBUG = False if IS_PRODUCTION else os.getenv('DEBUG', 'True').lower() in ('true', '1', 'yes')

    SECRET_KEY = os.getenv('SECRET_KEY')
    JWT_SECRET = os.getenv('JWT_SECRET') or SECRET_KEY
    JWT_EXPIRATION_HOURS = int(os.getenv('JWT_EXPIRATION_HOURS', '8'))

    # Clave Fernet (32 bytes en base64) para cifrar los tokens de Mercado Pago de cada club en BD
    ENCRYPTION_KEY = os.getenv('ENCRYPTION_KEY')

    # ── Base de Datos ──
    DATABASE_URL = os.getenv('DATABASE_URL')

    # ── CORS (Dominios del Frontend autorizados) ──
    # En .env separar por comas, ej: "https://app.tuclub.com,http://localhost:5173"
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            'CORS_ORIGINS',
            'http://localhost:5173,http://localhost:3000,http://localhost:8000'
        ).split(',')
        if origin.strip()
    ]

    # ── Zona Horaria, Correo y Cuenta Inicial de Empresa ──
    APP_TIMEZONE = os.getenv('APP_TIMEZONE', 'America/Argentina/San_Juan')
    DEFAULT_MAIL_SENDER = os.getenv('DEFAULT_MAIL_SENDER', 'notificaciones@tuclubsaas.com')
    EMPRESA_ADMIN_EMAIL = os.getenv('EMPRESA_ADMIN_EMAIL', '').strip().lower()
    EMPRESA_ADMIN_PASSWORD = os.getenv('EMPRESA_ADMIN_PASSWORD', '')
    EMPRESA_ADMIN_NOMBRE = os.getenv('EMPRESA_ADMIN_NOMBRE', 'Administración Empresa').strip()

    @classmethod
    def validate(cls):
        """Valida variables críticas antes de levantar el servidor."""
        if not cls.DATABASE_URL:
            raise RuntimeError("❌ Falta DATABASE_URL en .env")

        if cls.IS_PRODUCTION:
            if not cls.SECRET_KEY or len(cls.SECRET_KEY) < 32:
                raise RuntimeError(
                    "❌ En producción SECRET_KEY es obligatorio y debe tener al menos 32 caracteres."
                )
            if not cls.ENCRYPTION_KEY:
                raise RuntimeError(
                    "❌ En producción ENCRYPTION_KEY es obligatorio para proteger credenciales de los clubes."
                )
        else:
            if not cls.SECRET_KEY:
                cls.SECRET_KEY = 'dev-secret-key-no-usar-en-produccion'
            if not cls.JWT_SECRET:
                cls.JWT_SECRET = cls.SECRET_KEY


# Ejecuta la validación al importar la configuración
Settings.validate()