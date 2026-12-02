import React, { useState } from 'react';
import styles from './ModalCrearProfesor.module.css';

const ModalCrearProfesor = ({ onClose, onGuardar, disciplinas }) => {
    const [formData, setFormData] = useState({
        nombre_apellido: '',
        numero_personal: '',
        dni: '',
        disciplina_id: ''
    });
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState(null); // Nuevo estado para errores

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null); // Limpiar errores previos al intentar guardar

        if (!formData.disciplina_id) {
            setError("Por favor, selecciona una disciplina válida.");
            return;
        }

        setCargando(true);

        const dataToSend = {
            ...formData,
            disciplina_id: parseInt(formData.disciplina_id, 10)
        };
        
        console.log("📤 Enviando a API:", dataToSend);
        
        // Ejecutamos la función. Esperamos que el hook ahora retorne un objeto con { exito, mensaje }
        // o que capturemos el mensaje si la lógica de tu hook lo permite.
        const resultado = await onGuardar(dataToSend);
        
        setCargando(false);

        if (resultado?.exito) {
            onClose();
        } else {
            // Mostramos el error devuelto por la API o uno genérico
            setError(resultado?.mensaje || "Hubo un error al guardar el profesor. Intenta nuevamente.");
        }
    };

    return (
        <div className={styles.overlay}>
            <div className={styles.modal}>
                <h2>Nuevo Profesor</h2>
                
                {/* Visualización de errores */}
                {error && <div className={styles.errorMessage} style={{color: 'red', marginBottom: '10px'}}>{error}</div>}
                
                <form onSubmit={handleSubmit}>
                    <input
                        placeholder="Nombre y Apellido"
                        value={formData.nombre_apellido}
                        onChange={(e) => setFormData({ ...formData, nombre_apellido: e.target.value })}
                        required
                    />
                    <input
                        placeholder="Número Personal"
                        value={formData.numero_personal}
                        onChange={(e) => setFormData({ ...formData, numero_personal: e.target.value })}
                        required
                    />
                    <input
                        placeholder="DNI"
                        value={formData.dni}
                        onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                        required
                    />

                    <select
                        onChange={(e) => setFormData({ ...formData, disciplina_id: e.target.value })}
                        required
                        value={formData.disciplina_id}
                    >
                        <option value="">Seleccione una disciplina</option>
                        {disciplinas && disciplinas.map((d) => (
                            <option key={d.id} value={d.id}>
                                {d.nombre}
                            </option>
                        ))}
                    </select>

                    <div className={styles.buttons}>
                        <button type="button" onClick={onClose} disabled={cargando}>Cancelar</button>
                        <button type="submit" disabled={cargando}>
                            {cargando ? "Guardando..." : "Guardar"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ModalCrearProfesor;