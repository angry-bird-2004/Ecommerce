const isProduction = process.env.NODE_ENV === 'production';
const defaultApiUrl = isProduction
  ? 'https://ecombackend-ochre-rho.vercel.app'
  : 'http://localhost:4000';
const environmentApiUrl = process.env.REACT_APP_API_URL;
const hasLocalApiUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i
  .test(environmentApiUrl || '');
const configuredApiUrl = isProduction && hasLocalApiUrl
  ? defaultApiUrl
  : environmentApiUrl || defaultApiUrl;
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, '');

export const API_BASE_URL = normalizedApiUrl.endsWith('/api')
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

export const apiUrl = (path) => `${API_BASE_URL}${path}`;
