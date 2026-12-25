export const SEVERITY_STYLES = {
  critical: {
    badge: 'text-red-400 bg-red-500/15 border-red-500/30',
    card: 'text-red-100 border-red-500/30 bg-red-500/5',
    label: 'Critical',
  },
  high: {
    badge: 'text-orange-400 bg-orange-500/15 border-orange-500/30',
    card: 'text-orange-100 border-orange-500/30 bg-orange-500/5',
    label: 'High',
  },
  medium: {
    badge: 'text-yellow-400 bg-yellow-500/15 border-yellow-500/30',
    card: 'text-yellow-100 border-yellow-500/30 bg-yellow-500/5',
    label: 'Medium',
  },
  low: {
    badge: 'text-blue-400 bg-blue-500/15 border-blue-500/30',
    card: 'text-blue-100 border-blue-500/30 bg-blue-500/5',
    label: 'Low',
  },
  suggestion: {
    badge: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    card: 'text-emerald-100 border-emerald-500/30 bg-emerald-500/5',
    label: 'Suggestion',
  },
};

export function getHealthBadge(score) {
  const s = Number(score ?? 100);
  if (s >= 90) return { label: 'Excellent', className: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' };
  if (s >= 70) return { label: 'Needs Work', className: 'text-yellow-400 bg-yellow-500/15 border-yellow-500/30' };
  if (s >= 50) return { label: 'Risky', className: 'text-orange-400 bg-orange-500/15 border-orange-500/30' };
  return { label: 'Critical', className: 'text-red-400 bg-red-500/15 border-red-500/30' };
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
  // Construct local noon date so DST or TZ boundaries never shift the weekday.
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}
