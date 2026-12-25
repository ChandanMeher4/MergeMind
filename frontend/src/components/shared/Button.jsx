import { cn } from '../../utils/cn';

const VARIANTS = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover border border-transparent font-medium',
  secondary: 'bg-elevated text-ink hover:bg-hover border border-hairline hover:border-strong',
  ghost: 'bg-transparent text-ink-secondary hover:text-ink hover:bg-hover border border-transparent',
  danger: 'bg-transparent text-critical hover:bg-[var(--mm-critical-soft)] border border-[var(--mm-critical-border)]',
};

const SIZES = {
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-control',
  md: 'h-9 px-3.5 text-[13px] gap-2 rounded-control',
  lg: 'h-10 px-4 text-sm gap-2 rounded-control',
  icon: 'h-8 w-8 p-0 rounded-control justify-center',
};

export default function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap transition-colors duration-150 disabled:opacity-45 disabled:pointer-events-none select-none cursor-pointer',
        VARIANTS[variant] || VARIANTS.secondary,
        SIZES[size] || SIZES.md,
        className
      )}
      {...props}
    />
  );
}
