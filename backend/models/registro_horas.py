from config.database import db
from datetime import datetime

class RegistroHoras(db.Model):
    __tablename__ = 'registros_horas'
    id = db.Column(db.Integer, primary_key=True)
    profesor_id = db.Column(db.Integer, db.ForeignKey('profesores.id'), nullable=False)
    
    # Marcación de tiempo
    hora_ingreso = db.Column(db.DateTime, default=datetime.utcnow)
    hora_salida = db.Column(db.DateTime, nullable=True)
    
    # Calculado al marcar salida
    horas_totales = db.Column(db.Float, default=0.0) 

class LiquidacionMensual(db.Model):
    __tablename__ = 'liquidaciones'
    id = db.Column(db.Integer, primary_key=True)
    profesor_id = db.Column(db.Integer, db.ForeignKey('profesores.id'), nullable=False)
    mes = db.Column(db.Integer, nullable=False) # Ej: 6
    anio = db.Column(db.Integer, nullable=False) # Ej: 2026
    total_horas = db.Column(db.Float, nullable=False)