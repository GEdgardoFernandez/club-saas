import React, { useState, useRef, useCallback } from 'react';
import Webcam from 'react-webcam';
import styles from "./modalModificarSocio.module.css";
import { useModalModificarSocio } from '../../hooks/useModalModificarSocio'; 

export default function ModalModificarSocio({ socio, onClose, onSocioActualizado }) {
    const {
        nombre,
        setNombre,
        apellido,
        setApellido,
        dni,
        setDni,
        email,
        setEmail,
        telefono,
        setTelefono,
        categoria,
        setCategoria,
        foto,
        setFoto,
        estado,
        setEstado,
        medioPago,
        setMedioPago,
        aptoMedico,
        setAptoMedico,
        aptoComportamiento,
        setAptoComportamiento,
        enviando,
        handleGuardar,
        // 🌟 NUEVO
        club,
        setClub,
        disciplina,
        handleCambiarDisciplina,
        rama,
        handleCambiarRama,
        disciplinaId,
        setDisciplinaId,
        opcionesVoleyFiltradas,
        opcionesNewcom,
        opcionesGimnasio
    } = useModalModificarSocio({ socio, onClose, onSocioActualizado });

    // Estados locales para la webcam y archivos adjuntos
    const webcamRef = useRef(null);
    const [camaraEncendida, setCamaraEncendida] = useState(false);

    // 📸 Capturar desde la Webcam en vivo
    const capturarFoto = useCallback((e) => {
        e.preventDefault();
        if (webcamRef.current) {
            const imagenBase64 = webcamRef.current.getScreenshot();
            if (imagenBase64) {
                setFoto(imagenBase64);
                setCamaraEncendida(false);
            }
        }
    }, [webcamRef, setFoto]);

    // 📁 Adjuntar imagen existente desde archivos de la PC
    const handleArchivoAdjunto = (e) => {
        const archivo = e.target.files[0];
        if (archivo) {
            const lector = new FileReader();
            lector.onloadend = () => {
                setFoto(lector.result);
            };
            lector.readAsDataURL(archivo);
        }
    };

    const descartarFoto = (e) => {
        e.preventDefault();
        setFoto('');
        setCamaraEncendida(true);
    };

    if (!socio) return null;

    return (
        <div className={styles.backdrop} onClick={onClose}>
            <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>

                <h3 className={styles.title}>Modificación Completa de Socio</h3>
                <p className={styles.subtitle}>
                    Corrección de Carga Masiva / Datos en Papel (DNI actual: {socio.dni})
                </p>

                <div className={styles.formScrollContainer}>

                    {/* DATOS PERSONALES */}
                    <div className={styles.formGroup}>
                        <label>Nombre(s)</label>
                        <input 
                            type="text"
                            className={styles.textInput}
                            value={nombre}
                            onChange={(e) => setNombre(e.target.value)}
                            placeholder="Ingrese nombre"
                        />
                    </div>

                    <div className={styles.formGroup}>
                        <label>Apellido(s)</label>
                        <input 
                            type="text"
                            className={styles.textInput}
                            value={apellido}
                            onChange={(e) => setApellido(e.target.value)}
                            placeholder="Ingrese apellido"
                        />
                    </div>

                    <div className={styles.formGroup}>
                        <label>DNI</label>
                        <input 
                            type="text"
                            className={styles.textInput}
                            value={dni}
                            onChange={(e) => setDni(e.target.value.replace(/[^0-9]/g, ''))}
                            placeholder="Número de DNI"
                        />
                    </div>

                    <div className={styles.formGroup}>
                        <label>Correo Electrónico</label>
                        <input 
                            type="email"
                            className={styles.textInput}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="correo@ejemplo.com"
                        />
                    </div>

                    <div className={styles.formGroup}>
                        <label>Teléfono / Celular</label>
                        <input 
                            type="text"
                            className={styles.textInput}
                            value={telefono}
                            onChange={(e) => setTelefono(e.target.value)}
                            placeholder="Ej: 2645123456"
                        />
                    </div>

                    {/* 🌟 NUEVO: Club */}
                    <div className={styles.formGroup}>
                        <label>Club</label>
                        <select
                            className={styles.selectInput}
                            value={club}
                            onChange={(e) => setClub(e.target.value)}
                        >
                            <option value="codeba">CODEBA</option>
                            <option value="unap">UNAV</option>
                        </select>
                    </div>

                    {/* 🌟 NUEVO: Disciplina */}
                    <div className={styles.formGroup}>
                        <label>Disciplina</label>
                        <select
                            className={styles.selectInput}
                            value={disciplina}
                            onChange={(e) => handleCambiarDisciplina(e.target.value)}
                        >
                            <option value="">-- Sin disciplina --</option>
                            <option value="Vóley">Vóley</option>
                            <option value="Newcom">Newcom</option>
                            <option value="Gimnasio">Gimnasio</option>
                        </select>
                    </div>

                    {/* 🌟 NUEVO: si es Vóley, permite elegir Rama + Categoría */}
                    {disciplina === 'Vóley' && (
                        <>
                            <div className={styles.formGroup}>
                                <label>Rama</label>
                                <select
                                    className={styles.selectInput}
                                    value={rama}
                                    onChange={(e) => handleCambiarRama(e.target.value)}
                                >
                                    <option value="Masculino">Masculino</option>
                                    <option value="Femenino">Femenino</option>
                                </select>
                            </div>
                            <div className={styles.formGroup}>
                                <label>Categoría Vóley</label>
                                <select
                                    className={styles.selectInput}
                                    value={disciplinaId}
                                    onChange={(e) => setDisciplinaId(Number(e.target.value))}
                                >
                                    <option value="">-- Seleccionar Categoría --</option>
                                    {opcionesVoleyFiltradas.map(d => (
                                        <option key={d.id} value={d.id}>{d.categoria} (${d.monto})</option>
                                    ))}
                                </select>
                            </div>
                        </>
                    )}

                    {/* 🌟 NUEVO: si es Newcom, permite elegir la variante */}
                    {disciplina === 'Newcom' && (
                        <div className={styles.formGroup}>
                            <label>Categoría Newcom</label>
                            <select
                                className={styles.selectInput}
                                value={disciplinaId}
                                onChange={(e) => setDisciplinaId(Number(e.target.value))}
                            >
                                <option value="">-- Seleccionar Opción --</option>
                                {opcionesNewcom.map(d => (
                                    <option key={d.id} value={d.id}>{d.categoria} (${d.monto})</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* 🌟 NUEVO: si es Gimnasio, permite elegir el plan */}
                    {disciplina === 'Gimnasio' && (
                        <div className={styles.formGroup}>
                            <label>Plan Gimnasio</label>
                            <select
                                className={styles.selectInput}
                                value={disciplinaId}
                                onChange={(e) => setDisciplinaId(Number(e.target.value))}
                            >
                                <option value="">-- Seleccionar Plan --</option>
                                {opcionesGimnasio.map(d => (
                                    <option key={d.id} value={d.id}>{d.plan} (${d.monto})</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className={styles.formGroup}>
                        <label>Categoría</label>
                        <select
                            className={styles.selectInput}
                            value={categoria}
                            onChange={(e) => setCategoria(e.target.value)}
                        >
                            <option value="GENERAL">General / Activo</option>
                            <option value="CADETE">Cadete</option>
                            <option value="VITALICIO">Vitalicio</option>
                            <option value="MENOR">Menor</option>
                        </select>
                    </div>

                    {/* 🌟 GESTIÓN DE FOTO: WEBCAM + ADJUNTAR ARCHIVO */}
                    <div className={styles.formGroup}>
                        <label>Fotografía de Identidad para Carnet</label>
                        
                        <div style={{ marginTop: '8px', border: '1px dashed #ccc', padding: '12px', borderRadius: '6px', textAlign: 'center', background: '#fafafa' }}>
                            
                            {camaraEncendida && !foto && (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                    <Webcam
                                        audio={false}
                                        ref={webcamRef}
                                        screenshotFormat="image/jpeg"
                                        videoConstraints={{ width: 300, height: 300, facingMode: "user" }}
                                        style={{ width: '100%', maxWidth: '280px', borderRadius: '4px' }}
                                    />
                                    <button 
                                        type="button" 
                                        onClick={capturarFoto} 
                                        style={{ padding: '8px 16px', background: '#28a745', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                                    >
                                        📸 Capturar Fotografía
                                    </button>
                                </div>
                            )}

                            {foto && (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                    <img 
                                        src={foto} 
                                        alt="Previsualización carnet" 
                                        style={{ width: '100px', height: '100px', objectFit: 'cover', borderRadius: '50%', border: '2px solid #ddd' }} 
                                    />
                                    <p style={{ fontSize: '13px', color: '#28a745', margin: '0' }}>✓ Fotografía cargada correctamente</p>
                                    <button 
                                        type="button" 
                                        onClick={descartarFoto} 
                                        style={{ padding: '6px 12px', background: '#dc3545', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                                    >
                                        🔄 Cambiar / Repetir Foto
                                    </button>
                                </div>
                            )}

                            {!camaraEncendida && !foto && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
                                    <div style={{ fontSize: '32px' }}>👤</div>
                                    <button 
                                        type="button" 
                                        onClick={() => setCamaraEncendida(true)} 
                                        style={{ padding: '8px 16px', background: '#007bff', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                                    >
                                        📷 Inicializar Webcam Externa
                                    </button>
                                    
                                    <label style={{ cursor: 'pointer', color: '#007bff', fontSize: '13px', textDecoration: 'underline' }}>
                                        📁 O adjuntar imagen desde la PC
                                        <input type="file" accept="image/*" onChange={handleArchivoAdjunto} style={{ display: 'none' }} />
                                    </label>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ESTADO DE CUOTA */}
                    <div className={styles.formGroup}>
                        <label>Estado de la Cuota</label>
                        <select
                            className={styles.selectInput}
                            value={estado}
                            onChange={(e) => setEstado(e.target.value)}
                        >
                            <option value="HABILITADO">Al día (Habilitado)</option>
                            <option value="DENEGADO">Cuota Vencida (Denegado)</option>
                        </select>
                    </div>

                    {/* MEDIO DE PAGO */}
                    <div className={styles.formGroup}>
                        <label>Medio de Pago</label>
                        <select
                            className={styles.selectInput}
                            value={medioPago}
                            onChange={(e) => setMedioPago(e.target.value)}
                        >
                            <option value="EFECTIVO">💵 Efectivo (Oficina)</option>
                            <option value="TRANSFERENCIA">📱 Transferencia Bancaria / Virtual</option>
                        </select>
                    </div>

                    {/* APTO MÉDICO */}
                    <div className={styles.formGroup}>
                        <label>Apto Médico</label>
                        <select
                            className={styles.selectInput}
                            value={aptoMedico ? "true" : "false"}
                            onChange={(e) => setAptoMedico(e.target.value === "true")}
                        >
                            <option value="false">❌ Pendiente</option>
                            <option value="true">✅ Presentado</option>
                        </select>
                    </div>

                    {/* APTO DE COMPORTAMIENTO / CONVIVENCIA */}
                    <div className={styles.formGroup}>
                        <label>Firma de Convivencia</label>
                        <select
                            className={styles.selectInput}
                            value={aptoComportamiento ? "true" : "false"}
                            onChange={(e) => setAptoComportamiento(e.target.value === "true")}
                        >
                            <option value="false">❌ Pendiente</option>
                            <option value="true">✅ Firmado</option>
                        </select>
                    </div>

                </div>

                {/* ACCIONES */}
                <div className={styles.actions}>
                    <button className={styles.btnCancelar} onClick={onClose} disabled={enviando}>
                        Cancelar
                    </button>
                    <button className={styles.btnGuardar} onClick={handleGuardar} disabled={enviando}>
                        {enviando ? 'Guardando...' : 'Confirmar Cambios Masivos'}
                    </button>
                </div>

            </div>
        </div>
    );
}