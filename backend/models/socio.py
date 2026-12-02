from config.database import db
from datetime import date
import enum

class EstadoSocio(enum.Enum):
    HABILITADO = "HABILITADO"
    SUSPENDIDO = "SUSPENDIDO"
    DENEGADO = "DENEGADO"

class Socio(db.Model):
    __tablename__ = 'socios'

    id = db.Column(db.Integer, primary_key=True)
    numero_socio = db.Column(db.String(50), unique=True, nullable=False)
    nombre_apellido = db.Column(db.String(150), nullable=True)
    dni = db.Column(db.String(20), unique=True, nullable=False)
    fecha_nacimiento = db.Column(db.Date, nullable=True)
    email = db.Column(db.String(100), nullable=True)
    telefono = db.Column(db.String(50), nullable=True)
    foto_url = db.Column(db.String(255), nullable=True)
    codigo_qr = db.Column(db.String(100), unique=True, nullable=True)
    club = db.Column(db.String(50), default="CODEBA", nullable=False)
    disciplina = db.Column(db.String(50), nullable=True)
    categoria = db.Column(db.String(50), nullable=True)
    rama = db.Column(db.String(50), nullable=True)
    plan_gimnasio = db.Column(db.String(50), nullable=True)
    estado = db.Column(db.String(50), default="HABILITADO", nullable=True)
    fecha_vencimiento = db.Column(db.Date, nullable=True)
    apto_medico = db.Column(db.Boolean, default=False)
    apto_comportamiento = db.Column(db.Boolean, default=False)
    activo = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, nullable=True)
    tipo_socio = db.Column(db.String(50), default="REGULAR", nullable=False)
    disciplina_id = db.Column(db.Integer, db.ForeignKey('disciplinas.id'), nullable=True)
    estado_dinamico = db.Column(db.Enum(EstadoSocio, native_enum=False), default=EstadoSocio.HABILITADO, nullable=True)
    recordatorio_enviado_para = db.Column(db.Date, nullable=True)

    def actualizar_estado(self, forzar_habilitacion=False):
        """
        Recalcula 'estado' y 'estado_dinamico' en base a fecha_vencimiento.

        - Si el socio está SUSPENDIDO manualmente y no se pasa
          forzar_habilitacion=True, se respeta la suspensión y no se toca
          nada (para que esta función no "reactive" solo por vencimiento).
        - Si forzar_habilitacion=True (ej: se acaba de registrar un pago),
          el estado se recalcula igual que en cualquier otro caso: HABILITADO
          si la fecha de vencimiento es hoy o futura, DENEGADO si no.
        """
        if self.estado == EstadoSocio.SUSPENDIDO.value and not forzar_habilitacion:
            return

        hoy = date.today()
        vigente = bool(self.fecha_vencimiento) and self.fecha_vencimiento >= hoy

        if vigente:
            self.estado = EstadoSocio.HABILITADO.value
            self.estado_dinamico = EstadoSocio.HABILITADO
        else:
            self.estado = EstadoSocio.DENEGADO.value
            self.estado_dinamico = EstadoSocio.DENEGADO

    def to_dict(self):
        estado_val = self.estado if self.estado else "HABILITADO"

        return {
            "id": self.id,
            "numero_socio": self.numero_socio,
            "nombre_apellido": self.nombre_apellido or "",
            "dni": self.dni,
            "fecha_nacimiento": str(self.fecha_nacimiento) if self.fecha_nacimiento else None,
            "email": self.email,
            "telefono": self.telefono,
            "foto_url": self.foto_url,
            "codigo_qr": self.codigo_qr,
            "club": self.club if self.club else "CODEBA",
            "disciplina": self.disciplina,
            "categoria": self.categoria,
            "rama": self.rama,
            "plan_gimnasio": self.plan_gimnasio,
            "estado": estado_val,
            "fecha_vencimiento": str(self.fecha_vencimiento) if self.fecha_vencimiento else None,
            "apto_medico": bool(self.apto_medico),
            "apto_comportamiento": bool(self.apto_comportamiento),
            "activo": bool(self.activo),
            "created_at": str(self.created_at) if self.created_at else None,
            "tipo_socio": self.tipo_socio if self.tipo_socio else "REGULAR",
            "disciplina_id": self.disciplina_id,
            "estado_dinamico": estado_val
        }


# ──────────────────────────────────────────────
# 🌟 Auto-expiración de socios vencidos
# ──────────────────────────────────────────────
# No hay un cron job corriendo en el servidor, así que en vez de depender
# de un proceso externo que revise las fechas, esta función se llama al
# principio de cada consulta relevante (listado de socios, verificación
# de DNI, cálculo de finanzas) y actualiza en el momento a cualquier
# socio cuya cuota ya venció y seguía figurando como HABILITADO.
#
# Nota: solo actúa sobre socios HABILITADOS (no toca SUSPENDIDO), para no
# pisar una suspensión manual solo porque además venció la cuota.
def expirar_socios_vencidos():
    hoy = date.today()
    vencidos = Socio.query.filter(
        Socio.fecha_vencimiento < hoy,
        Socio.estado_dinamico == EstadoSocio.HABILITADO
    ).all()

    for s in vencidos:
        s.estado_dinamico = EstadoSocio.DENEGADO
        s.estado = EstadoSocio.DENEGADO.value

    if vencidos:
        db.session.commit()

    return len(vencidos)