from datetime import datetime, timezone
from config.database import db


class Ingreso(db.Model):
    __tablename__ = 'ingresos'
    __table_args__ = (
        db.Index('ix_ingresos_club_fecha', 'club_id', 'fecha_hora'),
    )

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    socio_id = db.Column(db.Integer, db.ForeignKey('socios.id'), nullable=False, index=True)
    disciplina = db.Column(db.String(50), nullable=True)
    metodo_acceso = db.Column(db.String(20), nullable=False)  # qr, dni, numero_socio
    resultado = db.Column(db.String(20), nullable=False)      # permitido, denegado
    motivo = db.Column(db.Text, nullable=True)
    fecha_hora = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            'id': self.id,
            'club_id': self.club_id,
            'socio_id': self.socio_id,
            'disciplina': self.disciplina,
            'metodo_acceso': self.metodo_acceso,
            'resultado': self.resultado,
            'motivo': self.motivo,
            'fecha_hora': self.fecha_hora.isoformat() if self.fecha_hora else None
        }