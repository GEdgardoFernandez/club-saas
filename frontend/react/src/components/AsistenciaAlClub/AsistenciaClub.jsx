import React, { useState } from 'react';
import { useAsistenciaPublica } from '../../hooks/useAsistenciaPublica';
import styles from './AsistenciaClub.module.css';

const TEMA_POR_DEFECTO = {
    nombre: 'Registro de Asistencia',
    logoUrl: '',
    colorPrimario: '#16a34a',
    colorPrimarioHover: '#15803d',
    colorSecundario: '#0f172a',
    colorFondo: '#f1f5f9',
};

const obtenerIniciales = (nombre = '') => {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return 'CL';
    return partes.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
};

const AsistenciaClub = ({ club = {} }) => {
    const [cod, setCod] = useState('');
    const [estadoEnvio, setEstadoEnvio] = useState(null); // { tipo: 'ok' | 'error', texto: string }
    const [enviando, setEnviando] = useState(false);
    const { marcarAsistencia } = useAsistenciaPublica();

    const nombreClub = club.nombre || club.name || '';
    const logoUrl = club.logoUrl || club.logo_url || TEMA_POR_DEFECTO.logoUrl;
    const colorPrimario =
        club.colorPrimario || club.color_primario || TEMA_POR_DEFECTO.colorPrimario;
    const colorPrimarioHover =
        club.colorPrimarioHover || club.color_primario_hover || TEMA_POR_DEFECTO.colorPrimarioHover;
    const colorSecundario =
        club.colorSecundario || club.color_secundario || TEMA_POR_DEFECTO.colorSecundario;
    const colorFondo =
        club.colorFondo || club.color_fondo || TEMA_POR_DEFECTO.colorFondo;

    const estiloTema = {
        '--club-bg': colorFondo,
        '--club-primary': colorPrimario,
        '--club-primary-hover': colorPrimarioHover,
        '--club-secondary': colorSecundario,
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const codigoLimpio = cod.trim();

        if (!codigoLimpio) {
            setEstadoEnvio({ tipo: 'error', texto: 'Ingresá tu número personal para continuar.' });
            return;
        }

        setEnviando(true);
        setEstadoEnvio(null);

        try {
            const res = await marcarAsistencia(codigoLimpio);
            setEstadoEnvio({
                tipo: 'ok',
                texto: res?.mensaje || 'Asistencia registrada correctamente.',
            });
            setCod('');
        } catch (err) {
            const mensajeError =
                typeof err === 'string'
                    ? err
                    : err?.message || 'No se pudo registrar la asistencia.';
            setEstadoEnvio({ tipo: 'error', texto: mensajeError });
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className={styles.container} style={estiloTema}>
            <div className={styles.card}>
                <div className={styles.accentBar} />

                <div className={styles.header}>
                    {logoUrl ? (
                        <img
                            src={logoUrl}
                            alt={nombreClub ? `Logo de ${nombreClub}` : 'Logo del club'}
                            className={styles.logoImg}
                        />
                    ) : (
                        <div className={styles.logoFallback} aria-hidden="true">
                            {obtenerIniciales(nombreClub || 'Asistencia')}
                        </div>
                    )}

                    {nombreClub && <span className={styles.clubBadge}>{nombreClub}</span>}
                    <h2 className={styles.title}>Registro de Asistencia</h2>
                    <p className={styles.subtitle}>Ingresá tu número personal para fichar</p>
                </div>

                <form className={styles.form} onSubmit={handleSubmit}>
                    <label htmlFor="codigo-personal" className={styles.label}>
                        Número personal
                    </label>
                    <input
                        id="codigo-personal"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        className={styles.input}
                        value={cod}
                        onChange={(e) => setCod(e.target.value)}
                        placeholder="Ej: 1024"
                        disabled={enviando}
                    />

                    <button
                        type="submit"
                        className={styles.button}
                        disabled={enviando}
                    >
                        {enviando ? 'Registrando...' : 'Marcar asistencia'}
                    </button>
                </form>

                {estadoEnvio && (
                    <div
                        role="status"
                        className={`${styles.feedback} ${
                            estadoEnvio.tipo === 'ok' ? styles.feedbackOk : styles.feedbackError
                        }`}
                    >
                        {estadoEnvio.texto}
                    </div>
                )}
            </div>
        </div>
    );
};

export default AsistenciaClub;