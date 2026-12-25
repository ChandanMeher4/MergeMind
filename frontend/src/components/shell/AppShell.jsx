import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import CommandPalette from './CommandPalette';
import { useHealthStatus } from '../../hooks/useHealthStatus';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';

export default function AppShell({
  breadcrumbs,
  topbarRight,
  footerStatus,
  children,
}) {
  const navigate = useNavigate();
  const { health, error: healthError } = useHealthStatus();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const handleCloseOverlays = useCallback(() => {
    setPaletteOpen(false);
    setMobileOpen(false);
  }, []);

  useKeyboardShortcuts({
    onOpenPalette: useCallback(() => setPaletteOpen((v) => !v), []),
    onNavigate: useCallback((path) => navigate(path), [navigate]),
    onEscape: handleCloseOverlays,
  });

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      <Sidebar
        health={health}
        healthError={healthError}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Topbar
          breadcrumbs={breadcrumbs}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenPalette={() => setPaletteOpen(true)}
          rightSlot={topbarRight}
        />

        <main className="flex-1 min-w-0 flex flex-col">{children}</main>

        <footer className="h-7 px-4 lg:px-6 border-t border-hairline bg-panel flex items-center justify-between text-[11px] text-ink-muted font-mono shrink-0">
          <div className="flex items-center gap-3 min-w-0 truncate">
            {footerStatus || (
              <span className="flex items-center gap-1.5">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: healthError ? 'var(--mm-critical)' : 'var(--mm-accent)',
                  }}
                />
                {healthError ? 'API unreachable' : 'Connected to MergeMind API'}
              </span>
            )}
          </div>
          <span className="shrink-0">MergeMind v{health?.version || '2.0.0'}</span>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
