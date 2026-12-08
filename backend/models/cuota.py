import enum
from datetime import date, datetime, timezone
from config.database import db


class TipoCuota(enum.Enum):
    MENSUAL_SOCIO = "Mensual Socio"
    MEMBRESIA_GIMNASIO = "Membresia Gimnasio"
    ANUAL_FEDERACION = "Anual Federacion"
    CANON_ADMIN = "Canon Admin"


class EstadoCuota(enum.Enum):
    PAGO = "Pago"
    ADEUDADO = "Adeudado"


class Cuota(db.Model):
    __tablename__ = 'cuotas'
    __table_args__ = (
        db.Index('ix_cuotas_club_fecha_pago', 'club_id', 'fecha_pago'),
        db.Index('ix_cuotas_club_estado', 'club_id', 'estado'),
    )

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    socio_id = db.Column(db.Integer, db.ForeignKey('socios.id'), nullable=False, index=True)
    tipo_cuota = db.Column(db.Enum(TipoCuota, native_enum=False), default=TipoCuota.MENSUAL_SOCIO, nullable=False)
    monto = db.Column(db.Numeric(10, 2), nullable=False)
    estado = db.Column(db.Enum(EstadoCuota, native_enum=False), default=EstadoCuota.ADEUDADO, nullable=False)
    fecha_vencimiento = db.Column(db.Date, nullable=False)

    mes = db.Column(db.String(50), nullable=True)
    fecha_pago = db.Column(db.Date, nullable=True)
    tipo_pago = db.Column(db.String(50), nullable=True)  # EFECTIVO, TRANSFERENCIA, MERCADO_PAGO
    registrado_por = db.Column(db.Integer, db.ForeignKey('usuarios.id'), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    socio = db.relationship('Socio', backref=db.backref('cuotas', lazy=True))

    @property
    def esta_vencida(self) -> bool:
        return self.estado == EstadoCuota.ADEUDADO and bool(self.fecha_vencimiento and self.fecha_vencimiento < date.today())

    def marcar_como_pagada(self, tipo_pago: str = "EFECTIVO", fecha_pago: date | None = None, usuario_id: int | None = None):
        self.estado = EstadoCuota.PAGO
        self.fecha_pago = fecha_pago or date.today()
        self.tipo_pago = str(tipo_pago or "EFECTIVO").upper().strip()
        if usuario_id is not None:
            self.registrado_por = usuario_id

    def to_dict(self):
        return {
            "id": self.id,
            "club_id": self.club_id,
            "socio_id": self.socio_id,
            "tipo_cuota": self.tipo_cuota.value if isinstance(self.tipo_cuota, enum.Enum) else self.tipo_cuota,
            "monto": float(self.monto),
            "estado": self.estado.value if isinstance(self.estado, enum.Enum) else self.estado,
            "fecha_vencimiento": str(self.fecha_vencimiento) if self.fecha_vencimiento else None,
            "esta_vencida": self.esta_vencida,
            "mes": self.mes,
            "fecha_pago": str(self.fecha_pago) if self.fecha_pago else None,
            "tipo_pago": self.tipo_pago,
            "registrado_por": self.registrado_por
        }