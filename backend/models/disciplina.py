# ──────────────────────────────────────────────
# Modelo de la tabla 'disciplinas'
# Maneja la configuración y límites de cada actividad
# ──────────────────────────────────────────────

from config.database import db

class Disciplina(db.Model):
    __tablename__ = 'disciplinas'

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(50), nullable=False)       # 'Vóley', 'Newcom', 'Gimnasio'
    rama = db.Column(db.String(20), nullable=True)         # 'Masculino', 'Femenino', None
    categoria = db.Column(db.String(30), nullable=True)    # 'Sub 12', 'Mayores', None
    plan = db.Column(db.String(50), nullable=True)         # '2 veces por semana', 'Pase libre', None
    
    # 🔑 Campo clave para el control de accesos:
    limite_semanal = db.Column(db.Integer, nullable=True)  # 2, 3, u o (Null = Ilimitado)
    
    monto = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)

    def to_dict(self):
        return {
            'id': self.id,
            'nombre': self.nombre,
            'rama': self.rama,
            'categoria': self.categoria,
            'plan': self.plan,
            'limite_semanal': self.limite_semanal,
            'monto': float(self.monto) if self.monto else 0.0
        }