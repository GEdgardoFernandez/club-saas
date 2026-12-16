import enum
from datetime import date, datetime, timezone
from config.database import db


class EstadoSocio(enum.Enum):
    HABILITADO = "HABILITADO"
    SUSPENDIDO = "SUSPENDIDO"
    DENEGADO = "DENEGADO"


class Socio(db.Model):
    __tablename__ = 'socios'
    __table_args__ = (
        db.UniqueConstraint('club_id', 'dni', name='uq_socio_club_dni'),
        db.UniqueConstraint('club_id', 'numero_socio', name='uq_socio_club_numero'),
        db.Index('ix_socios_club_estado', 'club_id', 'estado_dinamico'),
    )

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    numero_socio = db.Column(db.String(50), nullable=False)
    nombre = db.Column(db.String(100), nullable=False)
    apellido = db.Column(db.String(100), nullable=True, default="")
    dni = db.Column(db.String(20), nullable=False, index=True)
    fecha_nacimiento = db.Column(db.Date, nullable=True)
    email = db.Column(db.String(100), nullable=True)
    telefono = db.Column(db.String(50), nullable=True)
    foto_url = db.Column(db.String(255), nullable=True)
    codigo_qr = db.Column(db.String(100), unique=True, nullable=True, index=True)

    disciplina_id = db.Column(db.Integer, db.ForeignKey('disciplinas.id'), nullable=True)
    disciplina = db.Column(db.String(50), nullable=True)
    categoria = db.Column(db.String(50), nullable=True)
    rama = db.Column(db.String(50), nullable=True)
    plan_gimnasio = db.Column(db.String(50), nullable=True)

    estado = db.Column(db.String(50), default="HABILITADO", nullable=False)
    estado_dinamico = db.Column(
        db.Enum(EstadoSocio, native_enum=False),
        default=EstadoSocio.HABILITADO,
        nullable=False
    )
    desafectado = db.Column(db.Boolean, default=False, nullable=False)
    fecha_vencimiento = db.Column(db.Date, nullable=True)
    apto_medico = db.Column(db.Boolean, default=False, nullable=False)
    apto_comportamiento = db.Column(db.Boolean, default=True, nullable=False)
    activo = db.Column(db.Boolean, default=True, nullable=False)
    tipo_socio = db.Column(db.String(50), default="REGULAR", nullable=False)
    recordatorio_enviado_para = db.Column(db.Date, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    club = db.relationship('Club', backref=db.backref('socios', lazy=True))
    disciplina_rel = db.relationship('Disciplina', foreign_keys=[disciplina_id], lazy=True)

    @property
    def nombre_apellido(self):
        return f"{self.nombre} {self.apellido or ''}".strip()

    def actualizar_estado(self, forzar_habilitacion=False):
        if self.estado == EstadoSocio.SUSPENDIDO.value and not forzar_habilitacion:
            return

        hoy = date.today()
        # Si ya tiene fecha_vencimiento futura o del mes actual dentro del plazo (1 al 10)
        if self.fecha_vencimiento and self.fecha_vencimiento >= hoy:
            self.estado = EstadoSocio.HABILITADO.value
            self.estado_dinamico = EstadoSocio.HABILITADO
            self.desafectado = False
        elif hoy.day <= 10 and self.fecha_vencimiento and self.fecha_vencimiento >= date(hoy.year, hoy.month, 1):
            self.estado = EstadoSocio.HABILITADO.value
            self.estado_dinamico = EstadoSocio.HABILITADO
            self.desafectado = False
        else:
            self.estado = EstadoSocio.DENEGADO.value
            self.estado_dinamico = EstadoSocio.DENEGADO
            self.desafectado = True

    def to_dict(self):
        estado_val = self.estado_dinamico.value if self.estado_dinamico else (self.estado or "HABILITADO")
        es_moroso = estado_val == EstadoSocio.DENEGADO.value or bool(self.desafectado)
        return {
            "id": self.id,
            "club_id": self.club_id,
            "club": self.club.slug if self.club else None,
            "club_nombre": self.club.nombre if self.club else None,
            "numero_socio": self.numero_socio,
            "nombre": self.nombre,
            "apellido": self.apellido or "",
            "nombre_apellido": self.nombre_apellido,
            "dni": self.dni,
            "fecha_nacimiento": str(self.fecha_nacimiento) if self.fecha_nacimiento else None,
            "email": self.email,
            "telefono": self.telefono,
            "foto_url": self.foto_url,
            "codigo_qr": self.codigo_qr,
            "disciplina_id": self.disciplina_id,
            "disciplina": self.disciplina,
            "categoria": self.categoria,
            "rama": self.rama,
            "plan_gimnasio": self.plan_gimnasio,
            "estado": estado_val,
            "estado_dinamico": estado_val,
            "desafectado": es_moroso,
            "habilitado_competencia": not es_moroso,
            "fecha_vencimiento": str(self.fecha_vencimiento) if self.fecha_vencimiento else None,
            "apto_medico": bool(self.apto_medico),
            "apto_comportamiento": bool(self.apto_comportamiento),
            "activo": bool(self.activo),
            "tipo_socio": self.tipo_socio
        }


def expirar_socios_vencidos(club_id: int) -> int:
    """Actualiza socios morosos únicamente dentro del club indicado (pasado el día 10)."""
    hoy = date.today()
    if hoy.day <= 10:
        return 0

    candidatos = Socio.query.filter(
        Socio.club_id == club_id,
        Socio.activo.is_(True),
        Socio.fecha_vencimiento < hoy,
        Socio.estado_dinamico == EstadoSocio.HABILITADO
    ).all()

    actualizados = 0
    for s in candidatos:
        s.estado_dinamico = EstadoSocio.DENEGADO
        s.estado = EstadoSocio.DENEGADO.value
        s.desafectado = True
        actualizados += 1

    if actualizados:
        db.session.commit()

    return actualizados