# ──────────────────────────────────────────────
# backend/models/club.py
# Entidad raíz (Tenant) para arquitectura Multi-Club
# ──────────────────────────────────────────────

from datetime import datetime, timezone
from cryptography.fernet import Fernet, InvalidToken
from config.database import db
from config.settings import Settings


class Club(db.Model):
    __tablename__ = 'clubes'

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(120), nullable=False)
    slug = db.Column(db.String(50), unique=True, nullable=False, index=True)
    prefijo_socio = db.Column(db.String(10), nullable=False)  # Ej: "COD", "AUS", "LOM"
    logo_url = db.Column(db.String(255), nullable=True)

    # Geolocalización de la sede para fichaje GPS de profesores
    latitud = db.Column(db.Numeric(10, 7), nullable=True)
    longitud = db.Column(db.Numeric(10, 7), nullable=True)
    radio_metros = db.Column(db.Integer, default=100, nullable=False)

    # Reglas de morosidad configurables por cada institución
    dias_gracia_suspension = db.Column(db.Integer, default=6, nullable=False)
    dias_bloqueo_mora = db.Column(db.Integer, default=7, nullable=False)
    dias_aviso_vencimiento = db.Column(db.Integer, default=10, nullable=False)

    # Credenciales de Mercado Pago del club (guardadas cifradas)
    mp_access_token_enc = db.Column(db.Text, nullable=True)
    mp_public_key = db.Column(db.String(255), nullable=True)

    # Estado comercial y suscripción en el SaaS
    activo = db.Column(db.Boolean, default=True, nullable=False)
    plan_saas = db.Column(db.String(30), default='BASICO', nullable=False)  # BASICO, INTERMEDIO, AVANZADO
    estado_suscripcion = db.Column(db.String(20), default='ACTIVO', nullable=False)  # ACTIVO, SUSPENDIDO, VENCIDO
    vencimiento_membresia = db.Column(db.Date, nullable=True)
    motivo_suspension = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Colores de marca configurables por el SuperAdmin
    color_primario = db.Column(db.String(20), default='#0f172a', nullable=True)
    color_secundario = db.Column(db.String(20), default='#334155', nullable=True)
    color_acento = db.Column(db.String(20), default='#0284c7', nullable=True)
    
    # Configuración de ciclo de cobranza y mora por club
    dia_inicio_cobro = db.Column(db.Integer, nullable=False, default=1)
    dia_aviso_vencimiento = db.Column(db.Integer, nullable=False, default=5)
    dia_limite_pago = db.Column(db.Integer, nullable=False, default=10)
    mensaje_mora_personalizado = db.Column(db.Text, nullable=True)

    # SMTP opcional propio de cada club (si es None, usa el SMTP global de Settings)
    smtp_host = db.Column(db.String(150), nullable=True)
    smtp_port = db.Column(db.Integer, nullable=True, default=587)
    smtp_user = db.Column(db.String(150), nullable=True)
    smtp_password = db.Column(db.String(255), nullable=True)
    email_contacto = db.Column(db.String(150), nullable=True)

    def set_mp_access_token(self, plain_token: str):
        if not plain_token:
            self.mp_access_token_enc = None
            return
        if not Settings.ENCRYPTION_KEY:
            self.mp_access_token_enc = plain_token
            return
        fernet = Fernet(Settings.ENCRYPTION_KEY.encode())
        self.mp_access_token_enc = fernet.encrypt(plain_token.encode()).decode()

    def get_mp_access_token(self) -> str | None:
        if not self.mp_access_token_enc:
            return None
        if not Settings.ENCRYPTION_KEY:
            return self.mp_access_token_enc
        try:
            fernet = Fernet(Settings.ENCRYPTION_KEY.encode())
            return fernet.decrypt(self.mp_access_token_enc.encode()).decode()
        except InvalidToken:
            print(f"❌ Error: No se pudo descifrar mp_access_token del club {self.id}")
            return None
        def obtener_smtp_config(self) -> dict | None:
        if self.smtp_host and self.smtp_user and self.smtp_password:
            return {
                "host": self.smtp_host,
                "port": self.smtp_port or 587,
                "user": self.smtp_user,
                "password": self.smtp_password,
                "from_email": self.email_contacto or self.smtp_user,
            }
        return None

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "slug": self.slug,
            "prefijo_socio": self.prefijo_socio,
            "logo_url": self.logo_url,
            "latitud": float(self.latitud) if self.latitud is not None else None,
            "longitud": float(self.longitud) if self.longitud is not None else None,
            "radio_metros": self.radio_metros,
            "dias_gracia_suspension": self.dias_gracia_suspension,
            "dias_bloqueo_mora": self.dias_bloqueo_mora,
            "dias_aviso_vencimiento": self.dias_aviso_vencimiento,
            "mp_configurado": bool(self.mp_access_token_enc),
            "mp_public_key": self.mp_public_key,
            "activo": self.activo,
            "plan_saas": self.plan_saas,
            "plan": self.plan_saas,
            "estado_suscripcion": self.estado_suscripcion,
            "vencimiento_membresia": self.vencimiento_membresia.isoformat() if self.vencimiento_membresia else "",
            "motivo_suspension": self.motivo_suspension or "",
            "color_primario": self.color_primario or "#0f172a",
            "color_secundario": self.color_secundario or "#334155",
            "color_acento": self.color_acento or "#0284c7",
        }