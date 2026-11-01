const defaultApiUrl = import.meta.env.PROD
  ? 'https://ecombackend-ochre-rho.vercel.app'
  : 'http://localhost:4000';
const environmentApiUrl = import.meta.env.VITE_API_URL;
const hasLocalApiUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i
  .test(environmentApiUrl || '');
const configuredApiUrl = import.meta.env.PROD && hasLocalApiUrl
  ? defaultApiUrl
  : environmentApiUrl || defaultApiUrl;
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, '');

export const API_BASE_URL = normalizedApiUrl.endsWith('/api')
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

export const apiUrl = (path) => `${API_BASE_URL}${path}`;

export const adminAuthHeaders = () => ({
  'auth-token': localStorage.getItem('admin-token') || '',
});

export const adminFetch = async (path, options = {}) => {
  const token = localStorage.getItem('admin-token');
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: {
      ...options.headers,
      ...(token ? { 'auth-token': token } : {}),
    },
  });

  if (response.status === 401 && token) {
    localStorage.removeItem('admin-token');
    window.dispatchEvent(new Event('admin-auth-expired'));
  }

  return response;
};
