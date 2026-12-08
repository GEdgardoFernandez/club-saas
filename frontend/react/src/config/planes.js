export const PLANES_CONFIG = {
  BASICO: {
    codigo: 'BASICO',
    etiqueta: 'Plan Básico',
    maxSocios: 150,
    maxUsuarios: 1,
    finanzas: false,
    gestionUsuarios: false,
    multidisciplina: false,
    editarDisciplinas: false,
    fotoCarnet: false,
    controlAptos: false,
    ventaEntradas: false,
    monitorIngresos: false,
    eliminarSocios: false,
    mediosPago: ['EFECTIVO'],
    cobroOnline: false,
  },
  INTERMEDIO: {
    codigo: 'INTERMEDIO',
    etiqueta: 'Plan Intermedio',
    maxSocios: 500,
    maxUsuarios: 5,
    finanzas: true,
    gestionUsuarios: true,
    multidisciplina: true,
    editarDisciplinas: true,
    fotoCarnet: true,
    controlAptos: true,
    ventaEntradas: true,
    monitorIngresos: true,
    eliminarSocios: false,
    mediosPago: ['EFECTIVO', 'TRANSFERENCIA'],
    cobroOnline: false,
  },
  AVANZADO: {
    codigo: 'AVANZADO',
    etiqueta: 'Plan Avanzado',
    maxSocios: Infinity,
    maxUsuarios: Infinity,
    finanzas: true,
    gestionUsuarios: true,
    multidisciplina: true,
    editarDisciplinas: true,
    fotoCarnet: true,
    controlAptos: true,
    ventaEntradas: true,
    monitorIngresos: true,
    eliminarSocios: true,
    mediosPago: ['EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'],
    cobroOnline: true,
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
  return 'AVANZADO';
}

export function obtenerPermisosPlan(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp ||
      club?.plan ||
      club?.plan_saas ||
      club?.plan_nombre ||
      club?.tipo_plan ||
      'BASICO'
  );
  const base = PLANES_CONFIG[codigo] || PLANES_CONFIG.BASICO;

  const custom =
    club?.funciones_plan ||
    club?.funcionesPlan ||
    club?.features ||
    club?.permisos_plan ||
    null;

  if (custom && typeof custom === 'object' && !Array.isArray(custom)) {
    return {
      ...base,
      ...custom,
      codigo,
      etiqueta: base.etiqueta,
    };
  }

  return { ...base };
}