# ──────────────────────────────────────────────
# backend/utils/qr_generator.py
# Generación de códigos QR para credenciales de socios (Multi-Tenant)
# ──────────────────────────────────────────────

import base64
import io
import json
import logging
import qrcode

logger = logging.getLogger(__name__)


def construir_payload_qr_socio(
    codigo_identificador: str,
    club_slug: str | None = None,
    club_id: int | None = None,
    como_json: bool = False,
) -> str:
    """
    Construye el contenido del QR de forma no ambigua entre clubes.
    - Por defecto genera un identificador con prefijo de club: `<club_slug>:<codigo>`
      (o `club:<club_id>:<codigo>` si solo se envía `club_id`).
    - Si `como_json=True`, devuelve un JSON compacto con `club`, `club_id` y `codigo`.
    """
    codigo_limpio = str(codigo_identificador or "").strip()
    if not codigo_limpio:
        raise ValueError("El código identificador del socio no puede estar vacío")

    slug_limpio = str(club_slug or "").strip().lower() or None

    if como_json:
        payload = {
            "codigo": codigo_limpio,
            "club": slug_limpio,
            "club_id": club_id,
        }
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)

    if slug_limpio:
        return f"{slug_limpio}:{codigo_limpio}"
    if club_id is not None:
        return f"club:{club_id}:{codigo_limpio}"
    return codigo_limpio


def generar_qr_socio(
    datos_identificacion: str,
    club_slug: str | None = None,
    club_id: int | None = None,
    data_uri: bool = False,
    como_json: bool = False,
) -> str:
    """
    Genera un código QR en memoria a partir del identificador del socio
    (y opcionalmente del club) y lo retorna codificado en Base64 PNG.
    """
    try:
        contenido = (
            construir_payload_qr_socio(
                datos_identificacion,
                club_slug=club_slug,
                club_id=club_id,
                como_json=como_json,
            )
            if (club_slug or club_id is not None or como_json)
            else str(datos_identificacion or "").strip()
        )

        if not contenido:
            raise ValueError("No se recibieron datos válidos para generar el código QR")

        qr = qrcode.QRCode(
            version=None,  # Ajuste automático según la longitud del payload
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=10,
            border=4,
        )
        qr.add_data(contenido)
        qr.make(fit=True)

        img = qr.make_image(fill_color="black", back_color="white")

        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        buffer.seek(0)

        qr_base64 = base64.b64encode(buffer.getvalue()).decode("utf-8")
        if data_uri:
            return f"data:image/png;base64,{qr_base64}"
        return qr_base64

    except Exception as exc:
        logger.exception("Error crítico al generar código QR: %s", exc)
        raise