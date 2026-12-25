import { cn } from '../../utils/cn';

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'h-8 w-full rounded-control bg-elevated border border-hairline px-2.5 text-[13px] text-ink placeholder:text-ink-disabled focus:outline-none focus:border-strong transition-colors duration-150',
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }) {
  return (
    <select
      className={cn(
        'h-8 rounded-control bg-elevated border border-hairline px-2.5 pr-7 text-[13px] text-ink focus:outline-none focus:border-strong transition-colors duration-150 disabled:opacity-45 cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Skeleton({ className }) {
  return (
    <div
      className={cn('rounded-sm bg-elevated animate-pulse', className)}
      aria-hidden="true"
    />
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-12 px-6',
        className
      )}
    >
      {Icon && (
        <div className="w-9 h-9 rounded-control bg-elevated border border-hairline flex items-center justify-center text-ink-muted mb-3">
          <Icon className="w-4 h-4" />
        </div>
      )}
      <p className="text-[13px] font-medium text-ink">{title}</p>
      {description && (
        <p className="text-[12px] text-ink-muted mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TabsBar({ tabs, activeId, onChange, className }) {
  return (
    <div
      role="tablist"
      className={cn(
        'flex items-center gap-1 border-b border-hairline overflow-x-auto',
        className
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative inline-flex items-center gap-1.5 h-10 px-3 text-[13px] whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0',
              active ? 'text-ink font-medium' : 'text-ink-muted hover:text-ink-secondary'
            )}
          >
            {tab.icon && <tab.icon className="w-3.5 h-3.5" />}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'ml-0.5 px-1.5 py-px text-[11px] rounded-sm font-mono tabular-nums',
                  active ? 'bg-elevated text-ink' : 'bg-subtle text-ink-muted'
                )}
              >
                {tab.count}
              </span>
            )}
            {active && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-accent" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function BrandMark({ className = 'w-5 h-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4 19V5h3.2L12 13.4 16.8 5H20v14h-3V10.6L12.9 18h-1.8L7 10.6V19H4Z"
        fill="currentColor"
      />
    </svg>
  );
}
