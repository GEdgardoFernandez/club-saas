from flask import Blueprint, request, jsonify
from models.profesor import Profesor # O Socio, según quién marque
from config.database import db
from datetime import datetime
import math

asistencia_pub_bp = Blueprint('asistencia_pub', __name__, url_prefix='/publico')

# Coordenadas fijas del club
CLUB_LAT = -31.0000 # Ejemplo
CLUB_LON = -68.0000 # Ejemplo
RADIO_METROS = 100 

def calcular_distancia(lat1, lon1, lat2, lon2):
    # Fórmula de Haversine para calcular distancia en metros
    R = 6371000
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

@asistencia_pub_bp.route('/marcar-ubicacion', methods=['POST'])
def marcar_ubicacion():
    datos = request.json
    lat_usuario = datos.get('lat')
    lon_usuario = datos.get('lon')
    numero_personal = datos.get('numero_personal')

    distancia = calcular_distancia(CLUB_LAT, CLUB_LON, lat_usuario, lon_usuario)
    
    if distancia > RADIO_METROS:
        return jsonify({"error": "Estás fuera de las instalaciones del club"}), 403
    
    # Aquí iría tu lógica de registro (sin requerir token)
    return jsonify({"mensaje": "Asistencia registrada correctamente"}), 200