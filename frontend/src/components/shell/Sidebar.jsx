import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Terminal,
  History,
  BarChart3,
  Database,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../shared/Controls';
import { cn } from '../../utils/cn';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Console', icon: Terminal, shortcut: 'G D' },
  { to: '/history', label: 'History', icon: History, shortcut: 'G H' },
  { to: '/team', label: 'Team Health', icon: BarChart3, shortcut: 'G T' },
  { to: '/repos', label: 'Repositories', icon: Database, shortcut: 'G R' },
];

function StatusDot({ ok, label, detail }) {
  return (
    <div className="flex items-center gap-2 py-1 text-[12px]" title={detail}>
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{
          backgroundColor:
            ok === true
              ? 'var(--mm-accent)'
              : ok === false
                ? 'var(--mm-medium)'
                : 'var(--mm-text-disabled)',
        }}
      />
      <span className="text-ink-secondary truncate">{label}</span>
    </div>
  );
}

export default function Sidebar({ health, healthError, mobileOpen, onCloseMobile }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    onCloseMobile?.();
    navigate('/');
  };

  const apiOk = !healthError && health?.status === 'ok';
  const llmOk = health ? Boolean(health.llm?.configured) : null;
  const ragOk = health ? Boolean(health.rag?.configured) : null;
  const hookOk = health ? Boolean(health.webhooksConfigured) : null;

  const content = (
    <aside className="w-[232px] h-full flex flex-col bg-panel border-r border-hairline shrink-0">
      {/* Brand */}
      <div className="h-[52px] px-4 flex items-center justify-between border-b border-hairline shrink-0">
        <Link
          to="/"
          className="flex items-center gap-2 text-ink font-semibold tracking-tight text-[15px]"
          onClick={onCloseMobile}
        >
          <BrandMark className="w-5 h-5 text-accent" />
          <span>MergeMind</span>
        </Link>
        {onCloseMobile && (
          <button
            type="button"
            className="lg:hidden p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-hover"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-6" aria-label="Workspace navigation">
        <div>
          <div className="px-2.5 mb-2 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
            Workspace
          </div>
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={onCloseMobile}
                    title={`${item.label} (${item.shortcut})`}
                    className={cn(
                      'relative flex items-center gap-2.5 h-9 px-2.5 rounded-control text-[13px] transition-colors duration-150',
                      active
                        ? 'bg-elevated text-ink font-medium'
                        : 'text-ink-secondary hover:text-ink hover:bg-hover'
                    )}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-accent"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-ink' : 'text-ink-muted')} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Live System Status from /healthz */}
        <div className="px-2.5 pt-4 border-t border-hairline">
          <div className="mb-2 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
            System
          </div>
          <StatusDot
            ok={healthError ? false : health ? apiOk : null}
            label={healthError ? 'API unreachable' : apiOk ? 'API healthy' : 'Checking API...'}
            detail={healthError || `Version ${health?.version || '...'}`}
          />
          <StatusDot
            ok={llmOk}
            label={llmOk === true ? 'LLM configured' : llmOk === false ? 'LLM missing key' : 'LLM status...'}
            detail={health?.llm ? `${health.llm.provider} · ${health.llm.model}` : 'Checking LLM'}
          />
          <StatusDot
            ok={ragOk}
            label={ragOk === true ? 'RAG ready' : ragOk === false ? 'RAG disabled' : 'RAG status...'}
            detail={health?.rag ? `Embeddings: ${health.rag.embeddingProvider}` : 'Checking RAG'}
          />
          <StatusDot
            ok={hookOk}
            label={hookOk === true ? 'Webhooks ready' : hookOk === false ? 'Webhook unset' : 'Webhooks...'}
            detail={hookOk ? 'HMAC secret configured' : 'GITHUB_WEBHOOK_SECRET not set'}
          />
        </div>
      </nav>

      {/* Account Footer */}
      <div className="p-2.5 border-t border-hairline shrink-0">
        {isAuthenticated && user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-control hover:bg-hover transition-colors">
            <div className="flex items-center gap-2 min-w-0">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.username}
                  className="w-6 h-6 rounded-full border border-hairline shrink-0"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-elevated border border-hairline flex items-center justify-center text-[11px] font-medium text-ink shrink-0">
                  {(user.username || 'U')[0].toUpperCase()}
                </div>
              )}
              <span className="text-[12px] font-medium text-ink truncate">
                {user.username}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="p-1.5 rounded-sm text-ink-muted hover:text-critical hover:bg-[var(--mm-critical-soft)] transition-colors cursor-pointer shrink-0"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <Link
            to="/dashboard"
            onClick={onCloseMobile}
            className="flex items-center justify-center h-8 rounded-control bg-elevated border border-hairline text-[12px] font-medium text-ink hover:bg-hover transition-colors"
          >
            Sign in with GitHub
          </Link>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">{content}</div>

      {/* Mobile slide-out drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div className="fixed inset-0 bg-black/60" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
