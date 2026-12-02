import React, { useState } from 'react';
import styles from "./PanelUsuario.module.css";
import { usePanelUsuario } from '../../hooks/usePanelUsuario';
import ModalCrearUsuario from '../crearUsuario/CrearUsuario'; 
import codeba from '../../assets/codeba.png';
import logoCodeba from '../../assets/logoCodeba.ico';
const PanelUsuario = () => {
    const {
        nombreUsuario,
        rolUsuario,
        esAdmin,
        vistaActiva,
        menuAbierto,
        toggleMenu,
        cambiarVista,
        loading,
        listas,
        finanzas, // 👈 Traemos el nuevo estado dinámico de finanzas desde tu hook
        cerrarSesion,
        handleEliminar,
        cargarDatosAdmin
    } = usePanelUsuario();

    const [modalAbierto, setModalAbierto] = useState(false);

    const usuarioCreadoCallback = () => {
        if (typeof cargarDatosAdmin === 'function') {
            cargarDatosAdmin('usuarios');
        }
    };

    return (
        <div className={styles.layoutContainer}>

            {/* BARRA SUPERIOR (NAVBAR) */}
            <header className={styles.navbar}>
                <div className={styles.logoSection}>
                    <img src={logoCodeba} alt=""  style={{ width: '80px', height: '80px' }}/>
                    <h2> Club Sistema</h2>
                </div>

                <div className={styles.dropdownWrapper}>
                    <button onClick={toggleMenu} className={styles.dropdownTrigger}>
                        <div className={styles.avatarMini}>
                            {nombreUsuario.substring(0, 2).toUpperCase()}
                        </div>
                        <div className={styles.triggerInfo}>
                            <span className={styles.usernameText}>{nombreUsuario}</span>
                            <span className={styles.roleText}>{rolUsuario}</span>
                        </div>
                        <span className={styles.arrowIcon}>{menuAbierto ? '▲' : '▼'}</span>
                    </button>

                    {menuAbierto && (
                        <div className={styles.menuDropdown}>
                            <div className={styles.menuHeader}>
                                <p>Conectado como:</p>
                                <strong>{nombreUsuario}</strong>
                            </div>

                            <div className={styles.menuOptions}>
                                {esAdmin && (
                                    <>
                                        <button
                                            className={vistaActiva === 'finanzas' ? styles.optionActive : ''}
                                            onClick={() => cambiarVista('finanzas')}
                                        >
                                            📊 Finanzas del Club
                                        </button>
                                        <button
                                            className={vistaActiva === 'usuarios' ? styles.optionActive : ''}
                                            onClick={() => cambiarVista('usuarios')}
                                        >
                                            ⚙️ Gestionar Personal
                                        </button>
                                        <button
                                            className={vistaActiva === 'socios' ? styles.optionActive : ''}
                                            onClick={() => cambiarVista('socios')}
                                        >
                                            👥 Control de Socios
                                        </button>
                                    </>
                                )}
                            </div>

                            <div className={styles.menuFooter}>
                                <button onClick={cerrarSesion} className={styles.btnLogout}>
                                    🚪 Cerrar Sesión
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </header>

            {/* CUERPO CENTRAL DE TRABAJO */}
            <main className={styles.mainContent}>
                {loading && <div className={styles.loader}>Actualizando datos...</div>}

                {/* VISTA: GESTIÓN DE RECEPCIONISTAS */}
                {vistaActiva === 'usuarios' && esAdmin && (
                    <div className={styles.card}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3>Gestión de Personal de Recepción</h3>
                            <button
                                onClick={() => setModalAbierto(true)}
                                style={{ background: '#2563eb', color: 'white', border: 'none', padding: '10px 16px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}
                            >
                                ➕ Registrar Nuevo Personal
                            </button>
                        </div>

                        <ul className={styles.list}>
                            {listas.usuarios?.map(user => (
                                <li key={user.id}>
                                    <span>👤 <strong>{user.nombre}</strong> — Rol: {user.rol || 'recepcionista'}</span>
                                    <button onClick={() => handleEliminar('usuarios', user.id)} className={styles.btnDelete}>Eliminar</button>
                                </li>
                            ))}
                            {listas.usuarios?.length === 0 && <p style={{ color: '#64748b' }}>No hay usuarios registrados.</p>}
                        </ul>
                    </div>
                )}

                {/* VISTA: REMOCIÓN DE SOCIOS */}
                {vistaActiva === 'socios' && esAdmin && (
                    <div className={styles.card}>
                        <h3>Control y Auditoría de Socios</h3>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>Nº Socio</th>
                                    <th>Nombre completo</th>
                                    <th>DNI</th>
                                    <th>Acciones Críticas</th>
                                </tr>
                            </thead>
                            <tbody>
                                {listas.socios?.map(socio => (
                                    <tr key={socio.id}>
                                        <td><strong>{socio.numero_socio}</strong></td>
                                        <td>{socio.nombre_apellido}</td>
                                        <td>{socio.dni}</td>
                                        <td>
                                            <button onClick={() => handleEliminar('socios', socio.id)} className={styles.btnDelete}>Eliminar permanentemente</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </main>

            <ModalCrearUsuario
                isOpen={modalAbierto}
                onClose={() => setModalAbierto(false)}
                onUsuarioCreado={usuarioCreadoCallback}
            />

        </div>
    );
};

export default PanelUsuario;