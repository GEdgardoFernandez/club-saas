import React from 'react';
import styles from './CrearUsuario.module.css';
import { useCrearUsuario } from '../../hooks/useCrearUsuario';
const ModalCrearUsuario = ({ isOpen, onClose, onUsuarioCreado }) => {
    const {
        formData,
        loading,
        esAdmin,
        handleChange,
        handleSubmit
    } = useCrearUsuario(onUsuarioCreado, onClose, isOpen);

    // 🔐 Doble bloqueo de seguridad (Por estado del modal y por Rol)
    if (!isOpen || !esAdmin) return null;

    return (
        <div className={styles.overlay}>
            <div className={styles.modalContainer}>

                {/* Encabezado */}
                <div className={styles.modalHeader}>
                    <div>
                        <h3>Alta de Nuevo Usuario</h3>
                        <p>Asignación de credenciales para personal del club</p>
                    </div>
                    <button onClick={onClose} className={styles.btnCloseTop} disabled={loading}>✕</button>
                </div>

                {/* Formulario */}
                <form onSubmit={handleSubmit} className={styles.userForm}>

                    <div className={styles.formGroup}>
                        <label>Nombre Completo</label>
                        <input
                            type="text" name="nombre" required value={formData.nombre}
                            onChange={handleChange} placeholder="Ej: Carlos Tevez" disabled={loading}
                        />
                    </div>

                    <div className={styles.formGroup}>
                        <label>Correo Electrónico (Email)</label>
                        <input
                            type="email" name="email" required value={formData.email}
                            onChange={handleChange} placeholder="correo@club.com" disabled={loading}
                        />
                    </div>

                    <div className={styles.formGroup}>
                        <label>Contraseña Inicial</label>
                        <input
                            type="password" name="password" required value={formData.password}
                            onChange={handleChange} placeholder="Mínimo 6 caracteres" disabled={loading}
                        />
                    </div>

                    <div className={styles.row}>
                        <div className={styles.formGroup}>
                            <label>Rol del Sistema</label>
                            <select name="rol" value={formData.rol} onChange={handleChange} disabled={loading}>
                                <option value="recepcionista">Recepcionista (Limitado)</option>
                                <option value="admin">Administrador (Acceso Total)</option>
                            </select>
                        </div>

                        <div className={styles.formGroup}>
                            <label>Fecha de Registro</label>
                            <input type="date" name="created_at" readOnly value={formData.created_at} className={styles.readOnlyInput} />
                        </div>
                    </div>

                    {/* Switch Booleano Activo */}
                    <div className={styles.checkboxGroup}>
                        <label className={styles.switchLabel}>
                            <input type="checkbox" name="activo" checked={formData.activo} onChange={handleChange} disabled={loading} />
                            <span className={styles.slider}></span>
                        </label>
                        <span className={styles.checkboxText}>
                            {formData.activo ? '🟢 Cuenta Activa (Permite Login)' : '🔴 Cuenta Suspendida'}
                        </span>
                    </div>

                    {/* Botonera Inferior */}
                    <div className={styles.modalFooter}>
                        <button type="button" onClick={onClose} className={styles.btnCancel} disabled={loading}>
                            Cancelar
                        </button>
                        <button type="submit" className={styles.btnSubmit} disabled={loading}>
                            {loading ? 'Guardando...' : 'Registrar'}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
};

export default ModalCrearUsuario;