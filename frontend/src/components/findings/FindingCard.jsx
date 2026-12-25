import { useState, useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  ExternalLink,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import Badge from '../shared/Badge';
import ScoreBreakdown from './ScoreBreakdown';
import { CATEGORY_LABELS, SEVERITY_META, copyToClipboard, buildGitHubFileUrl } from '../../utils/formatters';
import { extractBeforeContext } from '../../utils/diffParser';
import { cn } from '../../utils/cn';

export default function FindingCard({
  issue,
  defaultExpanded = false,
  parsedFiles = [],
  repo,
  prNumber,
  onViewInDiff,
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);

  const meta = SEVERITY_META[issue.severity] || SEVERITY_META.suggestion;
  const location = issue.file
    ? `${issue.file}${issue.line ? `:${issue.line}` : ''}`
    : issue.line
      ? `Line ${issue.line}`
      : 'General';

  // Only show a "before" pane when real diff lines can be extracted from backend diffText.
  const beforeContext = useMemo(() => {
    if (!expanded || !issue.fix || !parsedFiles.length) return null;
    return extractBeforeContext(parsedFiles, issue.file, issue.line, 2);
  }, [expanded, issue.fix, issue.file, issue.line, parsedFiles]);

  const handleCopyFix = async () => {
    if (!issue.fix) return;
    await copyToClipboard(issue.fix);
    setCopied(true);
    toast.success('Suggested fix copied to clipboard');
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={cn(
        'border rounded-panel bg-panel overflow-hidden transition-colors duration-150',
        expanded ? 'border-strong' : 'border-hairline hover:border-strong'
      )}
    >
      {/* Header row (always clickable to expand/collapse) */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-4 py-3 flex items-start justify-between gap-3 text-left cursor-pointer hover:bg-hover/40 transition-colors"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Badge tone={issue.severity}>{meta.label.toUpperCase()}</Badge>
          {issue.category && (
            <Badge>{(CATEGORY_LABELS[issue.category] || issue.category).toUpperCase()}</Badge>
          )}
          <span className="text-[13px] font-medium text-ink truncate">{issue.title}</span>
          {!expanded && (
            <span className="font-mono text-[11px] text-ink-muted truncate hidden sm:inline">
              {location}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-ink-muted">
          {issue.regression && (
            <span
              className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium"
              style={{ color: 'var(--mm-high)' }}
            >
              <RotateCcw className="w-3 h-3" />
              Prior match
            </span>
          )}
          {expanded ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </div>
      </button>

      {/* Expanded Detail */}
      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t border-hairline space-y-3">
          {/* Metadata Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink-muted">
            <span className="truncate">{location}</span>
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              {issue.confidence != null && (
                <span>Confidence: {issue.confidence.toFixed(2)}</span>
              )}
              {issue.regression && (
                <span className="inline-flex items-center gap-1 font-sans" style={{ color: 'var(--mm-high)' }}>
                  <RotateCcw className="w-3 h-3" />
                  Matches prior repo finding
                </span>
              )}
            </div>
          </div>

          {issue.description && (
            <p className="text-[13px] text-ink-secondary leading-relaxed">
              {issue.description}
            </p>
          )}

          {issue.suggestion && (
            <p className="text-[12px] text-ink-muted bg-elevated border border-hairline rounded-control px-3 py-2 leading-relaxed">
              <span className="font-medium text-ink-secondary mr-1.5">Recommendation:</span>
              {issue.suggestion}
            </p>
          )}

          {/* Fix Block: Side-by-side ONLY when real before-context exists; otherwise honest replacement block */}
          {issue.fix && (
            <div className="border border-hairline rounded-control overflow-hidden bg-canvas">
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-elevated border-b border-hairline">
                <span className="text-[11px] font-mono text-ink-muted truncate">
                  {beforeContext
                    ? `${beforeContext.filePath} (context vs suggested replacement)`
                    : 'Suggested replacement'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyFix}
                  className="inline-flex items-center gap-1.5 px-2.5 h-6 rounded-sm text-[11px] font-medium bg-panel border border-hairline text-ink hover:border-strong transition-colors cursor-pointer shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-accent" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy fix
                    </>
                  )}
                </button>
              </div>

              {beforeContext ? (
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-hairline font-mono text-[12px] leading-[1.6]">
                  <div className="overflow-x-auto">
                    <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-ink-muted bg-subtle border-b border-hairline">
                      Diff context (before)
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      {beforeContext.lines.map((l, i) => (
                        <div
                          key={i}
                          className={cn(
                            'flex gap-2.5 px-1 whitespace-pre',
                            l.type === 'del' && 'diff-line-del',
                            l.type === 'add' && 'diff-line-add'
                          )}
                        >
                          <span className="w-7 text-right text-ink-disabled select-none tabular-nums text-[11px]">
                            {l.newLine ?? l.oldLine ?? ''}
                          </span>
                          <span className="text-ink-secondary">{l.content}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-ink-muted bg-subtle border-b border-hairline">
                      Suggested replacement (after)
                    </div>
                    <pre className="p-2.5 whitespace-pre diff-line-add min-h-full text-ink">
                      {issue.fix}
                    </pre>
                  </div>
                </div>
              ) : (
                <pre className="p-3 overflow-x-auto font-mono text-[12px] leading-[1.6] text-ink diff-line-add">
                  {issue.fix}
                </pre>
              )}
            </div>
          )}

          {/* Action Links */}
          <div className="flex flex-wrap items-center justify-end gap-3 text-[12px]">
            {onViewInDiff && issue.file && (
              <button
                type="button"
                onClick={() => onViewInDiff(issue.file, issue.line)}
                className="inline-flex items-center gap-1 text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                View in diff
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
            {repo && prNumber && (
              <a
                href={buildGitHubFileUrl(repo, prNumber, issue.file)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-ink-secondary hover:text-ink transition-colors"
              >
                Open in GitHub
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <ScoreBreakdown score={issue.score} />
        </div>
      )}
    </div>
  );
}
