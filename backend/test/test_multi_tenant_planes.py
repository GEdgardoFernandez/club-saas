import pytest
from app import app
from config.database import db
from models.club import Club
from models.usuario import Usuario
from models.disciplina import Disciplina
from models.socio import Socio
from werkzeug.security import generate_password_hash
import jwt
from config.settings import Settings


@pytest.fixture
def client():
    app.config['TESTING'] = True
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    with app.app_context():
        db.create_all()
        yield app.test_client()
        db.session.remove()
        db.drop_all()


def _crear_club_y_token(slug='club-test', plan='INTERMEDIO'):
    club = Club(nombre=f'Club {slug}', slug=slug, plan_saas=plan, activo=True)
    db.session.add(club)
    db.session.flush()

    admin = Usuario(
        club_id=club.id,
        nombre='Admin Test',
        email=f'admin@{slug}.com',
        password=generate_password_hash('123456'),
        rol='ADMIN',
        activo=True,
    )
    db.session.add(admin)
    db.session.commit()

    token = jwt.encode(
        {'user_id': admin.id, 'club_id': club.id, 'rol': 'ADMIN'},
        Settings.SECRET_KEY,
        algorithm='HS256',
    )
    return club, {'Authorization': f'Bearer {token}'}


def test_profesores_no_consumen_cupo_recepcionistas(client):
    with app.app_context():
        club, headers = _crear_club_y_token('club-cupo', 'INTERMEDIO')
        disc = Disciplina(club_id=club.id, nombre='Fútbol', categoria='Escuelita', precio_mensual=0)
        db.session.add(disc)
        db.session.commit()
        disc_id = disc.id

    # Crear 6 profesores en Plan Intermedio (límite de recepción es 5)
    for i in range(6):
        res = client.post(
            '/profesores',
            json={
                'nombre_apellido': f'Profe {i}',
                'numero_personal': f'LEG-{i}',
                'dni': f'3000000{i}',
                'disciplina_id': disc_id,
            },
            headers=headers,
        )
        assert res.status_code == 201

    # Debe seguir permitiendo crear operadores de recepción hasta llegar a 5 activos
    for i in range(4):  # Ya existe 1 admin = 5 total
        res_u = client.post(
            '/usuarios',
            json={
                'nombre': f'Recep {i}',
                'email': f'recep{i}@club-cupo.com',
                'password': 'password123',
                'rol': 'RECEPCIONISTA',
            },
            headers=headers,
        )
        assert res_u.status_code == 201

    # El 6to usuario de recepción debe ser bloqueado
    res_overflow = client.post(
        '/usuarios',
        json={
            'nombre': 'Recep Overflow',
            'email': 'overflow@club-cupo.com',
            'password': 'password123',
            'rol': 'RECEPCIONISTA',
        },
        headers=headers,
    )
    assert res_overflow.status_code == 403


def test_venta_entradas_plan_intermedio_y_aislamiento(client):
    with app.app_context():
        club_a, headers_a = _crear_club_y_token('club-a', 'INTERMEDIO')
        club_b, _ = _crear_club_y_token('club-b', 'BASICO')
        socio_b = Socio(
            club_id=club_b.id,
            nombre_apellido='Socio Ajeno',
            dni='99888777',
            activo=True,
        )
        db.session.add(socio_b)
        db.session.commit()

    # Club A no puede vender entrada local con DNI de Socio de Club B
    res_ajeno = client.post(
        '/ventas/entradas',
        json={'tipo': 'local', 'dni': '99888777', 'cantidad': 1, 'metodo_pago': 'EFECTIVO'},
        headers=headers_a,
    )
    assert res_ajeno.status_code == 404

    # Venta visitante válida en efectivo
    res_ok = client.post(
        '/ventas/entradas',
        json={'tipo': 'visitante', 'dni': 'Juan Perez', 'cantidad': 2, 'metodo_pago': 'EFECTIVO'},
        headers=headers_a,
    )
    assert res_ok.status_code == 201
    assert res_ok.get_json()['entrada']['cantidad'] == 2