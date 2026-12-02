# ──────────────────────────────────────────────
# Modelo de la tabla usuarios
# sistema — administradores y recepcionistas
# ──────────────────────────────────────────────

from config.database import db
from datetime import datetime

class Usuario(db.Model):

    # Nombre de la tabla en la base de datos
    __tablename__ = 'usuarios'

    # ── Campos de la tabla ──────────────────────
    id = db.Column(db.Integer, primary_key=True)          # ID único, se genera solo
    nombre = db.Column(db.String(100), nullable=False)    # Nombre completo
    email = db.Column(db.String(120), unique=True, nullable=False)  # Mail para login
    password = db.Column(db.String(255), nullable=False)  # Contraseña encriptada
    
    # ── Rol del usuario ─────────────────────────
    # 'admin'        → acceso total al sistema
    # 'recepcionista' → solo puede ver ingresos
    rol = db.Column(db.String(20), default='recepcionista')
    
    activo = db.Column(db.Boolean, default=True)          # Si el usuario está habilitado
    created_at = db.Column(db.DateTime, default=datetime.utcnow)  # Se guarda automático

    # ── Método para convertir el objeto a diccionario ──
    # no poner el paswoerd en el todic 
    def to_dict(self):
        return {
            'id': self.id,
            'nombre': self.nombre,
            'email': self.email,
            'rol': self.rol,
            'activo': self.activo
        }