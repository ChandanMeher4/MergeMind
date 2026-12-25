import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, TOKEN_STORAGE_KEY, onUnauthorized } from '../services/api';
import { API_BASE } from '../config/env';

const AuthContext = createContext(null);

function extractTokenFromHash() {
  const hash = window.location.hash;
  if (!hash || !hash.startsWith('#')) return null;
  const params = new URLSearchParams(hash.slice(1));
  return params.get('token');
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    const hashToken = extractTokenFromHash();
    if (hashToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, hashToken);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return hashToken;
    }
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  });

  const [user, setUser] = useState(null);
  const [isVerifying, setIsVerifying] = useState(() => Boolean(token));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setIsVerifying(false);
  }, []);

  // Automatically clear dead sessions on any 401 API response
  useEffect(() => onUnauthorized(clearSession), [clearSession]);

  // Verify token against /auth/github/me and load profile
  useEffect(() => {
    if (!token) {
      setUser(null);
      setIsVerifying(false);
      return;
    }

    let cancelled = false;
    setIsVerifying(true);
    api
      .get('/auth/github/me')
      .then((res) => {
        if (!cancelled) setUser(res.data);
      })
      .catch(() => {
        if (!cancelled) clearSession();
      })
      .finally(() => {
        if (!cancelled) setIsVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, clearSession]);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await api.post('/auth/github/logout');
      }
    } catch {
      // Ignore network errors during logout — clear client state unconditionally.
    } finally {
      clearSession();
    }
  }, [token, clearSession]);

  const loginUrl = `${API_BASE}/auth/github/login`;

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        isVerifying,
        loginUrl,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
