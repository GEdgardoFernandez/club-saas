const resolverApiUrl = (club) =>
  club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';

const useAsistenciaPublica = (club = null, plan = null) => {
  const marcarAsistencia = async (numero_personal) => {
    const planNormalizado = String(plan || club?.plan || 'AVANZADO').toUpperCase();
    const apiUrl = resolverApiUrl(club);

    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject('Tu navegador no soporta geolocalización.');
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const payload = {
              numero_personal,
              lat: latitude,
              lon: longitude,
              ...(club?.slug ? { club: club.slug } : {}),
              ...(club?.id ? { club_id: club.id } : {}),
              plan: planNormalizado,
            };

            const response = await fetch(`${apiUrl}/publico/marcar-ubicacion`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });

            const data = await response.json().catch(() => ({}));
            if (response.ok) {
              resolve(data);
            } else {
              reject(data.error || data.mensaje || 'No se pudo registrar la asistencia.');
            }
          } catch {
            reject('Error de conexión con el servidor.');
          }
        },
        () => reject('Debes permitir el acceso a tu ubicación.')
      );
    });
  };

  return { marcarAsistencia };
};

export default useAsistenciaPublica;
export { useAsistenciaPublica };