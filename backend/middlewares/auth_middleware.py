# ──────────────────────────────────────────────
# middlewares/auth_middleware.py
# Middleware de autenticación con JWT para Flask
# Reemplaza la versión de FastAPI que era incompatible
# Controla el acceso según el rol del usuario
# ──────────────────────────────────────────────

import os
import jwt
from functools import wraps
from flask import request, jsonify, g
from datetime import datetime, timedelta

# Clave secreta para firmar los tokens — viene del .env
SECRET_KEY = os.getenv("JWT_SECRET", "clave_secreta_codeba_123")
ALGORITHM = "HS256"

# ── Función para generar un token JWT ───────────
# Se llama cuando el admin hace login
def generar_token(user_id, username, role):
    payload = {
        "user_id": user_id,
        "sub": username,
        "role": role,
        # El token expira en 8 horas
        "exp": datetime.utcnow() + timedelta(hours=8)
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

# ── Decorador token_required ─────────────────────
# Se pone encima de las rutas que requieren login
# Ejemplo: @token_required
def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        # ── Dejamos pasar el preflight OPTIONS sin pedir token ──
        if request.method == 'OPTIONS':
            return '', 200

        token = None

        if 'Authorization' in request.headers:
            auth_header = request.headers['Authorization']
            if auth_header.startswith('Bearer '):
                token = auth_header.split(' ')[1]

        if not token:
            return jsonify({"error": "Token no proporcionado"}), 401

        try:
            payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
            g.current_user = {
                "user_id": payload.get("user_id"),
                "username": payload.get("sub"),
                "role": payload.get("role")
            }
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Token expirado — iniciá sesión nuevamente"}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Token inválido"}), 401

        return f(*args, **kwargs)
    return decorated

# ── Decorador roles_allowed ──────────────────────
# Controla qué roles pueden acceder a cada ruta
# Ejemplo: @roles_allowed(['admin'])
def roles_allowed(roles):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(g, 'current_user'):
                return jsonify({"error": "No autenticado"}), 401
            if g.current_user["role"] not in roles:
                return jsonify({
                    "error": f"Acceso denegado — se requiere rol: {roles}"
                }), 403
            return f(*args, **kwargs)
        return decorated
    return decorator