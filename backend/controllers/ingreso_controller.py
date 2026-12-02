# ──────────────────────────────────────────────
# controllers/ingreso_controller.py
# Controlador del historial de ingresos al club
# Permite al administrador ver quién entró,
# cuándo, y si fue permitido o denegado
# ──────────────────────────────────────────────

from flask import Blueprint, jsonify, request
from config.database import db
from models.ingreso import Ingreso
from models.socio import Socio
from datetime import date

ingreso_bp = Blueprint('ingresos', __name__)

# ── GET /ingresos ────────────────────────────
# Devuelve el historial completo de ingresos
# Por defecto trae los últimos 50, más recientes primero
@ingreso_bp.route('/ingresos/hoy', methods=['GET'])
def get_ingresos_hoy():
    try:
        from datetime import datetime, timedelta

        hace_24_horas = datetime.utcnow() - timedelta(hours=24)

        ingresos = Ingreso.query.filter(
            Ingreso.fecha_hora >= hace_24_horas
        ).order_by(Ingreso.fecha_hora.desc()).all()

        total = len(ingresos)
        permitidos = len([i for i in ingresos if i.resultado == 'permitido'])
        denegados = len([i for i in ingresos if i.resultado == 'denegado'])

        resultado = []
        for ingreso in ingresos:
            socio = Socio.query.get(ingreso.socio_id)
            resultado.append({
                "id": ingreso.id,
                "nombre": socio.nombre if socio else "Desconocido",
                "club": socio.club if socio else None,
                "resultado": ingreso.resultado,
                "motivo": ingreso.motivo,
                "fecha_hora": str(ingreso.fecha_hora)
            })

        return jsonify({
            "total": total,
            "permitidos": permitidos,
            "denegados": denegados,
            "ingresos": resultado
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500