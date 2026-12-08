# ──────────────────────────────────────────────
# backend/controllers/socio_controller.py
# Controlador de socios con validación de límites por plan SaaS
# ──────────────────────────────────────────────

from flask import Blueprint, jsonify, request
from config.database import db
from models.club import Club
from models.socio import Socio
from models.ingreso import Ingreso
import random
import string

socio_bp = Blueprint('socios', __name__)

LIMITES_SOCIOS_POR_PLAN = {
    'BASICO': 150,
    'INTERMEDIO': 500,
    'AVANZADO': None,
}


def verificar_limite_socios_club(club_slug_o_id):
    """Comprueba si el club alcanzó el tope de socios activos de su plan SaaS."""
    club_obj = None
    if isinstance(club_slug_o_id, int):
        club_obj = db.session.get(Club, club_slug_o_id)
    elif club_slug_o_id:
        club_obj = Club.query.filter_by(slug=str(club_slug_o_id).lower()).first()

    if not club_obj:
        return True, None

    plan = (club_obj.plan_saas or 'BASICO').upper()
    limite = LIMITES_SOCIOS_POR_PLAN.get(plan)

    if limite is not None:
        if hasattr(Socio, 'club_id'):
            total_activos = Socio.query.filter_by(club_id=club_obj.id, activo=True).count()
        else:
            total_activos = Socio.query.filter_by(club=club_obj.slug, activo=True).count()

        if total_activos >= limite:
            return False, (
                f"Alcanzaste el límite de {limite} socios activos del plan {plan}. "
                "Actualizá tu plan para seguir incorporando socios."
            )

    return True, None


# ── Función para generar número de socio único ──
def generar_numero_socio(club):
    prefijo = 'COD' if club == 'codeva' else 'UNA'
    while True:
        numero = prefijo + '-' + ''.join(random.choices(string.digits, k=4))
        existe = Socio.query.filter_by(numero_socio=numero).first()
        if not existe:
            return numero


# ── Función para validar la combinación club/disciplina/rama ──
def validar_combinacion(club, disciplina, rama):
    if club == 'unap':
        if disciplina != 'voley':
            return False, "UNAP solo puede tener disciplina vóley"
        if rama != 'femenino':
            return False, "UNAP solo puede tener rama femenina"
    if disciplina in ['newcom', 'gimnasio'] and club != 'codeva':
        return False, f"La disciplina {disciplina} solo pertenece a Codeva"
    return True, None


# ── Categorías válidas por disciplina y rama ──
CATEGORIAS_VALIDAS = {
    'voley': {
        'masculino': ['Sub12', 'Sub14', 'Sub16', 'Sub18', 'Sub21', 'Mayores A1'],
        'femenino': ['Sub12', 'Sub14', 'Sub16', 'Sub18', 'Sub21', 'Mayores A1', 'A2', 'A3']
    },
    'newcom': {
        'None': ['Mayores'],
        None: ['Mayores']
    },
    'gimnasio': {
        'None': [],
        None: []
    }
}

# ── Planes validos para gimnasio ──
PLANES_VALIDOS = ['2_veces', '3_veces', 'pase_libre']


# ── GET /socios ──────────────────────────────
@socio_bp.route('/socios', methods=['GET'])
def get_socios():
    try:
        club = request.args.get('club')
        query = Socio.query.filter_by(activo=True)
        if club:
            query = query.filter_by(club=club)
        socios = query.all()
        return jsonify([s.to_dict() for s in socios]), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── GET /socios/<id> ─────────────────────────
@socio_bp.route('/socios/<int:id>', methods=['GET'])
def get_socio(id):
    try:
        socio = Socio.query.get(id)
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404
        return jsonify(socio.to_dict()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Crear /socios ─────────────────────────────
@socio_bp.route('/socios', methods=['POST'])
def crear_socio():
    try:
        datos = request.json or {}

        # ── Validamos campos obligatorios ────────
        campos_obligatorios = ['nombre', 'dni', 'disciplina']
        for campo in campos_obligatorios:
            if not datos.get(campo):
                return jsonify({"error": f"El campo {campo} es obligatorio"}), 400

        # ── Verificamos que el DNI no esté repetido ──
        existe = Socio.query.filter_by(dni=datos['dni']).first()
        if existe:
            return jsonify({"error": "Ya existe un socio con ese DNI"}), 400

        disciplina = datos['disciplina'].lower()
        rama = datos.get('rama')
        club = datos.get('club', 'codeva').lower()

        # ── Asignamos club automáticamente ──────
        if disciplina in ['newcom', 'gimnasio'] and club == 'unap':
            return jsonify({"error": "UNAP solo puede tener disciplina vóley"}), 400
        if disciplina in ['newcom', 'gimnasio']:
            club = 'codeva'

        if disciplina == 'voley' and rama == 'masculino' and club == 'unap':
            return jsonify({"error": "UNAP solo puede tener rama femenina"}), 400
        if disciplina == 'voley' and rama == 'masculino':
            club = 'codeva'

        # ── Validamos límite de socios según plan SaaS ──
        permitido, msg_limite = verificar_limite_socios_club(datos.get('club_id') or club)
        if not permitido:
            return jsonify({
                "error": msg_limite,
                "codigo": "LIMITE_PLAN_ALCANZADO"
            }), 403

        # ── Validamos la combinación club/disciplina/rama ──
        valido, mensaje = validar_combinacion(club, disciplina, rama)
        if not valido:
            return jsonify({"error": mensaje}), 400

        # ── Validamos la categoría ───────────────
        categoria = datos.get('categoria')
        if disciplina == 'voley':
            categorias = CATEGORIAS_VALIDAS['voley'].get(rama, [])
            if categoria not in categorias:
                return jsonify({"error": f"Categoría inválida para {rama}"}), 400
        elif disciplina == 'newcom':
            categoria = 'Mayores'

        # ── Validamos plan de gimnasio ───────────
        plan_gimnasio = None
        if disciplina == 'gimnasio':
            plan_gimnasio = datos.get('plan_gimnasio')
            if plan_gimnasio not in PLANES_VALIDOS:
                return jsonify({"error": "Plan de gimnasio inválido. Opciones: 2_veces, 3_veces, pase_libre"}), 400

        # ── Creamos el socio ─────────────────────
        nuevo_socio = Socio(
            nombre=datos.get('nombre'),
            apellido=datos.get('apellido'),
            dni=datos['dni'],
            fecha_nacimiento=datos.get('fecha_nacimiento'),
            email=datos.get('email'),
            telefono=datos.get('telefono'),
            club=club,
            disciplina=disciplina,
            rama=rama,
            categoria=categoria,
            plan_gimnasio=plan_gimnasio,
            foto=datos.get('foto'),
            estado=datos.get('estado', 'HABILITADO'),
            medio_pago=datos.get('medio_pago', 'EFECTIVO'),
            apto_medico=datos.get('apto_medico', False),
            apto_comportamiento=datos.get('apto_comportamiento', False),
            numero_socio=generar_numero_socio(club)
        )

        db.session.add(nuevo_socio)
        db.session.commit()

        return jsonify(nuevo_socio.to_dict()), 201

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500


# ── PUT /socios/<id> ─────────────────────────
@socio_bp.route('/socios/<int:id>/', methods=['PUT'])
@socio_bp.route('/socios/<int:id>', methods=['PUT'])
def editar_socio(id):
    try:
        socio = Socio.query.get(id)
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404

        datos = request.json or {}

        if 'nombre' in datos: socio.nombre = datos['nombre']
        if 'apellido' in datos: socio.apellido = datos['apellido']
        if 'dni' in datos: socio.dni = datos['dni']
        if 'email' in datos: socio.email = datos['email']
        if 'telefono' in datos: socio.telefono = datos['telefono']
        if 'categoria' in datos: socio.categoria = datos['categoria']
        if 'foto' in datos: socio.foto = datos['foto']
        if 'estado' in datos: socio.estado = datos['estado']
        if 'medio_pago' in datos: socio.medio_pago = datos['medio_pago']
        if 'apto_medico' in datos: socio.apto_medico = datos['apto_medico']
        if 'apto_comportamiento' in datos: socio.apto_comportamiento = datos['apto_comportamiento']
        if 'fecha_vencimiento' in datos: socio.fecha_vencimiento = datos['fecha_vencimiento']
        if 'plan_gimnasio' in datos: socio.plan_gimnasio = datos['plan_gimnasio']

        if 'fecha_vencimiento' in datos:
            socio.actualizar_estado()

        db.session.commit()
        return jsonify(socio.to_dict()), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500


# ── DELETE /socios/<id> ──────────────────────
@socio_bp.route('/socios/<int:id>', methods=['DELETE'])
def eliminar_socio(id):
    try:
        socio = Socio.query.get(id)
        if not socio:
            return jsonify({"error": "Socio no encontrado"}), 404

        socio.activo = False
        db.session.commit()
        return jsonify({"mensaje": "Socio desactivado correctamente"}), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500


# ── GET /verificar/<valor> ───────────────────
@socio_bp.route('/verificar/<valor>', methods=['GET'])
def verificar_acceso(valor):
    try:
        socio = (
            Socio.query.filter_by(dni=valor, activo=True).first() or
            Socio.query.filter_by(codigo_qr=valor, activo=True).first() or
            Socio.query.filter_by(numero_socio=valor, activo=True).first()
        )

        metodo = 'dni'
        if socio and socio.codigo_qr == valor:
            metodo = 'qr'
        elif socio and socio.numero_socio == valor:
            metodo = 'numero_socio'

        if not socio:
            return jsonify({
                "acceso": False,
                "mensaje": "Socio no encontrado"
            }), 404

        socio.actualizar_estado()
        db.session.commit()

        motivo = None

        if socio.estado == 'DENEGADO':
            motivo = 'Cuota vencida — más de 7 días de atraso'
        elif not socio.apto_medico:
            motivo = 'Apto médico vencido'
        elif not socio.apto_comportamiento:
            motivo = 'Sanción activa'

        ingreso = Ingreso(
            socio_id=socio.id,
            disciplina=socio.disciplina,
            metodo_acceso=metodo,
            resultado='denegado' if motivo else 'permitido',
            motivo=motivo
        )
        db.session.add(ingreso)
        db.session.commit()

        if socio.estado == 'SUSPENDIDO' and not motivo:
            return jsonify({
                "acceso": True,
                "advertencia": True,
                "nombre": socio.nombre,
                "club": socio.club,
                "mensaje": f"⚠️ Bienvenido {socio.nombre} — cuota próxima a vencer"
            }), 200

        if motivo:
            return jsonify({
                "acceso": False,
                "nombre": socio.nombre,
                "club": socio.club,
                "mensaje": f"❌ Acceso denegado — {motivo}"
            }), 200

        return jsonify({
            "acceso": True,
            "advertencia": False,
            "nombre": socio.nombre,
            "club": socio.club,
            "mensaje": f"✅ Bienvenido {socio.nombre}"
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500