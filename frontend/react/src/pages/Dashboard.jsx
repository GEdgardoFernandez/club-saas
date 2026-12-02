import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/navBar/navBar';
import ModalCobrarCuota from '../components/ModalCobrarCuota/ModalCobrarCuota';
import PanelUsuario from "../components/panelUsuario/panelUsuario";
export default function Dashboard() {
  const [modalCobrarAbierto, setModalCobrarAbierto] = useState(false);
  const [metricas, setMetricas] = useState(null);
  const [ingresos, setIngresos] = useState([]);
  const navigate = useNavigate();
  const token = localStorage.getItem('token');

  // ── Cargamos métricas y las actualizamos cada 30 segundos ──
  useEffect(() => {
    const cargarDatos = async () => {
      try {

        const [resTotal, resIngresos] = await Promise.all([
          fetch(import.meta.env.VITE_API_URL + '/finanzas/total', {
            headers: { 'Authorization': `Bearer ${token}` }
          }),
          fetch(import.meta.env.VITE_API_URL + '/ingresos/hoy', {
            headers: { 'Authorization': `Bearer ${token}` }
          })
        ]);
        const total = await resTotal.json();
        const hoy = await resIngresos.json();
        setMetricas(total);
        setIngresos(hoy.ingresos || []);
      } catch (err) {
        console.error('Error cargando dashboard:', err);
      }
    };

    cargarDatos();
    const intervalo = setInterval(cargarDatos, 10000); // cada 10 segundos
    return () => clearInterval(intervalo);
  }, []);

  const getIniciales = (nombre) => {
    if (!nombre) return '?';
    return nombre.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
  };
  console.log(ingresos);
  return (
    <div style={{ backgroundColor: '#f0f4f8', minHeight: '100vh' }}>
      <Navbar />
      <PanelUsuario />
      {/* Métricas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', padding: '20px 24px 0' }}>
        {[
          { label: 'Total socios', value: metricas?.total_socios ?? '...', color: '#0C3B6E' },
          { label: 'Al día', value: metricas?.habilitados ?? '...', color: '#16a34a' },
          { label: 'Con deuda', value: (metricas?.suspendidos ?? 0) + (metricas?.denegados ?? 0), color: '#dc2626' },
          { label: 'Ingresos hoy', value: ingresos.length, color: '#d97706' },
        ].map((m, i) => (
          <div key={i} style={{ background: '#fff', borderRadius: '10px', padding: '14px 16px', border: '0.5px solid #d1d9e6' }}>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '6px' }}>{m.label}</div>
            <div style={{ fontSize: '22px', fontWeight: '500', color: m.color }}>{m.value}</div>
          </div>
        ))}
      </div>

      {/* Contenido principal */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: '16px', padding: '16px 24px' }}>

        {/* Panel de cobro */}
        <div style={{ background: '#fff', borderRadius: '10px', border: '0.5px solid #d1d9e6', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '0.5px solid #e8edf4', background: '#f8fafc' }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: '#0C3B6E' }}>💵 Cobrar cuota</div>
          </div>
          <div style={{ padding: '40px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', minHeight: '300px' }}>
            <div style={{ fontSize: '48px' }}>💵</div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: '500', color: '#1e293b', marginBottom: '8px' }}>Registrar pago de cuota</div>
              <div style={{ fontSize: '13px', color: '#64748b' }}>Buscá al socio por DNI para registrar el pago</div>
            </div>
            <button
              onClick={() => setModalCobrarAbierto(true)}
              style={{
                backgroundColor: '#0C3B6E',
                color: '#fff',
                border: 'none',
                padding: '14px 32px',
                borderRadius: '10px',
                fontWeight: 'bold',
                cursor: 'pointer',
                fontSize: '15px',
                marginTop: '8px'
              }}
            >
              💵 Cobrar cuota
            </button>
          </div>
        </div>

        {/* Ingresos en vivo */}
        <div style={{ background: '#fff', borderRadius: '10px', border: '0.5px solid #d1d9e6', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '0.5px solid #e8edf4', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: '#0C3B6E' }}>🚪 Ingresos en vivo</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#16a34a' }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16a34a' }}></div>
              En vivo
            </div>
          </div>
          <div style={{ overflowY: 'auto', maxHeight: '400px' }}>
            {ingresos.length === 0 ? (
              <div style={{ padding: '30px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                Sin ingresos registrados hoy
              </div>
            ) : (
              ingresos.map((ingreso, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', borderBottom: '0.5px solid #f0f4f8' }}>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '50%', flexShrink: 0,
                    background: ingreso.resultado === 'permitido' ? '#E6F1FB' : '#fee2e2',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '11px', fontWeight: '500',
                    color: ingreso.resultado === 'permitido' ? '#0C447C' : '#991b1b'
                  }}>
                    {getIniciales(ingreso.nombre)}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '12px', fontWeight: '500', color: '#1e293b' }}>{ingreso.nombre}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {ingreso.resultado === 'permitido' ? `${ingreso.club || ''}` : ingreso.motivo}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                      {new Date(ingreso.fecha_hora).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: ingreso.resultado === 'permitido' ? '#16a34a' : '#dc2626' }}></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      <ModalCobrarCuota
        isOpen={modalCobrarAbierto}
        onClose={() => setModalCobrarAbierto(false)}
        onPagoRegistrado={() => { }}
      />
    </div>
  );
}