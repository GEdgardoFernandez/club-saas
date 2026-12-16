from datetime import datetime, timezone
from config.database import db


class NotificacionCuota(db.Model):
    __tablename__ = 'notificaciones_cuotas'
    __table_args__ = (
        db.UniqueConstraint(
            'club_id', 'socio_id', 'periodo', 'etapa',
            name='uq_notif_cuota_socio_periodo_etapa'
        ),
        db.Index('ix_notif_cuota_club_periodo', 'club_id', 'periodo'),
    )

    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubes.id'), nullable=False, index=True)
    socio_id = db.Column(db.Integer, db.ForeignKey('socios.id'), nullable=False, index=True)
    periodo = db.Column(db.String(7), nullable=False)  # Formato "YYYY-MM", igual que Cuota.mes
    etapa = db.Column(db.String(40), nullable=False)   # DIA_1_RECORDATORIO | DIA_5_ULTIMO_AVISO | POST_10_MOROSO_DESAFECTADO
    email_destino = db.Column(db.String(150), nullable=False)
    enviado_ok = db.Column(db.Boolean, nullable=False, default=True)
    detalle_error = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))