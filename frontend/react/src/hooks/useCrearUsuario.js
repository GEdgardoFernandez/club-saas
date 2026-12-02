import { useState, useEffect } from 'react';

export const useCrearUsuario = (onUsuarioCreado, onClose, isOpen) => {
  const token = localStorage.getItem('token');
  let rolUsuario = 'recepcionista';

  if (token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      rolUsuario = payload.role ? payload.role.toLowerCase().trim() : 'recepcionista';
    } catch (error) {
      console.error('Error en token:', error);
    }
  }

  const esAdmin = rolUsuario === 'admin' || rolUsuario === 'administrador';
  const obtenerFechaHoy = () => new Date().toISOString().split('T')[0];

  const estadoInicial = {
    nombre: '',
    email: '',
    password: '',
    rol: 'recepcionista',
    activo: true,
    created_at: obtenerFechaHoy()
  };

  const [formData, setFormData] = useState(estadoInicial);
  const [loading, setLoading] = useState(false);

  // 🔄 Limpiar el formulario de forma segura si el modal se cierra
  useEffect(() => {
    if (!isOpen) {
      setFormData(estadoInicial);
    }
  }, [isOpen]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!esAdmin) return alert('❌ No tenés permisos.');

    setLoading(true);
    try {
      const response = await fetch(import.meta.env.VITE_API_URL + '/usuarios', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) throw new Error('Error DB');

      const data = await response.json();
      alert('🚀 ¡Usuario creado con éxito!');
      
      if (onUsuarioCreado) onUsuarioCreado(data.usuario);
      onClose(); // 😎 Cierra el modal automáticamente tras guardar
    } catch (error) {
      console.error(error);
      alert('❌ Error al procesar el alta.');
    } finally {
      setLoading(false);
    }
  };

  return { formData, loading, esAdmin, handleChange, handleSubmit };
};