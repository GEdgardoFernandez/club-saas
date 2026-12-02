# models/asistencia_profesor.py
from datetime import datetime, timezone
from config.database import db


class AsistenciaProfesor(db.Model):
    __tablename__ = 'asistencias_profesores'

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    profesor_id = db.Column(db.Integer, db.ForeignKey('profesores.id'), nullable=False, index=True)
    fecha = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    tipo = db.Column(db.String(10), nullable=False)  # INGRESO, SALIDA