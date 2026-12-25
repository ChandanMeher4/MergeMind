const stripTrailingSlash = (url = '') => url.trim().replace(/\/+$/, '');

// Supports both VITE_API_URL (canonical) and VITE_BACKEND_URL (legacy .env.example).
const configuredApiUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_BACKEND_URL || '';

export const API_BASE = stripTrailingSlash(
  configuredApiUrl ||
    (import.meta.env.DEV ? 'http://localhost:3000' : 'https://mergemind-1.onrender.com')
);

export const WEBHOOK_URL = stripTrailingSlash(
  import.meta.env.VITE_WEBHOOK_URL || `${API_BASE}/webhook`
);

export const GITHUB_REPO_URL =
  import.meta.env.VITE_GITHUB_REPO_URL || 'https://github.com/ChandanMeher4/MergeMind';
