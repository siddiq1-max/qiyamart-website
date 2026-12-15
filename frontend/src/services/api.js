import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://api.qiyammart.com/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
});

const TOKEN_REFRESH_PATH = '/accounts/auth/token/refresh/';
const EXPIRY_BUFFER_MS = 30 * 1000;

let refreshPromise = null;

const getCleanStorageItem = (key) => {
  const value = localStorage.getItem(key);
  if (!value || value === 'null' || value === 'undefined' || value.trim() === '') {
    return null;
  }
  return value.trim();
};

const isJwtExpired = (token, bufferMs = 0) => {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + bufferMs;
  } catch {
    return false;
  }
};

const setAuthHeader = (headers, token) => {
  if (!headers) return;
  if (typeof headers.set === 'function') {
    headers.set('Authorization', `Bearer ${token}`);
  } else {
    headers.Authorization = `Bearer ${token}`;
  }
};

const clearAuthHeader = (headers) => {
  if (!headers) return;
  if (typeof headers.delete === 'function') {
    headers.delete('Authorization');
  } else {
    delete headers.Authorization;
    delete headers.authorization;
  }
};

const hasAuthHeader = (headers) => {
  if (!headers) return false;
  if (typeof headers.get === 'function') {
    return Boolean(headers.get('Authorization'));
  }
  return Boolean(headers.Authorization || headers.authorization);
};

export const clearAuthStorage = () => {
  localStorage.removeItem('access_token');
  localStorage.removeItem('token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user');
  localStorage.removeItem('user_role');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('qiyam:auth-logout'));
  }
};

const saveRefreshedTokens = (access, refresh) => {
  localStorage.setItem('access_token', access);
  localStorage.setItem('token', access);
  if (refresh) {
    localStorage.setItem('refresh_token', refresh);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qiyam:auth-refreshed', { detail: { access } }));
  }
};

/**
 * Refresh the access token at most once across concurrent requests.
 * Clears stored auth state only when the server rejects the refresh token or it is expired/missing.
 */
export const refreshAccessToken = async () => {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = getCleanStorageItem('refresh_token');
  if (!refreshToken || isJwtExpired(refreshToken)) {
    clearAuthStorage();
    return null;
  }

  refreshPromise = axios
    .post(`${API_BASE_URL}${TOKEN_REFRESH_PATH}`, { refresh: refreshToken })
    .then((res) => {
      const access = res.data?.access;
      if (!access) {
        clearAuthStorage();
        return null;
      }
      saveRefreshedTokens(access, res.data?.refresh);
      return access;
    })
    .catch((err) => {
      if (err?.response) {
        clearAuthStorage();
      }
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

api.interceptors.request.use(
  async (config) => {
    if (!config._skipAuth) {
      let token = getCleanStorageItem('access_token');

      if (token && isJwtExpired(token, EXPIRY_BUFFER_MS)) {
        const refreshToken = getCleanStorageItem('refresh_token');
        if (refreshToken && !isJwtExpired(refreshToken)) {
          token = await refreshAccessToken();
        } else {
          clearAuthStorage();
          token = null;
        }
      }

      if (token) {
        setAuthHeader(config.headers, token);
      } else {
        clearAuthHeader(config.headers);
      }
    } else {
      clearAuthHeader(config.headers);
    }

    if (config.data instanceof FormData) {
      if (typeof config.headers?.delete === 'function') {
        config.headers.delete('Content-Type');
      } else if (config.headers) {
        delete config.headers['Content-Type'];
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (status === 401 || status === 403) {
      const errorDetail = error.response.data?.detail || error.response.data?.error || '';
      if (
        typeof errorDetail === 'string' &&
        (errorDetail.includes('inactive') || errorDetail.includes('deactivated') || errorDetail.includes('unauthorized'))
      ) {
        clearAuthStorage();
        if (window.location.pathname !== '/login') {
          window.location.href = '/login?error=account_deactivated';
        }
        return Promise.reject(error);
      }
    }

    if (status === 401 && originalRequest && !originalRequest._skipAuth && hasAuthHeader(originalRequest.headers)) {
      const method = (originalRequest.method || 'get').toLowerCase();
      const isSafeRead = method === 'get' || method === 'head';

      if (!originalRequest._retry) {
        originalRequest._retry = true;
        const newToken = await refreshAccessToken();
        if (newToken) {
          setAuthHeader(originalRequest.headers, newToken);
          return api(originalRequest);
        }

        // Refresh failed and auth was cleared: let public GET/HEAD storefront endpoints retry as guest
        if (!getCleanStorageItem('access_token') && isSafeRead) {
          originalRequest._skipAuth = true;
          clearAuthHeader(originalRequest.headers);
          return api(originalRequest);
        }
      } else {
        clearAuthStorage();
        if (isSafeRead) {
          originalRequest._skipAuth = true;
          clearAuthHeader(originalRequest.headers);
          return api(originalRequest);
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;