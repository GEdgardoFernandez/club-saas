import os
import psycopg2
from psycopg2.extras import RealDictCursor

DATABASE_URL = os.getenv("DATABASE_URL", "")


def get_connection():
    if DATABASE_URL:
        return psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)

    return psycopg2.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=os.getenv("DB_PORT", "5432"),
        dbname=os.getenv("DB_NAME", "postgres"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASSWORD", ""),
        sslmode=os.getenv("DB_SSLMODE", "require"),
        cursor_factory=RealDictCursor,
    )


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS clubes (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    plan VARCHAR(20) NOT NULL DEFAULT 'BASICO',
    estado_suscripcion VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
    vencimiento_membresia DATE,
    motivo_suspension TEXT DEFAULT '',
    color_primario VARCHAR(20) DEFAULT '#0f172a',
    color_secundario VARCHAR(20) DEFAULT '#334155',
    color_acento VARCHAR(20) DEFAULT '#0284c7',
    logo_url TEXT DEFAULT '',
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'recepcionista',
    club_id INTEGER REFERENCES clubes(id) ON DELETE SET NULL,
    activo BOOLEAN DEFAULT TRUE,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS socios (
    id SERIAL PRIMARY KEY,
    club_id INTEGER REFERENCES clubes(id) ON DELETE CASCADE,
    club VARCHAR(100) DEFAULT '',
    numero_socio VARCHAR(50),
    nombre_apellido VARCHAR(150) NOT NULL,
    dni VARCHAR(20) NOT NULL,
    disciplina VARCHAR(80) DEFAULT '',
    estado VARCHAR(30) DEFAULT 'HABILITADO',
    estado_dinamico VARCHAR(30) DEFAULT 'HABILITADO',
    apto_medico BOOLEAN DEFAULT TRUE,
    apto_comportamiento BOOLEAN DEFAULT TRUE,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pagos (
    id SERIAL PRIMARY KEY,
    club_id INTEGER REFERENCES clubes(id) ON DELETE CASCADE,
    socio_id INTEGER REFERENCES socios(id) ON DELETE SET NULL,
    monto NUMERIC(12, 2) NOT NULL DEFAULT 0,
    metodo_pago VARCHAR(30) DEFAULT 'EFECTIVO',
    disciplina VARCHAR(80) DEFAULT '',
    mes INTEGER NOT NULL,
    anio INTEGER NOT NULL,
    fecha_pago TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ingresos (
    id SERIAL PRIMARY KEY,
    club_id INTEGER REFERENCES clubes(id) ON DELETE CASCADE,
    socio_id INTEGER REFERENCES socios(id) ON DELETE SET NULL,
    dni VARCHAR(20),
    nombre VARCHAR(150),
    club VARCHAR(100),
    resultado VARCHAR(30) NOT NULL,
    motivo TEXT DEFAULT '',
    fecha_hora TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
"""


def init_db(empresa_email=None, empresa_password_hash=None, empresa_nombre="Administración Empresa"):
    conn = get_connection()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(SCHEMA_SQL)

                if empresa_email and empresa_password_hash:
                    cur.execute(
                        """
                        INSERT INTO usuarios (nombre, email, password_hash, role, club_id)
                        VALUES (%s, %s, %s, 'superadmin', NULL)
                        ON CONFLICT (email) DO NOTHING;
                        """,
                        (empresa_nombre, empresa_email.strip().lower(), empresa_password_hash),
                    )
    finally:
        conn.close()


if __name__ == "__main__":
    init_db(
        empresa_email=os.getenv("EMPRESA_ADMIN_EMAIL"),
        empresa_password_hash=os.getenv("EMPRESA_ADMIN_HASH"),
        empresa_nombre=os.getenv("EMPRESA_ADMIN_NOMBRE", "Administración Empresa"),
    )
    print("Base de datos inicializada correctamente.")