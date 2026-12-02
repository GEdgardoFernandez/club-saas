# models/registro_horas.py
from datetime import datetime, timezone
from config.database import db


class RegistroHoras(db.Model):
    __tablename__ = 'registros_horas'

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    profesor_id = db.Column(db.Integer, db.ForeignKey('profesores.id'), nullable=False, index=True)
    hora_ingreso = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    hora_salida = db.Column(db.DateTime(timezone=True), nullable=True)
    horas_totales = db.Column(db.Numeric(6, 2), default=0.00)


class LiquidacionMensual(db.Model):
    __tablename__ = 'liquidaciones'

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    profesor_id = db.Column(db.Integer, db.ForeignKey('profesores.id'), nullable=False, index=True)
    mes = db.Column(db.Integer, nullable=False)
    anio = db.Column(db.Integer, nullable=False)
    total_horas = db.Column(db.Numeric(8, 2), nullable=False)
    monto_pagado = db.Column(db.Numeric(12, 2), default=0.00)
    pagado = db.Column(db.Boolean, default=False, nullable=False)