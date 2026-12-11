export const PLANES_SAAS = {
  BASICO: {
    codigo: 'BASICO',
    etiqueta: 'Plan Básico',
    maxUsuarios: 1,
    finanzas: false,
    gestionUsuarios: false,
    gestionDisciplinas: false,
    gestionProfesores: false,
    ventaEntradas: false,
    ingresosVivo: false,
    eliminarSocios: false,
    cobroCuotas: true,
    mediosPago: ['EFECTIVO'],
    permiteTransferenciaEntradas: false,
  },
  INTERMEDIO: {
    codigo: 'INTERMEDIO',
    etiqueta: 'Plan Intermedio',
    maxUsuarios: 5,
    finanzas: true,
    gestionUsuarios: true,
    gestionDisciplinas: true,
    gestionProfesores: true,
    ventaEntradas: true,
    ingresosVivo: true,
    eliminarSocios: false,
    cobroCuotas: true,
    mediosPago: ['EFECTIVO', 'TRANSFERENCIA'],
    permiteTransferenciaEntradas: true,
  },
  AVANZADO: {
    codigo: 'AVANZADO',
    etiqueta: 'Plan Avanzado',
    maxUsuarios: Infinity,
    finanzas: true,
    gestionUsuarios: true,
    gestionDisciplinas: true,
    gestionProfesores: true,
    ventaEntradas: true,
    ingresosVivo: true,
    eliminarSocios: true,
    cobroCuotas: true,
    mediosPago: ['EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'],
    permiteTransferenciaEntradas: true,
  },
};

export function normalizarClavePlan(planRaw) {
  const clave = String(planRaw || 'BASICO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  if (['AVANZADO', 'ENTERPRISE', 'FULL'].includes(clave)) return 'AVANZADO';
  return 'BASICO';
}

export function obtenerPermisosPlan(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club?.plan_saas || club?.plan || club?.plan_nombre || club?.tipo_plan || 'BASICO'
  );
  return { ...PLANES_SAAS[codigo] };
}