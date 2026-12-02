# ──────────────────────────────────────────────
# Historial de todos los ingresos al club
# Registra cada intento de acceso con su resultado
# ──────────────────────────────────────────────

from config.database import db
from datetime import datetime

class Ingreso(db.Model):
    __tablename__ = 'ingresos'

    id = db.Column(db.Integer, primary_key=True)

    # Socio que intentó ingresar (A través de este id se obtiene el club, nombre, etc.)
    socio_id = db.Column(db.Integer, db.ForeignKey('socios.id'), nullable=False)

    # Disciplina a la que ingresó
    disciplina = db.Column(db.String(50))

    # Cómo se identificó: 'qr', 'dni', 'numero_socio'
    metodo_acceso = db.Column(db.String(20))

    # Si pudo entrar o no: 'permitido' o 'denegado'
    resultado = db.Column(db.String(20))

    # Por qué se denegó si fue el caso (ejemplo: 'cuota vencida', 'apto médico vecido'
    motivo = db.Column(db.Text)

    fecha_hora = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'socio_id': self.socio_id,
            'disciplina': self.disciplina,
            'metodo_acceso': self.metodo_acceso,
            'resultado': self.resultado,
            'motivo': self.motivo,
            'fecha_hora': str(self.fecha_hora)
        }