from config.database import db


class Disciplina(db.Model):
    __tablename__ = 'disciplinas'

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    nombre = db.Column(db.String(50), nullable=False)
    rama = db.Column(db.String(20), nullable=True)
    categoria = db.Column(db.String(30), nullable=True)
    plan = db.Column(db.String(50), nullable=True)
    limite_semanal = db.Column(db.Integer, nullable=True)
    monto = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)
    activo = db.Column(db.Boolean, default=True, nullable=False)

    def to_dict(self):
        return {
            'id': self.id,
            'club_id': self.club_id,
            'nombre': self.nombre,
            'rama': self.rama,
            'categoria': self.categoria,
            'plan': self.plan,
            'limite_semanal': self.limite_semanal,
            'monto': float(self.monto) if self.monto else 0.0,
            'activo': self.activo
        }