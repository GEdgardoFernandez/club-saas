
import React, { useState } from 'react';
import { useAsistenciaPublica } from '../../hooks/useAsistenciaPublica';
import styles from './AsistenciaClub.module.css';
const AsistenciaClub = () => {
    const [cod, setCod] = useState('');
    const { marcarAsistencia } = useAsistenciaPublica();

    const handleAction = async () => {
        try {
            const res = await marcarAsistencia(cod);
            alert("Éxito: " + res.mensaje);
        } catch (err) {
            alert("Error: " + err);
        }
    };

    return (
        <div className={styles.container}>
            <div className={styles.card}>
                <h2 className={styles.title}>Registro de Asistencia</h2>
                <input
                    className={styles.input}
                    value={cod}
                    onChange={(e) => setCod(e.target.value)}
                    placeholder="Tu número personal"
                />
                <button className={styles.button} onClick={handleAction}>
                    Marcar asistencia
                </button>
            </div>
        </div>
    );
};

export default AsistenciaClub;