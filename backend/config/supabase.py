# ──────────────────────────────────────────────
# backend/config/supabase.py
# Cliente de Supabase (Storage de fotos y logos)
# Aislado por club_id para arquitectura Multi-Tenant
# ──────────────────────────────────────────────

import os
import uuid
from typing import Optional
from supabase import create_client, Client
from config.settings import Settings

SUPABASE_URL = os.getenv("SUPABASE_URL")
# En el backend usar SUPABASE_SERVICE_ROLE_KEY (nunca enviarla al frontend)
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_KEY")
SUPABASE_BUCKET = os.getenv("SUPABASE_BUCKET", "club-saas-media")


def _init_supabase() -> Optional[Client]:
    if not SUPABASE_URL or not SUPABASE_KEY:
        if Settings.IS_PRODUCTION:
            raise RuntimeError(
                "❌ Error crítico: Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env"
            )
        print("⚠️  [Supabase Warning]: Storage deshabilitado (faltan credenciales en .env)")
        return None

    return create_client(SUPABASE_URL, SUPABASE_KEY)


supabase_client: Optional[Client] = _init_supabase()


def subir_archivo_club(
    club_id: int,
    carpeta: str,
    file_bytes: bytes,
    extension: str,
    content_type: str = "image/jpeg"
) -> str:
    """
    Sube un archivo al bucket de Supabase aislado dentro de la carpeta del club.
    Ejemplo de ruta generada: clubes/12/socios/a1b2c3d4.jpg
    """
    if not supabase_client:
        raise RuntimeError("El servicio de almacenamiento (Supabase Storage) no está configurado.")

    ext_limpia = extension.lstrip(".").lower()
    nombre_unico = f"{uuid.uuid4().hex}.{ext_limpia}"
    ruta_destino = f"clubes/{club_id}/{carpeta}/{nombre_unico}"

    supabase_client.storage.from_(SUPABASE_BUCKET).upload(
        path=ruta_destino,
        file=file_bytes,
        file_options={"content-type": content_type, "upsert": "false"}
    )

    return ruta_destino


def obtener_url_firmada(ruta_archivo: str, expiracion_segundos: int = 3600) -> Optional[str]:
    """
    Genera una URL temporal segura para visualizar fotos privadas de socios o comprobantes.
    """
    if not supabase_client or not ruta_archivo:
        return None

    respuesta = supabase_client.storage.from_(SUPABASE_BUCKET).create_signed_url(
        path=ruta_archivo,
        expires_in=expiracion_segundos
    )
    return respuesta.get("signedURL")