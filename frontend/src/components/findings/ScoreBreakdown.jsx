const AXES = [
  { key: 'security', label: 'Security' },
  { key: 'bugs', label: 'Bugs' },
  { key: 'performance', label: 'Performance' },
  { key: 'architecture', label: 'Architecture' },
  { key: 'testability', label: 'Testability' },
  { key: 'quality', label: 'Quality' },
];

function barColor(val) {
  if (val >= 80) return 'var(--mm-accent)';
  if (val >= 60) return 'var(--mm-medium)';
  if (val >= 40) return 'var(--mm-high)';
  return 'var(--mm-critical)';
}

export default function ScoreBreakdown({ score }) {
  if (!score?.breakdown) return null;

  return (
    <div className="space-y-2 pt-3 border-t border-hairline">
      <div className="flex items-center justify-between text-[11px] text-ink-muted">
        <span className="font-medium text-ink-secondary">Impact across codebase</span>
        <span className="font-mono tabular-nums">Overall {score.overall}/100</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {AXES.map((axis) => {
          const val = Math.max(0, Math.min(100, Number(score.breakdown[axis.key] ?? 0)));
          return (
            <div key={axis.key} className="space-y-1">
              <div className="text-[11px] text-ink-muted">{axis.label}</div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${val}%`, backgroundColor: barColor(val) }}
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-ink-secondary w-6 text-right">
                  {val}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {score.rationale && (
        <p className="text-[11px] text-ink-muted leading-relaxed">{score.rationale}</p>
      )}
    </div>
  );
}
