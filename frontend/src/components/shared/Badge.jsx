import { cn } from '../../utils/cn';
import { SEVERITY_META } from '../../utils/formatters';

export default function Badge({
  children,
  tone = 'neutral',
  className,
  style,
}) {
  const severity = SEVERITY_META[tone];
  const computedStyle = severity
    ? {
        color: severity.textVar,
        backgroundColor: severity.softVar,
        borderColor: severity.borderVar,
        ...style,
      }
    : tone === 'accent'
      ? {
          color: 'var(--mm-accent)',
          backgroundColor: 'var(--mm-accent-soft)',
          borderColor: 'var(--mm-accent-border)',
          ...style,
        }
      : style;

  return (
    <span
      style={computedStyle}
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium leading-none rounded-sm border whitespace-nowrap',
        !severity && tone !== 'accent' && 'bg-elevated text-ink-secondary border-hairline',
        className
      )}
    >
      {children}
    </span>
  );
}
