import { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronDown, Lock, GitBranch, GitPullRequest, Search, Check } from 'lucide-react';
import { cn } from '../../utils/cn';
import { formatRelativeTime, shortSha } from '../../utils/formatters';

function useOutsideClose(ref, onClose) {
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ref, onClose]);
}

export function RepositorySelector({ repos = [], value, onChange, disabled, loading }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  useOutsideClose(wrapRef, () => setOpen(false));

  const selected = repos.find((r) => r.full_name === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((r) => r.full_name.toLowerCase().includes(q));
  }, [repos, query]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative min-w-[220px] max-w-[300px] flex-1">
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => setOpen((v) => !v)}
        className="w-full h-9 px-3 rounded-control bg-elevated border border-hairline hover:border-strong flex items-center justify-between gap-2 text-[13px] text-ink transition-colors disabled:opacity-45 cursor-pointer"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.private ? (
            <Lock className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          ) : (
            <GitBranch className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          )}
          <span className="truncate font-mono text-[12px]">
            {loading ? 'Loading repositories...' : selected ? selected.full_name : 'Select repository'}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-ink-muted shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-10 z-30 w-full min-w-[280px] rounded-panel bg-panel border border-strong shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-2.5 h-9 border-b border-hairline bg-subtle">
            <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search repositories..."
              className="w-full bg-transparent text-[12px] text-ink placeholder:text-ink-disabled focus:outline-none"
            />
          </div>
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-[12px] text-ink-muted text-center">No matching repositories</li>
            ) : (
              filtered.map((repo) => {
                const active = repo.full_name === value;
                return (
                  <li key={repo.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(repo.full_name);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={cn(
                        'w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[12px] transition-colors cursor-pointer',
                        active ? 'bg-elevated text-ink' : 'text-ink-secondary hover:bg-hover'
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {repo.private ? (
                          <Lock className="w-3 h-3 text-ink-muted shrink-0" />
                        ) : (
                          <GitBranch className="w-3 h-3 text-ink-muted shrink-0" />
                        )}
                        <span className="font-mono truncate">{repo.full_name}</span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export function PullRequestSelector({ pulls = [], value, onChange, disabled, loading }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useOutsideClose(wrapRef, () => setOpen(false));

  const selected = pulls.find((p) => String(p.number) === String(value));

  return (
    <div ref={wrapRef} className="relative min-w-[240px] flex-1 max-w-[440px]">
      <button
        type="button"
        disabled={disabled || loading || pulls.length === 0}
        onClick={() => setOpen((v) => !v)}
        className="w-full h-9 px-3 rounded-control bg-elevated border border-hairline hover:border-strong flex items-center justify-between gap-2 text-[13px] text-ink transition-colors disabled:opacity-45 cursor-pointer"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.user?.avatar_url ? (
            <img
              src={selected.user.avatar_url}
              alt={selected.user.login}
              className="w-4 h-4 rounded-full border border-hairline shrink-0"
            />
          ) : (
            <GitPullRequest className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          )}
          <span className="truncate text-[12px]">
            {loading
              ? 'Loading pull requests...'
              : selected
                ? `#${selected.number} — ${selected.title}`
                : pulls.length === 0
                  ? 'No open pull requests'
                  : 'Select pull request'}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-ink-muted shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-10 z-30 w-full min-w-[300px] rounded-panel bg-panel border border-strong shadow-2xl overflow-hidden">
          <ul role="listbox" className="max-h-72 overflow-y-auto divide-y divide-hairline">
            {pulls.map((pr) => {
              const active = String(pr.number) === String(value);
              return (
                <li key={pr.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(String(pr.number));
                      setOpen(false);
                    }}
                    className={cn(
                      'w-full px-3 py-2.5 flex items-start justify-between gap-2.5 text-left transition-colors cursor-pointer',
                      active ? 'bg-elevated' : 'hover:bg-hover'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[12px] font-medium text-ink truncate">
                        <span className="font-mono text-ink-muted mr-1.5">#{pr.number}</span>
                        {pr.title}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-ink-muted font-mono">
                        {pr.user?.avatar_url && (
                          <img
                            src={pr.user.avatar_url}
                            alt={pr.user.login}
                            className="w-3.5 h-3.5 rounded-full border border-hairline"
                          />
                        )}
                        <span>{pr.user?.login}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(pr.created_at)}</span>
                        {pr.head_sha && (
                          <>
                            <span>·</span>
                            <span>{shortSha(pr.head_sha)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-accent shrink-0 mt-1" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
