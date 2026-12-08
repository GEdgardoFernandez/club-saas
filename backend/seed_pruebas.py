from werkzeug.security import generate_password_hash
from app import create_app
from config.database import db
from models.club import Club
from models.usuario import Usuario

app = create_app()

with app.app_context():
    # 1. Crear SUPERADMIN (club_id=None)
    email_super = "admin@c2soluciones.com"
    superadmin = Usuario.query.filter_by(email=email_super).first()
    if not superadmin:
        superadmin = Usuario(
            club_id=None,
            nombre="AdminCozzi",
            email=email_super,
            password=generate_password_hash("A9x8sa62@@##"),
            rol="SUPERADMIN",
            activo=True,
        )
        db.session.add(superadmin)
        print(f"✅ SUPERADMIN creado: {email_super} / A9x8sa62@@##")
    else:
        print(f"ℹ️ SUPERADMIN ya existía: {email_super}")

    # 2. Clubes de prueba con distintos planes y estados
    clubes_demo = [
        {
            "nombre": "Club Básico Prueba",
            "slug": "club-basico",
            "prefijo_socio": "BAS",
            "plan_saas": "BASIC",
            "activo": True,
            "admin_email": "admin@basico.com",
            "password": "admin123"
        },
        {
            "nombre": "Club Pro Prueba",
            "slug": "club-pro",
            "prefijo_socio": "PRO",
            "plan_saas": "PRO",
            "activo": True,
            "admin_email": "admin@pro.com",
            "password": "admin123"
        },
        {
            "nombre": "Club Suspendido Prueba",
            "slug": "club-suspendido",
            "prefijo_socio": "SUS",
            "plan_saas": "PRO",
            "activo": False,
            "admin_email": "admin@suspendido.com",
            "password": "admin123"
        },
    ]

    for item in clubes_demo:
        club = Club.query.filter_by(slug=item["slug"]).first()
        if not club:
            club = Club(
                nombre=item["nombre"],
                slug=item["slug"],
                prefijo_socio=item["prefijo_socio"],
                plan_saas=item["plan_saas"],
                activo=item["activo"],
            )
            db.session.add(club)
            db.session.flush()  # obtiene club.id antes del commit

            admin_club = Usuario(
                club_id=club.id,
                nombre=f"Admin {item['nombre']}",
                email=item["admin_email"],
                password=generate_password_hash("Club1234!"),
                rol="ADMIN",
                activo=True,
            )
            db.session.add(admin_club)
            print(f"✅ Club '{club.nombre}' ({club.plan_saas}) + Admin: {item['admin_email']} / Club1234!")

    db.session.commit()
    print("🚀 Seed completado.")