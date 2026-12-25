import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Terminal,
  History,
  BarChart3,
  Database,
  LogOut,
  Moon,
  Sun,
  Monitor,
  Copy,
  CornerDownLeft,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { WEBHOOK_URL } from '../../config/env';
import { copyToClipboard } from '../../utils/formatters';
import { cn } from '../../utils/cn';

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { logout, isAuthenticated } = useAuth();
  const { setPreference } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  const items = useMemo(() => {
    const base = [
      { id: 'nav-console', label: 'Go to Console', hint: 'G D', icon: Terminal, run: () => navigate('/dashboard') },
      { id: 'nav-history', label: 'Go to Review History', hint: 'G H', icon: History, run: () => navigate('/history') },
      { id: 'nav-team', label: 'Go to Team Health', hint: 'G T', icon: BarChart3, run: () => navigate('/team') },
      { id: 'nav-repos', label: 'Go to Repositories', hint: 'G R', icon: Database, run: () => navigate('/repos') },
      {
        id: 'copy-webhook',
        label: 'Copy webhook endpoint URL',
        hint: 'Copy',
        icon: Copy,
        run: async () => {
          await copyToClipboard(WEBHOOK_URL);
          toast.success('Webhook endpoint URL copied');
        },
      },
      { id: 'theme-dark', label: 'Theme: Dark graphite', icon: Moon, run: () => setPreference('dark') },
      { id: 'theme-light', label: 'Theme: Light', icon: Sun, run: () => setPreference('light') },
      { id: 'theme-system', label: 'Theme: System', icon: Monitor, run: () => setPreference('system') },
    ];
    if (isAuthenticated) {
      base.push({
        id: 'logout',
        label: 'Sign out of MergeMind',
        icon: LogOut,
        run: async () => {
          await logout();
          navigate('/');
        },
      });
    }
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((i) => i.label.toLowerCase().includes(q));
  }, [query, navigate, setPreference, logout, isAuthenticated]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setQuery('');
    setActiveIdx(0);
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
      handleClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/60"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-lg rounded-panel bg-panel border border-strong shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-3.5 h-11 border-b border-hairline">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Type a command or destination..."
            className="w-full bg-transparent text-[13px] text-ink placeholder:text-ink-disabled focus:outline-none"
          />
          <kbd className="text-[10px] font-mono text-ink-muted px-1.5 py-0.5 rounded-sm border border-hairline bg-elevated">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto py-1.5">
          {items.length === 0 ? (
            <p className="text-[12px] text-ink-muted text-center py-6">No matching commands.</p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.run();
                    handleClose();
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 h-9 text-[13px] transition-colors cursor-pointer',
                    active ? 'bg-elevated text-ink' : 'text-ink-secondary hover:bg-hover'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-3.5 h-3.5 text-ink-muted" />
                    <span>{item.label}</span>
                  </span>
                  {item.hint ? (
                    <kbd className="text-[10px] font-mono text-ink-muted px-1.5 py-0.5 rounded-sm border border-hairline bg-subtle">
                      {item.hint}
                    </kbd>
                  ) : active ? (
                    <CornerDownLeft className="w-3 h-3 text-ink-muted" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
