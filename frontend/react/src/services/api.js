const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export function getApiBaseUrl(club = null) {
  return (club?.apiUrl || club?.api_url || DEFAULT_API_URL).replace(/\/+$/, '');
}

export function getClubActivo() {
  try {
    const raw =
      localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function apiFetch(endpoint, options = {}) {
  const {
    club = getClubActivo(),
    body,
    headers: customHeaders = {},
    skipAuthRedirect = false,
    ...restOptions
  } = options;

  const baseUrl = getApiBaseUrl(club);
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  let path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (club?.slug && !path.includes('club=')) {
    const sep = path.includes('?') ? '&' : '?';
    path = `${path}${sep}club=${encodeURIComponent(club.slug)}`;
  }

  const headers = {
    ...(body && !(body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  };

  const response = await fetch(`${baseUrl}${path}`, {
    ...restOptions,
    headers,
    ...(body !== undefined
      ? { body: body instanceof FormData ? body : JSON.stringify(body) }
      : {}),
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && !skipAuthRedirect && typeof window !== 'undefined') {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    if (!window.location.pathname.includes('/login')) {
      window.location.href = '/login';
    }
  }

  if (
    response.status === 403 &&
    (data?.codigo === 'PLAN_INSUFICIENTE' ||
      data?.codigo === 'LIMITE_PLAN_ALCANZADO') &&
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(
      new CustomEvent('saas:plan-limit', {
        detail: {
          codigo: data.codigo,
          mensaje: data.error || 'Límite de plan alcanzado.',
        },
      })
    );
  }

  if (!response.ok) {
    const error = new Error(
      data?.error || data?.mensaje || `Error HTTP ${response.status}`
    );
    error.status = response.status;
    error.codigo = data?.codigo || null;
    error.data = data;
    throw error;
  }

  return data;
}