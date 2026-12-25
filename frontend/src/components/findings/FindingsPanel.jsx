import { useState, useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import FindingCard from './FindingCard';
import { Select, Input, EmptyState } from '../shared/Controls';
import { filterAndSortIssues, countIssuesBySeverity } from '../../utils/reviewFilters';
import { parseUnifiedDiff } from '../../utils/diffParser';
import { cn } from '../../utils/cn';

const SEVERITIES = ['all', 'critical', 'high', 'medium', 'low', 'suggestion'];
const CATEGORIES = ['all', 'security', 'bug', 'performance', 'architecture', 'testing', 'quality', 'best-practice'];

export default function FindingsPanel({
  issues = [],
  diffText = '',
  repo,
  prNumber,
  onViewInDiff,
}) {
  const [severity, setSeverity] = useState('all');
  const [category, setCategory] = useState('all');
  const [sortBy, setSortBy] = useState('severity');
  const [query, setQuery] = useState('');

  const parsedFiles = useMemo(() => parseUnifiedDiff(diffText), [diffText]);
  const counts = useMemo(() => countIssuesBySeverity(issues), [issues]);
  const visible = useMemo(
    () => filterAndSortIssues(issues, { severity, category, sortBy, query }),
    [issues, severity, category, sortBy, query]
  );

  if (!issues.length) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No findings reported"
        description="Run a review to surface bugs, security flaws, performance bottlenecks, and historical regressions."
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by severity">
          {SEVERITIES.map((sev) => {
            const active = severity === sev;
            const count = sev === 'all' ? issues.length : counts[sev] || 0;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                className={cn(
                  'inline-flex items-center gap-1 h-7 px-2 rounded-control text-[11px] font-medium border transition-colors cursor-pointer capitalize',
                  active
                    ? 'bg-elevated text-ink border-strong'
                    : 'bg-transparent text-ink-muted border-transparent hover:text-ink hover:bg-hover'
                )}
              >
                {sev}
                <span className="font-mono tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter findings..."
            className="w-40"
          />
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category filter">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All categories' : c.replace('-', ' ')}
              </option>
            ))}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort findings">
            <option value="severity">Sort: Severity</option>
            <option value="confidence">Sort: Confidence</option>
            <option value="file">Sort: File</option>
            <option value="line">Sort: Line</option>
          </Select>
        </div>
      </div>

      {/* Findings List */}
      {visible.length === 0 ? (
        <EmptyState
          title="No findings match these filters"
          description="Adjust severity, category, or search text to inspect other issues."
        />
      ) : (
        <div className="space-y-2">
          {visible.map((issue, idx) => (
            <FindingCard
              key={`${issue.file || 'g'}-${issue.line || idx}-${issue.title}`}
              issue={issue}
              defaultExpanded={idx === 0}
              parsedFiles={parsedFiles}
              repo={repo}
              prNumber={prNumber}
              onViewInDiff={onViewInDiff}
            />
          ))}
        </div>
      )}
    </div>
  );
}
