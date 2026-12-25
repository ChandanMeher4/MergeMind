import { Menu, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';
import { useAuth } from '../../context/AuthContext';

export default function Topbar({
  breadcrumbs = [],
  onOpenMobileMenu,
  onOpenPalette,
  rightSlot,
}) {
  const { user, isAuthenticated } = useAuth();

  return (
    <header className="h-[52px] px-4 lg:px-6 bg-canvas border-b border-hairline flex items-center justify-between gap-3 sticky top-0 z-20 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-control border border-hairline bg-elevated text-ink-secondary hover:text-ink cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] min-w-0">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                {idx > 0 && <span className="text-ink-disabled">/</span>}
                {crumb.to && !isLast ? (
                  <Link
                    to={crumb.to}
                    className="text-ink-muted hover:text-ink transition-colors truncate"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={isLast ? 'text-ink font-medium truncate' : 'text-ink-muted truncate'}>
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightSlot}
        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-control bg-elevated border border-hairline text-[12px] text-ink-muted hover:text-ink hover:border-strong transition-colors cursor-pointer"
          aria-label="Open command palette"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Commands</span>
          <kbd className="text-[10px] font-mono px-1 py-px rounded-sm border border-hairline bg-panel text-ink-muted">
            Ctrl K
          </kbd>
        </button>
        <ThemeToggle compact />
        {isAuthenticated && user?.avatar_url && (
          <img
            src={user.avatar_url}
            alt={user.username}
            className="w-7 h-7 rounded-full border border-hairline hidden sm:block"
            title={user.username}
          />
        )}
      </div>
    </header>
  );
}
