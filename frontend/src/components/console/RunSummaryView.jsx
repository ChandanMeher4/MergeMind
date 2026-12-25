import { ExternalLink, AlertTriangle, FileX2, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import Badge from '../shared/Badge';
import { getHealthMeta, buildGitHubPrUrl } from '../../utils/formatters';
import { countIssuesBySeverity } from '../../utils/reviewFilters';

export default function RunSummaryView({
  repo,
  prNumber,
  healthScore,
  issues = [],
  prSummary = [],
  source = null,
  reviewedAt = null,
  commentUrl = null,
  reviewId = null,
  parseWarnings = [],
  truncated = false,
  skippedFiles = [],
}) {
  const counts = countIssuesBySeverity(issues);
  const hMeta = healthScore != null ? getHealthMeta(healthScore) : null;
  const prUrl = buildGitHubPrUrl(repo, prNumber);

  return (
    <div className="space-y-4">
      {/* Health & Origin */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="border border-hairline rounded-panel bg-panel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-secondary">Review health</span>
            {source && (
              <Badge tone={source === 'webhook' ? 'accent' : 'neutral'}>
                {source === 'webhook' ? 'Auto' : 'Manual'}
              </Badge>
            )}
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[26px] font-semibold font-mono tabular-nums text-ink">
              {healthScore != null ? `${healthScore}/100` : '—'}
            </span>
            {hMeta && (
              <span className="text-[12px] font-medium" style={{ color: hMeta.colorVar }}>
                {hMeta.label}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-mono tabular-nums text-ink-muted">
            <span style={{ color: 'var(--mm-critical)' }}>{counts.critical} crit</span>
            <span style={{ color: 'var(--mm-high)' }}>{counts.high} high</span>
            <span style={{ color: 'var(--mm-medium)' }}>{counts.medium} med</span>
            <span style={{ color: 'var(--mm-low)' }}>{counts.low} low</span>
            <span>{counts.suggestion} sug</span>
          </div>
          {reviewedAt && (
            <div className="text-[11px] font-mono text-ink-muted pt-2 border-t border-hairline">
              Completed {new Date(reviewedAt).toLocaleString()}
            </div>
          )}
        </div>

        <div className="border border-hairline rounded-panel bg-panel p-4 space-y-3">
          <div className="text-[12px] font-medium text-ink-secondary">GitHub & links</div>
          <div className="flex flex-col gap-2 text-[12px]">
            {commentUrl ? (
              <a
                href={commentUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between px-3 py-2 rounded-control bg-elevated border border-hairline text-ink hover:border-strong transition-colors"
              >
                <span>Open MergeMind comment on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5 text-ink-muted" />
              </a>
            ) : (
              <span className="text-ink-muted text-[12px]">
                No GitHub comment link recorded yet.
              </span>
            )}

            {prUrl && (
              <a
                href={prUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between px-3 py-2 rounded-control bg-elevated border border-hairline text-ink-secondary hover:text-ink hover:border-strong transition-colors"
              >
                <span className="font-mono truncate">{repo}#{prNumber}</span>
                <ExternalLink className="w-3.5 h-3.5 text-ink-muted" />
              </a>
            )}

            {reviewId && (
              <Link
                to={`/history?id=${encodeURIComponent(reviewId)}`}
                className="inline-flex items-center justify-between px-3 py-2 rounded-control bg-elevated border border-hairline text-ink-secondary hover:text-ink hover:border-strong transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Open saved review in History
                </span>
                <span className="font-mono text-[11px] text-ink-muted">{reviewId.slice(0, 8)}</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* PR Summary Bullets */}
      {prSummary.length > 0 && (
        <div className="border border-hairline rounded-panel bg-panel p-4 space-y-2">
          <h3 className="text-[12px] font-medium text-ink-secondary">Pull request summary</h3>
          <ul className="space-y-1.5 text-[13px] text-ink-secondary list-disc list-inside leading-relaxed">
            {prSummary.map((bullet, idx) => (
              <li key={idx}>{bullet}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Transparency: Parse Warnings / Truncation / Skipped Files */}
      {(truncated || parseWarnings.length > 0 || skippedFiles.length > 0) && (
        <div className="border border-hairline rounded-panel bg-panel overflow-hidden">
          <div className="px-4 py-2.5 bg-elevated border-b border-hairline flex items-center gap-2 text-[12px] font-medium text-ink-secondary">
            <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--mm-medium)' }} />
            Review coverage & exclusions
          </div>
          <div className="p-4 space-y-3 text-[12px]">
            {truncated && (
              <p style={{ color: 'var(--mm-medium)' }}>
                Large PR truncated to the backend chunk limit — not all hunks were reviewed.
              </p>
            )}
            {parseWarnings.length > 0 && (
              <div className="space-y-1">
                <div className="text-ink-secondary font-medium">
                  Model output parse warnings ({parseWarnings.length})
                </div>
                {parseWarnings.map((w, idx) => (
                  <div key={idx} className="font-mono text-[11px] text-ink-muted">
                    Chunk #{w.chunk} ({w.filePath}): {w.error}
                  </div>
                ))}
              </div>
            )}
            {skippedFiles.length > 0 && (
              <div className="space-y-1">
                <div className="text-ink-secondary font-medium">
                  Skipped files ({skippedFiles.length})
                </div>
                <div className="divide-y divide-hairline border border-hairline rounded-control overflow-hidden">
                  {skippedFiles.map((sf, idx) => (
                    <div
                      key={`${sf.filePath}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3 py-1.5 bg-subtle font-mono text-[11px]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-ink-secondary truncate">
                        <FileX2 className="w-3 h-3 text-ink-disabled shrink-0" />
                        {sf.filePath}
                      </span>
                      <span className="uppercase text-ink-muted shrink-0">{sf.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
