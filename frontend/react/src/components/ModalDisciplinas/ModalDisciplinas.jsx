import { useState, useEffect } from 'react';
import styles from './ModalDisciplinas.module.css';

export default function ModalDisciplinas({ isOpen, onClose }) {
  const [disciplinas, setDisciplinas] = useState([]);
  const [editando, setEditando] = useState({});
  const [guardando, setGuardando] = useState(null);

  useEffect(() => {
    if (isOpen) {
      fetch(import.meta.env.VITE_API_URL + '/disciplinas', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      })
        .then(r => r.json())
        .then(data => {
          setDisciplinas(data);
          const montos = {};
          data.forEach(d => { montos[d.id] = d.monto; });
          setEditando(montos);
        });
    }
  }, [isOpen]);

  const handleGuardar = async (id) => {
    setGuardando(id);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/disciplinas/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ monto: parseFloat(editando[id]) })
      });
      if (!res.ok) throw new Error();
      alert('✅ Precio actualizado correctamente');
    } catch {
      alert('❌ Error al actualizar el precio');
    }
    setGuardando(null);
  };

  if (!isOpen) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.container}>

        <div className={styles.header}>
          <div>
            <h3>Gestión de Precios por Disciplina</h3>
            <p className={styles.sub}>Solo los administradores pueden modificar estos valores</p>
          </div>
          <button onClick={onClose} className={styles.closeButton}>✕</button>
        </div>

        <div className={styles.body}>
          <table className={styles.tabla}>
            <thead>
              <tr>
                <th>Disciplina</th>
                <th>Rama</th>
                <th>Categoría / Plan</th>
                <th>Precio mensual</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {disciplinas.map(d => (
                <tr key={d.id}>
                  <td>{d.nombre}</td>
                  <td>{d.rama || '—'}</td>
                  <td>{d.categoria || d.plan || '—'}</td>
                  <td>
                    <div className={styles.inputGroup}>
                      <span>$</span>
                      <input
                        type="number"
                        value={editando[d.id] ?? ''}
                        onChange={(e) => setEditando(prev => ({
                          ...prev,
                          [d.id]: e.target.value
                        }))}
                        className={styles.inputMonto}
                      />
                    </div>
                  </td>
                  <td>
                    <button
                      className={styles.btnGuardar}
                      onClick={() => handleGuardar(d.id)}
                      disabled={guardando === d.id}
                    >
                      {guardando === d.id ? 'Guardando...' : 'Guardar'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.footer}>
          <button onClick={onClose} className={styles.btnCerrar}>Cerrar</button>
        </div>

      </div>
    </div>
  );
}