import React, { useState, useRef, useCallback } from 'react';
import Webcam from 'react-webcam'; // 🌟 Importamos el componente nativo de la webcam
import styles from './ModalNuevoSocio.module.css';
import useModalNuevoSocio from '../../hooks/useModalNuevoSocio'; 

const ModalNuevoSocio = ({ isOpen, onClose, onSocioCreado }) => {
  // ── 1. Consumimos los nuevos métodos del Hook actualizado ──
  const { 
    formData, 
    loading, 
    esAdmin, 
    handleChange, 
    setFotoWebcam, // 🌟 Consumimos la función inyectora de Base64
    handleSubmit,
    opcionesGimnasio,
    opcionesNewcom,
    opcionesVoleyFiltradas
  } = useModalNuevoSocio(onSocioCreado, onClose, isOpen);

  // Estados locales independientes para controlar la interfaz de la webcam
  const webcamRef = useRef(null);
  const [camaraEncendida, setCamaraEncendida] = useState(false);

  // Capturar frame actual de la webcam en formato string Base64
  const capturarFoto = useCallback((e) => {
    e.preventDefault(); // Evitamos cualquier submit accidental del formulario
    if (webcamRef.current) {
      const imagenBase64 = webcamRef.current.getScreenshot();
      if (imagenBase64) {
        setFotoWebcam(imagenBase64); // Se inyecta directo en formData.foto_url
        setCamaraEncendida(false);   // Apagamos el lente
      }
    }
  }, [webcamRef, setFotoWebcam]);

  const descartarFoto = (e) => {
    e.preventDefault();
    setFotoWebcam(''); // Limpiamos la propiedad del hook
    setCamaraEncendida(true); // Reabrimos la cámara al toque
  };

  // Si el modal está cerrado, no renderiza absolutamente nada
  if (!isOpen) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.container}>
        
        {/* Header */}
        <div className={styles.header}>
          <div>
            <h3>Ficha de Inscripción Oficial</h3>
            <p className={styles.sub}>Campos obligatorios marcados con (*)</p>
          </div>
          <button onClick={onClose} className={styles.closeButton} disabled={loading}>✕</button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.body}>
            
            {/* Fila 1: Nombre y DNI */}
            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label>Nombre y Apellido *</label>
                <input 
                  type="text" name="nombre" value={formData.nombre} 
                  onChange={handleChange} required placeholder="Ej: Ana García"
                />
              </div>
              <div className={styles.formGroup}>
                <label>DNI / Documento *</label>
                <input 
                  type="text" name="dni" value={formData.dni} 
                  onChange={handleChange} required placeholder="Ej: 35123456"
                />
              </div>
            </div>

            {/* Fila 2: Nº Socio y Fecha Nacimiento */}
            {/* Fila 2: Fecha Nacimiento (sola, ya no hace falta el número de socio) */}
            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label>Fecha de Nacimiento *</label>
                <input 
                  type="date" name="fecha_nacimiento" value={formData.fecha_nacimiento} 
                  onChange={handleChange} required
                />
              </div>
            </div>

            {/* Fila 3: Contactos */}
            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label>Email</label>
                <input 
                  type="email" name="email" value={formData.email} 
                  onChange={handleChange} placeholder="correo@ejemplo.com"
                />
              </div>
              <div className={styles.formGroup}>
                <label>Teléfono</label>
                <input 
                  type="text" name="telefono" value={formData.telefono} 
                  onChange={handleChange} placeholder="264xxxxxxx"
                />
              </div>
            </div>

            {/* Fila 4: Club y Disciplina Principal */}
            <div className={styles.row}>
              <div className={styles.clubYDisc}>
                <div className={styles.formGroup}>
                  <label>Club *</label>
                  <select name="club" value={formData.club} onChange={handleChange}>
                    <option value="codeba">CODEBA</option>
                    <option value="unap">UNAP</option>
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label>Disciplina / Deporte *</label>
                  <select 
                    name="disciplina" 
                    value={formData.disciplina} 
                    onChange={handleChange} 
                    required
                  >
                    <option value="">-- Seleccionar Actividad --</option>
                    <option value="Vóley">Vóley</option>
                    <option value="Newcom">Newcom</option>
                    <option value="Gimnasio">Gimnasio</option>
                  </select>
                </div>
              </div>
            </div>

            {/* ── Fila 5: Configuración Específica según la Disciplina elegida ── */}
            {formData.disciplina === 'Vóley' && (
              <div className={styles.row}>
                <div className={styles.formGroup}>
                  <label>Rama *</label>
                  <select name="rama" value={formData.rama} onChange={handleChange} required>
                    <option value="">-- Seleccionar Rama --</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Femenino">Femenino</option>
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label>Categoría Vóley *</label>
                  <select 
                    name="disciplina_id" 
                    value={formData.disciplina_id} 
                    onChange={handleChange} 
                    required
                  >
                    <option value="">-- Seleccionar Categoría --</option>
                    {opcionesVoleyFiltradas.map(d => (
                      <option key={d.id} value={d.id}>{d.categoria} (${d.monto})</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {formData.disciplina === 'Newcom' && (
              <div className={styles.row}>
                <div className={styles.formGroup}>
                  <label>Categoría Newcom *</label>
                  <select 
                    name="disciplina_id" 
                    value={formData.disciplina_id} 
                    onChange={handleChange} 
                    required
                  >
                    <option value="">-- Seleccionar Opción --</option>
                    {opcionesNewcom.map(d => (
                      <option key={d.id} value={d.id}>{d.categoria} (${d.monto})</option>
                    ))}
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label>Rama / Restricción</label>
                  <input type="text" disabled placeholder="Mixto / Mayores Única" style={{ opacity: 0.6, backgroundColor: '#f5f5f5' }} />
                </div>
              </div>
            )}

            {formData.disciplina === 'Gimnasio' && (
              <div className={styles.row}>
                <div className={styles.formGroup}>
                  <label>Plan Gym Seleccionado *</label>
                  <select 
                    name="disciplina_id" 
                    value={formData.disciplina_id} 
                    onChange={handleChange} 
                    required
                  >
                    <option value="">-- Seleccionar Plan --</option>
                    {opcionesGimnasio.map(d => (
                      <option key={d.id} value={d.id}>{d.plan} (${d.monto})</option>
                    ))}
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label>Rama</label>
                  <input type="text" disabled placeholder="Mixto" style={{ opacity: 0.6, backgroundColor: '#f5f5f5' }} value={formData.rama} />
                </div>
                <div className={styles.formGroup}>
                  <label>Límite Automatizado</label>
                  <input 
                    type="text" 
                    disabled 
                    style={{ opacity: 0.6, backgroundColor: '#f5f5f5' }}
                    value={
                      formData.disciplina_id 
                        ? `${opcionesGimnasio.find(g => g.id === parseInt(formData.disciplina_id))?.limite_semanal || 'Ilimitado'} ingresos`
                        : "Seleccione un plan"
                    } 
                  />
                </div>
              </div>
            )}

            {/* Fila 6: Tipo de Socio */}
            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label>Tipo de Socio *</label>
                <select name="tipo_socio" value={formData.tipo_socio} onChange={handleChange}>
                  <option value="REGULAR">REGULAR</option>
                  {esAdmin && (
                    <>
                      <option value="STAFF">STAFF (Solo Admin)</option>
                      <option value="CORTESIA">CORTESÍA (Solo Admin)</option>
                    </>
                  )}
                </select>
              </div>
              <div className={styles.formGroup}></div>
            </div>

            {/* 🌟 Fila 7: SISTEMA INTEGRADO DE WEBCAM EN VIVO (Reemplaza al input anterior) */}
            <div className={styles.row}>
              <div className={styles.webcamSection}>
                <label className={styles.webcamLabel}>Fotografía de Identidad para Carnet</label>
                
                <div className={styles.webcamBox}>
                  {/* Vista 1: Cámara encendida transmitiendo */}
                  {camaraEncendida && !formData.foto_url && (
                    <div className={styles.webcamWrapper}>
                      <Webcam
                        audio={false}
                        ref={webcamRef}
                        screenshotFormat="image/jpeg"
                        videoConstraints={{ width: 400, height: 400, facingMode: "user" }}
                        className={styles.webcamElement}
                      />
                      <button type="button" onClick={capturarFoto} className={styles.btnCapture}>
                        📸 Capturar Fotografía
                      </button>
                    </div>
                  )}

                  {/* Vista 2: Miniatura circular de la foto ya capturada */}
                  {formData.foto_url && (
                    <div className={styles.previewWrapper}>
                      <img 
                        src={formData.foto_url} 
                        alt="Previsualización carnet" 
                        className={styles.avatarPreview} 
                      />
                      <div className={styles.previewControls}>
                        <p className={styles.successText}>✓ Imagen acoplada con éxito</p>
                        <button type="button" onClick={descartarFoto} className={styles.btnRecapture}>
                          🔄 Repetir captura
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Vista 3: Estado neutro con cámara apagada */}
                  {!camaraEncendida && !formData.foto_url && (
                    <div className={styles.neutralWrapper}>
                      <div className={styles.placeholderIcon}>👤</div>
                      <button type="button" onClick={() => setCamaraEncendida(true)} className={styles.btnStartCam}>
                        📷 Inicializar Webcam Externa
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Checkboxes de Documentación */}
            <div className={styles.requisitosSection}>
              <h4 className={styles.sectionTitle}>Documentación Requerida</h4>
              <div className={styles.checkboxGrid}>
                <label className={styles.checkboxLabel}>
                  <input 
                    type="checkbox" name="apto_medico" 
                    checked={formData.apto_medico} onChange={handleChange}
                  />
                  <span>Apto Médico Presentado</span>
                </label>
                <label className={styles.checkboxLabel}>
                  <input 
                    type="checkbox" name="apto_comportamiento" 
                    checked={formData.apto_comportamiento} onChange={handleChange}
                  />
                  <span>Firma Acuerdo Convivencia</span>
                </label>
              </div>
            </div>

          </div>

          {/* Footer */}
          <div className={styles.footer}>
            <button type="button" onClick={onClose} className={styles.btnCancel} disabled={loading}>
              Cancelar
            </button>
            <button type="submit" className={styles.btnSubmit} disabled={loading}>
              {loading ? 'Sincronizando DB...' : 'Guardar Ficha'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};

export default ModalNuevoSocio;