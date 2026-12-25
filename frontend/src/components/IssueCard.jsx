import { useState } from 'react';
import { Copy, Check, AlertTriangle, RotateCcw } from 'lucide-react';
import { SEVERITY_STYLES, copyToClipboard } from '../utils/formatters';

export default function IssueCard({ issue }) {
  const [copied, setCopied] = useState(false);
  const style = SEVERITY_STYLES[issue.severity] || SEVERITY_STYLES.suggestion;

  const location = issue.file
    ? `${issue.file}${issue.line ? `:${issue.line}` : ''}`
    : issue.line
      ? `Line ${issue.line}`
      : 'General';

  const handleCopyFix = async () => {
    if (!issue.fix) return;
    try {
      await copyToClipboard(issue.fix);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked silently
    }
  };

  return (
    <div className={`p-4 rounded-2xl border ${style.card} space-y-2.5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${style.badge}`}>
            {style.label}
          </span>
          {issue.category && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-text-muted capitalize">
              {issue.category.replace('-', ' ')}
            </span>
          )}
          {issue.regression && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-300">
              <RotateCcw className="w-3 h-3" />
              Regression
            </span>
          )}
        </div>
        <span className="text-xs font-mono text-text-muted">{location}</span>
      </div>

      <h4 className="font-semibold text-white text-sm leading-snug">{issue.title}</h4>

      {issue.description && (
        <p className="text-xs text-text/85 leading-relaxed">{issue.description}</p>
      )}

      {issue.suggestion && (
        <div className="bg-black/25 rounded-xl p-2.5 text-xs text-text/90 border border-white/10">
          <span className="font-semibold text-white/90 mr-1.5">Suggestion:</span>
          {issue.suggestion}
        </div>
      )}

      {issue.fix && (
        <div className="bg-black/40 rounded-xl overflow-hidden border border-emerald-500/25">
          <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20">
            <span className="text-xs font-semibold text-emerald-300">Suggested Fix</span>
            <button
              type="button"
              onClick={handleCopyFix}
              className="text-xs px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 transition-colors font-medium inline-flex items-center gap-1"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy Fix
                </>
              )}
            </button>
          </div>
          <pre className="p-3 text-xs overflow-x-auto text-emerald-200/90 font-mono leading-relaxed whitespace-pre-wrap">
            {issue.fix}
          </pre>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-text-muted">
        {issue.confidence != null && (
          <span>Confidence: {Math.round(issue.confidence * 100)}%</span>
        )}
        {issue.score?.overall != null && (
          <span className="inline-flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 opacity-70" />
            Chunk Score: {issue.score.overall}/100
          </span>
        )}
        {issue.score?.rationale && (
          <span className="opacity-80 truncate max-w-full">{issue.score.rationale}</span>
        )}
      </div>
    </div>
  );
}
