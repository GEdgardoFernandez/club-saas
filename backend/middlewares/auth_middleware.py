# ──────────────────────────────────────────────
# backend/middlewares/auth_middleware.py
# Middleware JWT Multi-Tenant con control de roles normalizado
# ──────────────────────────────────────────────

import jwt
from functools import wraps
from datetime import datetime, timedelta, timezone
from flask import request, jsonify, g
from config.settings import Settings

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
            # SUPERADMIN tiene acceso a cualquier ruta administrativa si fuera necesario
            if user_role != "SUPERADMIN" and user_role not in roles_normalizados:
                return jsonify({
                    "error": f"Acceso denegado — requiere rol: {', '.join(roles_normalizados)}"
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator