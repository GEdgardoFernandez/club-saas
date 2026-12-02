from config.database import db
import enum
from datetime import datetime

class TipoCuota(enum.Enum):
    MENSUAL_SOCIO = "Mensual Socio"
    ANUAL_FEDERACION = "Anual Federacion"
    CANON_ADMIN = "Canon Admin"

class EstadoCuota(enum.Enum):
    PAGO = "Pago"
    ADEUDADO = "Adeudado"

class Cuota(db.Model):
    __tablename__ = 'cuotas'
    
    id = db.Column(db.Integer, primary_key=True)
    socio_id = db.Column(db.Integer, db.ForeignKey('socios.id'), nullable=False)
    tipo_cuota = db.Column(db.Enum(TipoCuota), default=TipoCuota.MENSUAL_SOCIO, nullable=False)
    monto = db.Column(db.Numeric(10, 2), nullable=False)
    estado = db.Column(db.Enum(EstadoCuota), default=EstadoCuota.ADEUDADO, nullable=False)
    fecha_vencimiento = db.Column(db.Date, nullable=False)
    
    # Campos complementarios útiles para reportería mensual
    mes = db.Column(db.String(50), nullable=True) # Ej: "Junio 2026"
    created_at = db.Column(db.DateTime, default=db.func.now())

    # 🌟 NUEVO: campos necesarios para el módulo de Finanzas / registrar pago
    fecha_pago = db.Column(db.Date, nullable=True)
    tipo_pago = db.Column(db.String(50), nullable=True)  # efectivo, transferencia, etc.
    registrado_por = db.Column(db.String(100), nullable=True)  # usuario que cobró la cuota

    # Relación inversa
    socio = db.relationship('Socio', backref=db.backref('cuotas', lazy=True))

    def to_dict(self):
        return {
            "id": self.id,
            "socio_id": self.socio_id,
            "tipo_cuota": self.tipo_cuota.value,
            "monto": float(self.monto),
            "estado": self.estado.value,
            "fecha_vencimiento": str(self.fecha_vencimiento),
            "mes": self.mes,
            "fecha_pago": str(self.fecha_pago) if self.fecha_pago else None,
            "tipo_pago": self.tipo_pago,
            "registrado_por": self.registrado_por
        }