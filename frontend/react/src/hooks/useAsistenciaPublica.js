const useAsistenciaPublica = () => {
    const marcarAsistencia = async (numero_personal) => {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject("Tu navegador no soporta geolocalización");
                return;
            }

            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const { latitude, longitude } = position.coords;
                    try {
                        const response = await fetch(`${import.meta.env.VITE_API_URL}/publico/marcar-ubicacion`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ numero_personal, lat: latitude, lon: longitude })
                        });
                        const data = await response.json();
                        response.ok ? resolve(data) : reject(data.error);
                    } catch (err) {
                        reject("Error de conexión con el servidor");
                    }
                },
                (err) => reject("Debes permitir el acceso a tu ubicación")
            );
        });
    };

    return { marcarAsistencia };
};

export default useAsistenciaPublica;
export { useAsistenciaPublica };