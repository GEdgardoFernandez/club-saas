# models/profesor.py
from config.database import db


class Profesor(db.Model):
    __tablename__ = 'profesores'
    __table_args__ = (
        db.UniqueConstraint('club_id', 'dni', name='uq_profesor_club_dni'),
        db.UniqueConstraint('club_id', 'numero_personal', name='uq_profesor_club_legajo'),
    )

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    nombre_apellido = db.Column(db.String(150), nullable=False)
    numero_personal = db.Column(db.String(50), nullable=False)
    dni = db.Column(db.String(20), nullable=False)
    disciplina_id = db.Column(db.Integer, db.ForeignKey('disciplinas.id'), nullable=True)
    valor_hora = db.Column(db.Numeric(10, 2), default=0.00, nullable=False)
    activo = db.Column(db.Boolean, default=True, nullable=False)

    disciplina_rel = db.relationship('Disciplina', lazy='joined')
    asistencias = db.relationship('AsistenciaProfesor', backref='profesor', lazy=True)

    def to_dict(self):
        disciplina_nombre = None
        categoria_nombre = None

        if self.disciplina_rel:
            categoria_nombre = getattr(self.disciplina_rel, 'categoria', None)
            if categoria_nombre:
                disciplina_nombre = f"{self.disciplina_rel.nombre} — {categoria_nombre}"
            else:
                disciplina_nombre = self.disciplina_rel.nombre

        return {
            "id": self.id,
            "club_id": self.club_id,
            "nombre_apellido": self.nombre_apellido,
            "numero_personal": self.numero_personal,
            "dni": self.dni,
            "disciplina_id": self.disciplina_id,
            "disciplina": disciplina_nombre,
            "categoria": categoria_nombre,
            "valor_hora": float(self.valor_hora) if self.valor_hora else 0.0,
            "activo": self.activo
        }