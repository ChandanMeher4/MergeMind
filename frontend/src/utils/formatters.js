export const SEVERITY_META = {
  critical: {
    label: 'Critical',
    textVar: 'var(--mm-critical)',
    softVar: 'var(--mm-critical-soft)',
    borderVar: 'var(--mm-critical-border)',
  },
  high: {
    label: 'High',
    textVar: 'var(--mm-high)',
    softVar: 'var(--mm-high-soft)',
    borderVar: 'var(--mm-high-border)',
  },
  medium: {
    label: 'Medium',
    textVar: 'var(--mm-medium)',
    softVar: 'var(--mm-medium-soft)',
    borderVar: 'var(--mm-medium-border)',
  },
  low: {
    label: 'Low',
    textVar: 'var(--mm-low)',
    softVar: 'var(--mm-low-soft)',
    borderVar: 'var(--mm-low-border)',
  },
  suggestion: {
    label: 'Suggestion',
    textVar: 'var(--mm-suggestion)',
    softVar: 'var(--mm-suggestion-soft)',
    borderVar: 'var(--mm-suggestion-border)',
  },
};

export const CATEGORY_LABELS = {
  bug: 'Bug',
  security: 'Security',
  performance: 'Performance',
  architecture: 'Architecture',
  testing: 'Testing',
  quality: 'Quality',
  'best-practice': 'Best practice',
};

export function getHealthMeta(score) {
  const s = Number(score ?? 100);
  if (s >= 90) return { label: 'Healthy', colorVar: 'var(--mm-accent)', softVar: 'var(--mm-accent-soft)', borderVar: 'var(--mm-accent-border)' };
  if (s >= 70) return { label: 'Needs work', colorVar: 'var(--mm-medium)', softVar: 'var(--mm-medium-soft)', borderVar: 'var(--mm-medium-border)' };
  if (s >= 50) return { label: 'Risky', colorVar: 'var(--mm-high)', softVar: 'var(--mm-high-soft)', borderVar: 'var(--mm-high-border)' };
  return { label: 'Critical', colorVar: 'var(--mm-critical)', softVar: 'var(--mm-critical-soft)', borderVar: 'var(--mm-critical-border)' };
}

export async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  return ok;
}

export function formatWeekdayShort(yyyyMmDd) {
  const parts = String(yyyyMmDd).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return yyyyMmDd;
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatRelativeTime(iso) {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.round((Date.now() - ts) / 1000);
  if (diffSec < 60) return `${Math.max(1, diffSec)}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function shortSha(sha) {
  return sha ? String(sha).slice(0, 7) : '';
}

export function buildGitHubPrUrl(repoFullName, prNumber) {
  if (!repoFullName || !prNumber) return null;
  return `https://github.com/${repoFullName}/pull/${prNumber}`;
}

export function buildGitHubFileUrl(repoFullName, prNumber, filePath) {
  if (!repoFullName || !prNumber) return null;
  if (!filePath) return buildGitHubPrUrl(repoFullName, prNumber);
  return `https://github.com/${repoFullName}/pull/${prNumber}/files`;
}
