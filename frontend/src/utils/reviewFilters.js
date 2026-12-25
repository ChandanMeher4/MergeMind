export const SEVERITY_RANK = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  suggestion: 4,
};

export function filterAndSortIssues(
  issues = [],
  { severity = 'all', category = 'all', sortBy = 'severity', query = '' } = {}
) {
  const q = query.trim().toLowerCase();

  const filtered = issues.filter((issue) => {
    if (severity !== 'all' && issue.severity !== severity) return false;
    if (category !== 'all' && issue.category !== category) return false;
    if (q) {
      const hay = `${issue.title || ''} ${issue.description || ''} ${issue.file || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'confidence') {
      return (b.confidence ?? 0) - (a.confidence ?? 0);
    }
    if (sortBy === 'file') {
      const cmp = (a.file || '').localeCompare(b.file || '');
      return cmp !== 0 ? cmp : (a.line ?? 0) - (b.line ?? 0);
    }
    if (sortBy === 'line') {
      return (a.line ?? 999999) - (b.line ?? 999999);
    }
    const sevDiff = (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9);
    if (sevDiff !== 0) return sevDiff;
    return (b.confidence ?? 0) - (a.confidence ?? 0);
  });
}

export function countIssuesBySeverity(issues = []) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, suggestion: 0 };
  for (const issue of issues) {
    if (issue.severity in counts) counts[issue.severity]++;
  }
  return counts;
}

export function computeLiveHealthScore(issues = []) {
  if (!issues.length) return 100;
  const penalties = { critical: 25, high: 15, medium: 8, low: 3, suggestion: 1 };
  const total = issues.reduce((sum, i) => sum + (penalties[i.severity] ?? 1), 0);
  return Math.max(0, Math.round(100 - total));
}
