import pytest
from datetime import date, timedelta
from flask import Flask
from config.database import db
from models.socio import Socio
from models.cuota import Cuota
from models.disciplina import Disciplina
from models.ingreso import Ingreso
from models.usuario import Usuario
from services.socio_service import calcular_estado_dinamico, procesar_pago
from utils.qr_generator import generar_qr_socio

# ──────────────────────────────────────────────────────────────────────
# CONFIGURACIÓN DE FIXTURES (Entorno de Aislamiento para QA)

# pip install pytest
# iniciar test  pytest -v
# ──────────────────────────────────────────────────────────────────────

@pytest.fixture(scope="module")
def test_app():
    """Configura una instancia temporal de la app de Flask con BD en memoria."""
    app = Flask(__name__)
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    
    db.init_app(app)
    
    with app.app_context():
        db.create_all() # Crea las tablas temporales basados en tus modelos
        yield app
        db.drop_all()

@pytest.fixture(autouse=True)
def limpiar_base_datos(test_app):
    """Limpia los registros de las tablas antes de cada test individual."""
    with test_app.app_context():
        db.session.query(Cuota).delete()
        db.session.query(Socio).delete()
        db.session.commit()


# ──────────────────────────────────────────────────────────────────────
# 1. TEST DE UNIDAD: Reglas de Negocio de Estados Dinámicos
# ──────────────────────────────────────────────────────────────────────

def test_calcular_estado_dinamico_al_dia():
    """Validación: Si la fecha vence mañana o hoy, debe estar HABILITADO."""
    mañana = date.today() + timedelta(days=1)
    assert calcular_estado_dinamico(mañana) == "HABILITADO"
    assert calcular_estado_dinamico(date.today()) == "HABILITADO"

def test_calcular_estado_dinamico_mora_temprana():
    """Validación: De 1 a 6 días de atraso debe dar SUSPENDIDO (pasa con aviso)."""
    hace_tres_dias = date.today() - timedelta(days=3)
    assert calcular_estado_dinamico(hace_tres_dias) == "SUSPENDIDO"

def test_calcular_estado_dinamico_mora_severa():
    """Validación: A partir del día 7 de atraso el acceso se bloquea (DENEGADO)."""
    hace_siete_dias = date.today() - timedelta(days=7)
    hace_un_mes = date.today() - timedelta(days=30)
    assert calcular_estado_dinamico(hace_siete_dias) == "DENEGADO"
    assert calcular_estado_dinamico(hace_un_mes) == "DENEGADO"

def test_calcular_estado_sin_fecha():
    """Validación: Un socio nuevo sin pagos cargados debe ser DENEGADO."""
    assert calcular_estado_dinamico(None) == "DENEGADO"


# ──────────────────────────────────────────────────────────────────────
# 2. TEST DE INTEGRACIÓN: Transacciones Financieras y Modificación de Estados
# ──────────────────────────────────────────────────────────────────────

def test_procesar_pago_exitoso(test_app):
    """Verifica que al impactar un pago se cree la cuota y se habilite al socio."""
    with test_app.app_context():
        # 1. Creamos un socio testigo en estado denegado
        socio_test = Socio(
        nombre="Juan Pérez",
        dni="20111222",
        email="juan@test.com",
        numero_socio="SOC-20111222",
        estado="DENEGADO",
        fecha_vencimiento=None,
        disciplina="Fútbol",    
        categoria="Primera",   
        rama="Masculino"      
        )
        
        db.session.add(socio_test)
        db.session.commit()

        # 2. Ejecutamos el servicio de procesamiento de pagos (Abona mes actual y extiende vigencia)
        nueva_fecha_vence = date.today() + timedelta(days=30)
        pago, error = procesar_pago(
            socio_id=socio_test.id,
            monto=4500.00,
            mes="Julio",
            nueva_fecha_vencimiento=nueva_fecha_vence,
            registrado_por=1  # ID del admin/recepcionista operativo
        )

        # 3. Aseveraciones (Assertions)
        del_pago = db.session.query(Cuota).filter(Cuota.socio_id == socio_test.id).first()
        assert del_pago is not None
        assert del_pago.monto == 4500.00
        assert del_pago.estado == 'pagado'
        
        # El socio debe haber mutado su estado de forma inmediata
        socio_actualizado = db.session.get(Socio, socio_test.id)
        assert socio_actualizado.estado == "HABILITADO"
        assert socio_actualizado.fecha_vencimiento == nueva_fecha_vence


# ──────────────────────────────────────────────────────────────────────
# 3. TEST DE UNIDAD: Utilidades Técnicas (Generación de QR)
# ──────────────────────────────────────────────────────────────────────

def test_generar_qr_formato_correcto():
    """Verifica que el generador no retorne vacío y devuelva un Base64 válido."""
    identificador = "SOC-35666777"
    qr_b64 = generar_qr_socio(identificador)
    
    assert qr_b64 is not None
    assert isinstance(qr_b64, str)
    assert len(qr_b64) > 100  # Una cadena Base64 de imagen QR debe tener un volumen de caracteres considerable