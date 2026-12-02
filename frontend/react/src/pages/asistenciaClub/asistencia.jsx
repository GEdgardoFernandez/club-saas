import { useMemo } from 'react';
import AsistenciaClub from '../../components/AsistenciaAlClub/AsistenciaClub';

function obtenerClubGuardado() {
  try {
    const raw = localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function Asistencia({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const plan =
    planProp ||
    club?.plan ||
    club?.plan_nombre ||
    localStorage.getItem('plan') ||
    'AVANZADO';

  const estiloPagina = {
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
    '--asist-primary': club.colorPrimario || club.color_primario || '#0f172a',
    '--asist-secondary': club.colorSecundario || club.color_secundario || '#334155',
    '--asist-accent': club.colorAcento || club.color_acento || '#0284c7',
  };

  return (
    <main style={estiloPagina}>
      <AsistenciaClub
        club={club}
        plan={plan}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />
    </main>
  );
}