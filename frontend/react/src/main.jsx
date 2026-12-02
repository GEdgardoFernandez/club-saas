import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { AuthProvider } from './store/useAuthStore.jsx';
import './index.css';

function obtenerConfiguracionInicial() {
  try {
    const rawClub =
      window.localStorage.getItem('club_activo') ||
      window.localStorage.getItem('club');
    const club = rawClub ? JSON.parse(rawClub) : null;
    const plan =
      window.localStorage.getItem('plan') ||
      club?.plan ||
      club?.plan_nombre ||
      null;
    return { club, plan };
  } catch {
    return { club: null, plan: null };
  }
}

const { club, plan } = obtenerConfiguracionInicial();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider clubInicial={club} planInicial={plan}>
      <App />
    </AuthProvider>
  </React.StrictMode>
);