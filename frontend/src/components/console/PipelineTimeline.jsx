import { Check, Circle, Loader2, XCircle } from 'lucide-react';
import { cn } from '../../utils/cn';
import { formatDuration } from '../../utils/formatters';
import { PIPELINE_STAGES } from '../../utils/pipelineStages';

export default function PipelineTimeline({
  activeStageIndex = -1,
  runState = 'idle', // idle | running | complete | error
  stageDurations = {},
  logs = [],
  onViewAllLogs,
}) {
  return (
    <div className="space-y-3">
      {/* Pipeline Card */}
      <div className="border border-hairline rounded-panel bg-panel p-4">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-[13px] font-semibold text-ink">Review pipeline</h2>
          {runState === 'running' && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-accent">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              Live
            </span>
          )}
        </div>

        <ol className="relative space-y-2.5">
          {PIPELINE_STAGES.map((stage, idx) => {
            const isCompleted =
              runState === 'complete' || (activeStageIndex > idx && runState !== 'idle');
            const isCurrent =
              runState === 'running' && activeStageIndex === idx;
            const isFailed =
              runState === 'error' && activeStageIndex === idx;
            const duration = formatDuration(stageDurations[stage.id]);

            return (
              <li key={stage.id} className="relative flex items-center justify-between gap-2 min-h-[24px]">
                {idx < PIPELINE_STAGES.length - 1 && (
                  <span
                    className="absolute left-[9px] top-6 bottom-[-10px] w-px bg-hairline"
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="relative z-10 w-5 h-5 rounded-full flex items-center justify-center shrink-0 bg-panel">
                    {isCompleted ? (
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'var(--mm-accent)', color: 'var(--mm-accent-fg)' }}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </span>
                    ) : isFailed ? (
                      <XCircle className="w-5 h-5 text-critical" />
                    ) : isCurrent ? (
                      <Loader2 className="w-4 h-4 text-accent animate-spin" />
                    ) : (
                      <Circle className="w-4 h-4 text-ink-disabled" />
                    )}
                  </span>
                  <span
                    className={cn(
                      'text-[12px] truncate',
                      isCompleted || isCurrent
                        ? 'text-ink font-medium'
                        : isFailed
                          ? 'text-critical font-medium'
                          : 'text-ink-muted'
                    )}
                  >
                    {stage.label}
                  </span>
                </div>
                {duration && (
                  <span className="text-[11px] font-mono tabular-nums text-ink-muted shrink-0">
                    {duration}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Compact Activity Preview */}
      <div className="border border-hairline rounded-panel bg-panel p-4">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-[13px] font-semibold text-ink">Activity log</h3>
          {onViewAllLogs && (
            <button
              type="button"
              onClick={onViewAllLogs}
              className="text-[11px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              View all →
            </button>
          )}
        </div>
        {logs.length === 0 ? (
          <p className="text-[11px] font-mono text-ink-disabled py-2">
            No events yet.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-44 overflow-y-auto font-mono text-[11px] leading-relaxed">
            {logs.slice(-6).map((entry, i) => (
              <div key={i} className="flex gap-2 min-w-0">
                <span className="text-ink-disabled tabular-nums shrink-0">{entry.time}</span>
                <span
                  className={cn(
                    'truncate',
                    entry.isError ? 'text-critical' : 'text-ink-secondary'
                  )}
                  title={entry.text}
                >
                  {entry.text}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
