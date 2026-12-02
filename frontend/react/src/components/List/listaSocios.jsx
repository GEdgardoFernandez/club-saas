import { useState } from 'react'; 
import styles from './listaSocios.module.css';
import ModificarSocio from '../ModalModificarSocio/ModalModificarSocio'; 
import CardSocio from '../cardSocio/cardSocio';
import ModalConfirmarEliminar from '../ModalConfirmarEliminar/ModalConfirmarEliminar';

// Formatea el nombre visible del club (solo visual)
function formatearClub(club) {
  const c = (club || '').toLowerCase();
  const normalizado = c === 'codeva' ? 'codeba' : c;
  const mapa = {
    codeba: 'CODEBA',
    unap: 'UNAV',
  };
  if (!club) return 'Sin club';
  return mapa[normalizado] || club;
}

// Normaliza la disciplina (misma lógica que en el panel de filtros)
function normalizarDisciplina(disciplina) {
  if (!disciplina) return null;
  const sinAcentos = disciplina
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (sinAcentos === 'voley') return 'Vóley';
  if (sinAcentos === 'gimnasio') return 'Gimnasio';
  if (sinAcentos === 'newcom') return 'Newcom';
  if (sinAcentos === 'ninguno' || sinAcentos === '') return null;
  return disciplina;
}

// 🌟 SOLUCIÓN: Añadimos `= []` por defecto por si 'socios' llega indefinido
export default function ListaSocios({ socios = [], onEliminarSocio }) {
  const [socioAEditar, setSocioAEditar] = useState(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [socioSeleccionado, setSocioSeleccionado] = useState(null);

  // Estado para el modal de confirmación de eliminar
  const [socioAEliminar, setSocioAEliminar] = useState(null);
  const [eliminando, setEliminando] = useState(false);

  const handleRefrescarDatos = () => {
    window.location.reload();
  };

  const manejarClickNombre = (socio) => {
    setSocioSeleccionado(socio); 
    setModalAbierto(true);       
  };

  const confirmarEliminar = async () => {
    if (!socioAEliminar || !onEliminarSocio) return;
    setEliminando(true);
    const resultado = await onEliminarSocio(socioAEliminar.id);
    setEliminando(false);

    if (resultado?.exito) {
      setSocioAEliminar(null);
    } else {
      alert(`❌ No se pudo eliminar: ${resultado?.error || 'Error desconocido'}`);
    }
  };

  return (
    <div className={styles.contenedorTabla}>
      <h3 className={styles.titulo}>Todos los socios</h3>

      <table className={styles.tabla}>
        <thead>
          <tr className={styles.encabezado}>
            <th>Nombre y Apellido</th>
            <th>DNI / Ingreso</th>
            <th>Club</th>
            <th>Disciplina</th>
            <th>Phone Number</th>
            <th>Email</th>
            <th>Estado</th>
            <th className={styles.colAccion}>Modificar</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {/* 🌟 SOLUCIÓN: Agregamos el signo '?' para asegurar que no rompa si aún no hay datos */}
          {socios?.map((socio) => {
            // 🌟 CORREGIDO: Normalizamos el texto del estado para evitar fallas de tipeo
            const estadoActual = (socio.estado_dinamico || socio.estado || '').toUpperCase();
            
            // Evaluamos con un OR (||) si califica como cuota al día
            const cuotaAlDia = estadoActual === 'HABILITADO' || estadoActual === 'AL DIA' || estadoActual === 'AL DÍA';

            // 🌟 CONDICIÓN ABSOLUTA: Cuota paga Y ambos aptos aprobados (booleanos puros)
            const todoEnRegla = cuotaAlDia && socio.apto_medico && socio.apto_comportamiento;

            return (
              <tr key={socio.id} className={styles.fila}>
                <td className={styles.nombre}>
                  <strong>{socio.nombre_apellido || 'Sin Nombre'}</strong>
                </td>
                
                <td>{socio.dni}</td>

                <td>
                  <span className={styles.clubBadge}>{formatearClub(socio.club)}</span>
                </td>

                <td>{normalizarDisciplina(socio.disciplina) || 'Sin disciplina'}</td>

                <td>{socio.telefono || socio.phone_number || 'Sin Teléfono'}</td>
                
                {/* 🌟 TIP: Corregido para que lea 'mail' o 'email' correctamente */}
                <td>{socio.mail || socio.email || 'No registrado'}</td>
                
                {/* Muestra dinámicamente el estado real del semáforo */}
                <td style={{ fontWeight: '600', color: todoEnRegla ? '#2ecc71' : '#e74c3c' }}>
                  {todoEnRegla ? 'Al día' : 'Incompleto / Vencido'}
                </td>

                {/* Botón Modificar */}
                <td className={styles.colAccion}>
                  <button
                    className={`${styles.btnModificar} ${todoEnRegla ? styles.btnAlDia : styles.btnVencido}`}
                    onClick={() => setSocioAEditar(socio)}
                  >
                    Modificar
                  </button>
                </td>

                {/* Botones Ver + Eliminar */}
                <td>
                  <div className={styles.accionesCelda}>
                    <button
                      className={`${styles.btnModificar} ${todoEnRegla ? styles.btnAlDia : styles.btnVencido}`}
                      onClick={() => manejarClickNombre(socio)}
                    >
                      Ver
                    </button>
                    <button
                      className={styles.btnEliminarFila}
                      onClick={() => setSocioAEliminar(socio)}
                      title="Eliminar socio"
                    >
                      🗑️
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* 🌟 SOLUCIÓN: También protegemos la lectura del length */}
      {(socios?.length === 0 || !socios) && (
        <p className={styles.sinDatos}>
          No se encontraron socios con los filtros aplicados.
        </p>
      )}

      {socioAEditar && (
        <ModificarSocio
          socio={socioAEditar}
          onClose={() => setSocioAEditar(null)} 
          onSocioActualizado={handleRefrescarDatos}
        />
      )}
      
      <CardSocio 
        isOpen={modalAbierto} 
        onClose={() => setModalAbierto(false)} 
        socio={socioSeleccionado} 
      />

      <ModalConfirmarEliminar
        socio={socioAEliminar}
        eliminando={eliminando}
        onCancelar={() => setSocioAEliminar(null)}
        onConfirmar={confirmarEliminar}
      />
    </div>
  );
}