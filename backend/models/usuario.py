from datetime import datetime, timezone
from config.database import db


class Usuario(db.Model):
    __tablename__ = 'usuarios'

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=True, index=True)  # NULL solo para SUPERADMIN
    nombre = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password = db.Column(db.String(255), nullable=False)
    rol = db.Column(db.String(20), default='RECEPCIONISTA', nullable=False)  # SUPERADMIN, ADMIN, RECEPCIONISTA
    activo = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            'id': self.id,
            'club_id': self.club_id,
            'nombre': self.nombre,
            'email': self.email,
            'rol': self.rol.upper(),
            'activo': self.activo
        }