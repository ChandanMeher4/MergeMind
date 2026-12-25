import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export function useHealthStatus() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const res = await api.get('/healthz', { timeout: 10000 });
      setHealth(res.data);
      setError('');
    } catch {
      setError('API unreachable');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const res = await api.get('/healthz', { timeout: 10000 });
        if (active) {
          setHealth(res.data);
          setError('');
        }
      } catch {
        if (active) setError('API unreachable');
      } finally {
        if (active) setLoading(false);
      }
    };
    run();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') run();
    }, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return { health, loading, error, refresh };
}
