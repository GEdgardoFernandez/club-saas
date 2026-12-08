import React, { useEffect } from 'react';
import styles from './CrearUsuario.module.css';
import { useCrearUsuario } from '../../hooks/useCrearUsuario';

const TEMA_MODAL_USUARIO = {
  colorPrimario: '#2563eb',
  colorSecundario: '#0f172a',
  logoUrl: '',
  nombre: '',
};

const ModalCrearUsuario = ({
  isOpen,
  onClose,
  onUsuarioCreado,
  club = {},
  plan = null,
  usuarioAEditar = null,
}) => {
  const {
    formData,
    loading,
    error,
    esAdmin,
    esEdicion,
    handleChange,
    handleSubmit,
  } = useCrearUsuario(onUsuarioCreado, onClose, isOpen, {
    club,
    plan,
    usuarioAEditar,
  });

  useEffect(() => {
    if (!isOpen || !esAdmin || loading) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, esAdmin, loading, onClose]);

  if (!isOpen || !esAdmin) return null;

  const colorPrimario =
    club.colorPrimario || club.color_primario || TEMA_MODAL_USUARIO.colorPrimario;
  const colorSecundario =
    club.colorSecundario || club.color_secundario || TEMA_MODAL_USUARIO.colorSecundario;
  const logoClub = club.logoUrl || club.logo_url || TEMA_MODAL_USUARIO.logoUrl;
  const nombreClub = club.nombre || TEMA_MODAL_USUARIO.nombre;

  const estiloTema = {
    '--user-modal-primary': colorPrimario,
    '--user-modal-secondary': colorSecundario,
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget && !loading) {
      onClose?.();
    }
  };

  return (
    <div
      className={styles.overlay}
      style={estiloTema}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label={esEdicion ? 'Editar Usuario' : 'Alta de Nuevo Usuario'}
    >
      <div className={styles.modalContainer}>
        <div className={styles.topAccent} />

        <div className={styles.modalHeader}>
          <div className={styles.headerContent}>
            {nombreClub || logoClub ? (
              <div className={styles.clubTag}>
                {logoClub ? (
                  <img src={logoClub} alt="" className={styles.clubLogo} />
                ) : null}
                <span>{nombreClub || 'Institución'}</span>
              </div>
            ) : null}

            <h3>{esEdicion ? 'Editar Operador' : 'Alta de Nuevo Usuario'}</h3>
            <p>
              {esEdicion
                ? 'Modificá permisos, credenciales o estado de acceso'
                : 'Asignación de credenciales para personal del club'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={styles.btnCloseTop}
            disabled={loading}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.userForm}>
          {error && (
            <div role="alert" style={{ color: '#dc2626', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
              {error}
            </div>
          )}

          <div className={styles.formGroup}>
            <label htmlFor="usuario-nombre">Nombre Completo</label>
            <input
              id="usuario-nombre"
              type="text"
              name="nombre"
              required
              value={formData.nombre}
              onChange={handleChange}
              placeholder="Ej: Carlos Tevez"
              disabled={loading}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="usuario-email">Correo Electrónico (Email)</label>
            <input
              id="usuario-email"
              type="email"
              name="email"
              required
              value={formData.email}
              onChange={handleChange}
              placeholder="correo@club.com"
              disabled={loading}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="usuario-password">
              {esEdicion ? 'Nueva Contraseña (opcional)' : 'Contraseña Inicial'}
            </label>
            <input
              id="usuario-password"
              type="password"
              name="password"
              required={!esEdicion}
              value={formData.password}
              onChange={handleChange}
              placeholder={
                esEdicion
                  ? 'Dejar vacío para mantener la actual'
                  : 'Mínimo 6 caracteres'
              }
              disabled={loading}
            />
          </div>

          <div className={styles.row}>
            <div className={styles.formGroup}>
              <label htmlFor="usuario-rol">Rol del Sistema</label>
              <select
                id="usuario-rol"
                name="rol"
                value={formData.rol}
                onChange={handleChange}
                disabled={loading}
              >
                <option value="recepcionista">Recepcionista (Limitado)</option>
                <option value="admin">Administrador (Acceso Total)</option>
              </select>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="usuario-fecha">Fecha de Registro</label>
              <input
                id="usuario-fecha"
                type="date"
                name="created_at"
                readOnly
                value={formData.created_at}
                className={styles.readOnlyInput}
              />
            </div>
          </div>

          <div className={styles.checkboxGroup}>
            <label className={styles.switchLabel}>
              <input
                type="checkbox"
                name="activo"
                role="switch"
                aria-checked={Boolean(formData.activo)}
                checked={Boolean(formData.activo)}
                onChange={handleChange}
                disabled={loading}
              />
              <span className={styles.slider} />
            </label>
            <span className={styles.checkboxText}>
              {formData.activo
                ? 'Cuenta Activa (Permite iniciar sesión)'
                : 'Cuenta Suspendida'}
            </span>
          </div>

          <div className={styles.modalFooter}>
            <button
              type="button"
              onClick={onClose}
              className={styles.btnCancel}
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.btnSubmit}
              disabled={loading}
            >
              {loading ? 'Guardando...' : esEdicion ? 'Guardar Cambios' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModalCrearUsuario;