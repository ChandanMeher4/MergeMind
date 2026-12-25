import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { cn } from '../../utils/cn';

const OPTIONS = [
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'system', label: 'System', icon: Monitor },
];

export default function ThemeToggle({ compact = false }) {
  const { preference, setPreference } = useTheme();

  if (compact) {
    const currentIdx = OPTIONS.findIndex((o) => o.id === preference);
    const nextOpt = OPTIONS[(currentIdx + 1) % OPTIONS.length];
    const CurrentIcon = OPTIONS[currentIdx]?.icon || Moon;
    return (
      <button
        type="button"
        onClick={() => setPreference(nextOpt.id)}
        className="inline-flex items-center justify-center w-8 h-8 rounded-control border border-hairline bg-elevated text-ink-secondary hover:text-ink hover:border-strong transition-colors cursor-pointer"
        title={`Theme: ${preference} (click for ${nextOpt.label})`}
        aria-label={`Switch theme (current: ${preference})`}
      >
        <CurrentIcon className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div
      className="inline-flex items-center p-0.5 rounded-control bg-elevated border border-hairline"
      role="group"
      aria-label="Theme preference"
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPreference(opt.id)}
            className={cn(
              'inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-sm transition-colors cursor-pointer',
              active ? 'bg-panel text-ink font-medium border border-hairline' : 'text-ink-muted hover:text-ink'
            )}
            title={opt.label}
          >
            <Icon className="w-3 h-3" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
