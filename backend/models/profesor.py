from config.database import db

class Profesor(db.Model):
    __tablename__ = 'profesores'
    
    id = db.Column(db.Integer, primary_key=True)
    nombre_apellido = db.Column(db.String(150), nullable=False)
    numero_personal = db.Column(db.String(50), unique=True, nullable=False)
    dni = db.Column(db.String(20), unique=True, nullable=False)
    
    # Asegúrate de que 'disciplinas.id' coincida exactamente con el nombre de la tabla de disciplinas
    disciplina_id = db.Column(db.Integer, db.ForeignKey('disciplinas.id'), nullable=True)
    
    # Relación: usa back_populates si quieres mayor control, o mantén backref si es sencillo.
    # IMPORTANTE: Asegúrate de que el modelo AsistenciaProfesor esté importado en el __init__.py 
    # de tu carpeta models o que el archivo exista para evitar errores de referencia circular.
    asistencias = db.relationship('AsistenciaProfesor', backref='profesor', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "nombre_apellido": self.nombre_apellido,
            "numero_personal": self.numero_personal,
            "dni": self.dni, # Agregado para consistencia
            "disciplina_id": self.disciplina_id
        }