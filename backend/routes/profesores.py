# ──────────────────────────────────────────────
# backend/routes/profesores.py
# Fichaje de asistencia, cálculo de horas y alta rápida de profesores
# Aislado por club_id para arquitectura Multi-Tenant
# ──────────────────────────────────────────────

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify, g
from sqlalchemy.exc import IntegrityError
from config.database import db
from models.profesor import Profesor
from models.disciplina import Disciplina
from models.asistencia_profesor import AsistenciaProfesor
from models.registro_horas import RegistroHoras, LiquidacionMensual
from middlewares.auth_middleware import token_required, roles_allowed

profesores_routes_bp = Blueprint('profesores_routes', __name__)

ACCIONES_VALIDAS = {'INGRESO', 'SALIDA'}


@profesores_routes_bp.route('/profesores', methods=['POST'])
@token_required
@roles_allowed(['ADMIN'])
def crear_profesor_rapido():
    """Crea un profesor asociado al club autenticado y valida su disciplina."""
    try:
        club_id = g.current_user['club_id']
        datos = request.get_json(silent=True) or {}
        if not datos:
            return jsonify({"error": "No se enviaron datos JSON"}), 400

        nombre = str(datos.get('nombre_apellido', '')).strip()
        num_personal = str(datos.get('numero_personal', '')).strip()
        dni = str(datos.get('dni', '')).strip()
        disciplina_id = datos.get('disciplina_id')

        if not all([nombre, num_personal, dni, disciplina_id]):
            return jsonify({
                "error": "Faltan campos obligatorios (nombre_apellido, numero_personal, dni, disciplina_id)"
            }), 400

        try:
            disciplina_id_int = int(disciplina_id)
        except (TypeError, ValueError):
            return jsonify({"error": "disciplina_id inválido"}), 400

        disciplina = Disciplina.query.filter_by(id=disciplina_id_int, club_id=club_id).first()
        if not disciplina:
            return jsonify({"error": "La disciplina no existe en este club"}), 400

        duplicado = Profesor.query.filter(
            Profesor.club_id == club_id,
            (Profesor.dni == dni) | (Profesor.numero_personal == num_personal)
        ).first()
        if duplicado:
            return jsonify({
                "error": "Ya existe un profesor en este club con ese DNI o número de personal"
            }), 409

        nuevo_profesor = Profesor(
            club_id=club_id,
            nombre_apellido=nombre,
            numero_personal=num_personal,
            dni=dni,
            disciplina_id=disciplina_id_int,
            activo=True
        )
        db.session.add(nuevo_profesor)
        db.session.commit()

        return jsonify({
            "mensaje": "Profesor creado con éxito",
            "id": nuevo_profesor.id,
            "profesor": nuevo_profesor.to_dict()
        }), 201

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Conflicto: DNI o número de personal duplicado en el club"}), 409
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /profesores (routes): {e}")
        return jsonify({"error": "Error interno al guardar el profesor"}), 500


@profesores_routes_bp.route('/profesores/marcar', methods=['POST'])
@token_required
def marcar_asistencia():
    """
    Registra INGRESO o SALIDA del profesor dentro del club autenticado,
    calcula las horas trabajadas al cerrar jornada y actualiza la liquidación mensual.
    """
    try:
        club_id = g.current_user['club_id']
        datos = request.get_json(silent=True) or {}

        numero_personal = str(datos.get('numero_personal', '')).strip()
        accion = str(datos.get('accion', '')).strip().upper()

        if not numero_personal:
            return jsonify({"error": "El campo 'numero_personal' es obligatorio"}), 400

        if accion not in ACCIONES_VALIDAS:
            return jsonify({"error": "Acción inválida. Use 'ingreso' o 'salida'"}), 400

        profesor = Profesor.query.filter_by(
            club_id=club_id,
            numero_personal=numero_personal,
            activo=True
        ).first()
        if not profesor:
            return jsonify({"error": "Número de personal no encontrado en este club"}), 404

        ahora = datetime.now(timezone.utc)
        horas_jornada = None

        if accion == 'INGRESO':
            # Evita abrir dos jornadas paralelas sin cerrar la anterior
            abierta = RegistroHoras.query.filter(
                RegistroHoras.club_id == club_id,
                RegistroHoras.profesor_id == profesor.id,
                RegistroHoras.hora_salida.is_(None)
            ).first()
            if abierta:
                return jsonify({
                    "error": "El profesor ya tiene un ingreso abierto sin marcar salida"
                }), 409

            nuevo_registro = RegistroHoras(
                club_id=club_id,
                profesor_id=profesor.id,
                hora_ingreso=ahora
            )
            db.session.add(nuevo_registro)
            mensaje = f"Bienvenido {profesor.nombre_apellido}"

        else:  # SALIDA
            limite_jornada = ahora - timedelta(hours=18)
            jornada = (
                RegistroHoras.query
                .filter(
                    RegistroHoras.club_id == club_id,
                    RegistroHoras.profesor_id == profesor.id,
                    RegistroHoras.hora_salida.is_(None),
                    RegistroHoras.hora_ingreso >= limite_jornada
                )
                .order_by(RegistroHoras.hora_ingreso.desc())
                .first()
            )
            if not jornada:
                return jsonify({
                    "error": "No hay una jornada de ingreso abierta para registrar salida"
                }), 404

            hora_ing = jornada.hora_ingreso
            if hora_ing.tzinfo is None:
                hora_ing = hora_ing.replace(tzinfo=timezone.utc)

            segundos = max(0.0, (ahora - hora_ing).total_seconds())
            horas_jornada = round(Decimal(str(segundos / 3600.0)), 2)

            jornada.hora_salida = ahora
            jornada.horas_totales = horas_jornada

            # Acumula en la liquidación mensual correspondiente
            liq = LiquidacionMensual.query.filter_by(
                club_id=club_id,
                profesor_id=profesor.id,
                mes=ahora.month,
                anio=ahora.year
            ).first()
            if not liq:
                liq = LiquidacionMensual(
                    club_id=club_id,
                    profesor_id=profesor.id,
                    mes=ahora.month,
                    anio=ahora.year,
                    total_horas=horas_jornada
                )
                db.session.add(liq)
            else:
                liq.total_horas = (liq.total_horas or Decimal('0.00')) + horas_jornada

            mensaje = f"Hasta luego {profesor.nombre_apellido} ({horas_jornada} hs)"

        nueva_asistencia = AsistenciaProfesor(
            club_id=club_id,
            profesor_id=profesor.id,
            fecha=ahora,
            tipo=accion
        )
        db.session.add(nueva_asistencia)
        db.session.commit()

        return jsonify({
            "mensaje": mensaje,
            "tipo": "success",
            "accion": accion.lower(),
            "horas_trabajadas": float(horas_jornada) if horas_jornada is not None else None
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"❌ Error en POST /profesores/marcar: {e}")
        return jsonify({"error": "Error interno al registrar la asistencia"}), 500