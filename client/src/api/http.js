import axios from 'axios';

const TOKEN_KEY = 'hms_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

http.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && getStoredToken()) {
      const requestUrl = error.config?.url || '';
      if (!requestUrl.includes('/auth/login')) {
        setStoredToken(null);
        window.dispatchEvent(new CustomEvent('hms:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);
