import { Terminal } from 'lucide-react';
import { EmptyState } from '../shared/Controls';
import { cn } from '../../utils/cn';

export default function ActivityLogView({ logs = [], runState = 'idle' }) {
  if (!logs.length) {
    return (
      <EmptyState
        icon={Terminal}
        title="No activity recorded"
        description="Real-time review pipeline events stream here over Socket.io once a review begins."
      />
    );
  }

  return (
    <div className="border border-hairline rounded-panel bg-panel overflow-hidden">
      <div className="px-3.5 py-2 bg-elevated border-b border-hairline flex items-center justify-between">
        <span className="text-[11px] font-mono text-ink-muted">
          Execution log ({logs.length} event{logs.length !== 1 ? 's' : ''})
        </span>
        {runState === 'running' && (
          <span className="text-[11px] font-mono text-accent">STREAMING</span>
        )}
      </div>
      <div className="divide-y divide-hairline max-h-[520px] overflow-y-auto font-mono text-[12px]">
        {logs.map((entry, idx) => (
          <div
            key={idx}
            className="flex items-start gap-3 px-3.5 py-2 hover:bg-hover/40"
          >
            <span className="text-ink-disabled tabular-nums shrink-0">{entry.time}</span>
            <span
              className={cn(
                'break-words min-w-0',
                entry.isError ? 'text-critical' : 'text-ink-secondary'
              )}
            >
              {entry.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
