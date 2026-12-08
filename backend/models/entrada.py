import enum
from datetime import datetime, timezone
from config.database import db


class TipoEntrada(enum.Enum):
    LOCAL = "local"
    VISITANTE = "visitante"


class EstadoEntrada(enum.Enum):
    APROBADO = "APROBADO"
    PENDIENTE = "PENDIENTE"
    ANULADO = "ANULADO"


class Entrada(db.Model):
    __tablename__ = 'entradas'
    __table_args__ = (
        db.Index('ix_entradas_club_created', 'club_id', 'created_at'),
        db.Index('ix_entradas_club_payment_id', 'club_id', 'payment_id'),
    )

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    socio_id = db.Column(db.Integer, db.ForeignKey('socios.id'), nullable=True, index=True)
    dni_comprador = db.Column(db.String(20), nullable=True)

    # Identificadores opcionales de Mercado Pago (evitan duplicados en el webhook)
    payment_id = db.Column(db.String(100), nullable=True)
    preference_id = db.Column(db.String(100), nullable=True)

    tipo = db.Column(db.String(20), nullable=False, default='visitante')  # 'local' | 'visitante'
    cantidad = db.Column(db.Integer, nullable=False, default=1)
    precio_unitario = db.Column(db.Numeric(10, 2), nullable=False)
    precio_total = db.Column(db.Numeric(10, 2), nullable=False)

    metodo_pago = db.Column(db.String(50), nullable=False, default='EFECTIVO')
    estado = db.Column(db.String(20), nullable=False, default='APROBADO')
    registrado_por = db.Column(db.Integer, db.ForeignKey('usuarios.id'), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    socio = db.relationship('Socio', backref=db.backref('entradas', lazy=True))

    def to_dict(self):
        return {
            "id": self.id,
            "club_id": self.club_id,
            "socio_id": self.socio_id,
            "dni": self.dni_comprador,
            "payment_id": self.payment_id,
            "preference_id": self.preference_id,
            "tipo": self.tipo,
            "cantidad": self.cantidad,
            "precio_unitario": float(self.precio_unitario),
            "precio_total": float(self.precio_total),
            "metodo_pago": self.metodo_pago,
            "estado": self.estado,
            "registrado_por": self.registrado_por,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }