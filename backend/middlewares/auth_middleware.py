# ──────────────────────────────────────────────
# backend/middlewares/auth_middleware.py
# Middleware JWT Multi-Tenant con control de roles y suscripción
# ──────────────────────────────────────────────

import jwt
from functools import wraps
from datetime import datetime, timedelta, timezone, date
from flask import request, jsonify, g
from config.settings import Settings
from models.club import Club

ALGORITHM = "HS256"


def generar_token(user_id: int, username: str, role: str, club_id: int) -> str:
    """Genera un JWT firmado con el club_id y rol normalizado."""
    now = datetime.now(timezone.utc)
    payload = {
        "user_id": user_id,
        "sub": username,
        "role": (role or "RECEPCIONISTA").upper(),
        "club_id": club_id,
        "iat": now,
        "exp": now + timedelta(hours=Settings.JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, Settings.JWT_SECRET, algorithm=ALGORITHM)


def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if request.method == 'OPTIONS':
            return '', 200

        token = None
        auth_header = request.headers.get('Authorization', '')
        if auth_header.startswith('Bearer '):
            token = auth_header.split(' ', 1)[1].strip()

        if not token:
            return jsonify({"error": "Token de autenticación no proporcionado"}), 401

        try:
            payload = jwt.decode(token, Settings.JWT_SECRET, algorithms=[ALGORITHM])
            club_id = payload.get("club_id")
            role = (payload.get("role") or "").upper()

            if club_id is None and role != "SUPERADMIN":
                return jsonify({"error": "Token inválido: falta identificación de institución"}), 401

            # Validar estado comercial del club para usuarios que no son SUPERADMIN
            if role != "SUPERADMIN" and club_id is not None:
                club = Club.query.get(club_id)
                if not club or not club.activo or club.estado_suscripcion == "SUSPENDIDO":
                    motivo = getattr(club, "motivo_suspension", None) or "Suscripción suspendida. Contactá al administrador."
                    return jsonify({
                        "error": motivo,
                        "codigo": "CLUB_SUSPENDIDO"
                    }), 403

                if club.vencimiento_membresia and club.vencimiento_membresia < date.today():
                    return jsonify({
                        "error": "La membresía del club se encuentra vencida.",
                        "codigo": "CLUB_VENCIDO"
                    }), 403

            g.current_user = {
                "user_id": payload.get("user_id"),
                "username": payload.get("sub"),
                "role": role,
                "club_id": club_id
            }
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Sesión expirada — iniciá sesión nuevamente"}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Token inválido"}), 401

        return f(*args, **kwargs)
    return decorated


def roles_allowed(roles: list[str]):
    roles_normalizados = {r.upper() for r in roles}

    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(g, 'current_user'):
                return jsonify({"error": "No autenticado"}), 401

            user_role = g.current_user.get("role", "")
            if user_role != "SUPERADMIN" and user_role not in roles_normalizados:
                return jsonify({
                    "error": f"Acceso denegado — requiere rol: {', '.join(roles_normalizados)}"
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator


def superadmin_required(f):
    @wraps(f)
    @token_required
    def decorated(*args, **kwargs):
        if g.current_user.get("role") != "SUPERADMIN":
            return jsonify({"error": "Acceso exclusivo para SuperAdmin"}), 403
        return f(*args, **kwargs)
    return decorated