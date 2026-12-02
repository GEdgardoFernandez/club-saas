import { useState, useEffect } from 'react';

const useModalNuevoProfesor = () => {
    const [modalAbiertoProfesor, setModalAbiertoProfesor] = useState(false);
    const [disciplinas, setDisciplinas] = useState([]);

    const BASE_URL = 'https://sistemacodeba-production.up.railway.app/';
    const cargarDisciplinas = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${BASE_URL}/disciplinas`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                setDisciplinas(data);
            } else {
                console.error("❌ Error al cargar disciplinas. Status:", response.status);
            }
        } catch (error) {
            console.error("❌ Error de red al cargar disciplinas:", error);
        }
    };

    const guardarProfesor = async (datos) => {
        // La ruta completa resultante es: /profesores/admin/profesores
        const URL_GUARDAR = `${BASE_URL}/profesores/`;

        console.log("🚀 Hook: Enviando POST a:", URL_GUARDAR);
        console.log("2. Hook - Recibiendo datos en el hook:", datos);

        try {
            const token = localStorage.getItem('token');
            const response = await fetch('https://sistemacodeba-production.up.railway.app/profesores/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(datos)
            });

            const result = await response.json();
            console.log("3. Hook - Respuesta del servidor:", result);

            if (!response.ok) {
                console.error("❌ Respuesta del servidor (Error):", result);
                return false;
            }

            console.log("✅ Respuesta del servidor (Éxito):", result);
            return true;
        } catch (error) {
            console.error("❌ Error capturado en guardarProfesor:", error);
            console.log("3. Hook - Error capturado:", error);
            return false;
        }
    };

    useEffect(() => {
        if (modalAbiertoProfesor) cargarDisciplinas();
    }, [modalAbiertoProfesor]);

    return { modalAbiertoProfesor, setModalAbiertoProfesor, disciplinas, guardarProfesor };
};

export default useModalNuevoProfesor;