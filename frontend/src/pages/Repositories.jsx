import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Lock,
  GitBranch,
  RefreshCw,
  Copy,
  Check,
  Database,
} from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '../components/shell/AppShell';
import Button from '../components/shared/Button';
import Badge from '../components/shared/Badge';
import { Input, Select, Skeleton, EmptyState } from '../components/shared/Controls';
import { useAuth } from '../context/AuthContext';
import { useHealthStatus } from '../hooks/useHealthStatus';
import { api, extractErrorMessage } from '../services/api';
import { WEBHOOK_URL } from '../config/env';
import { copyToClipboard } from '../utils/formatters';
import { cn } from '../utils/cn';

async function mapWithConcurrency(items, limit, worker) {
  const results = {};
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      results[current.full_name] = await worker(current);
    }
  });
  await Promise.all(runners);
  return results;
}

export default function Repositories() {
  const navigate = useNavigate();
  const { isAuthenticated, isVerifying } = useAuth();
  const { health } = useHealthStatus();

  const [repos, setRepos] = useState([]);
  const [statuses, setStatuses] = useState({}); // full_name -> { loading, enabled, hookId, events, url, serverSecretReady, error }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedRepo, setSelectedRepo] = useState('');

  const [query, setQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [hookFilter, setHookFilter] = useState('all');
  const [savingMap, setSavingMap] = useState({});
  const [bulkBusy, setBulkBusy] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadRepoStatuses = useCallback(async (repoList) => {
    const initial = {};
    repoList.forEach((r) => {
      initial[r.full_name] = { loading: true, enabled: false, events: [], error: '' };
    });
    setStatuses(initial);

    // Check only first 24 recently-updated repos automatically to stay well under rate limits.
    const batch = repoList.slice(0, 24);
    const results = await mapWithConcurrency(batch, 4, async (repo) => {
      try {
        const res = await api.get(
          `/api/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}/webhook`
        );
        return {
          loading: false,
          enabled: Boolean(res.data?.enabled),
          hookId: res.data?.hookId || null,
          active: Boolean(res.data?.active),
          events: res.data?.events || [],
          url: res.data?.url || WEBHOOK_URL,
          serverSecretReady: res.data?.serverSecretReady !== false,
          error: '',
        };
      } catch (err) {
        return {
          loading: false,
          enabled: false,
          hookId: null,
          events: [],
          url: WEBHOOK_URL,
          serverSecretReady: true,
          error: extractErrorMessage(err, 'Admin access required'),
        };
      }
    });

    setStatuses((prev) => {
      const next = { ...prev, ...results };
      for (const r of repoList.slice(24)) {
        next[r.full_name] = { loading: false, enabled: false, events: [], unchecked: true, error: '' };
      }
      return next;
    });
  }, []);

  const fetchRepos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/repos');
      const list = res.data || [];
      setRepos(list);
      if (list.length > 0 && !selectedRepo) setSelectedRepo(list[0].full_name);
      await loadRepoStatuses(list);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch GitHub repositories.'));
    } finally {
      setLoading(false);
    }
  }, [loadRepoStatuses, selectedRepo]);

  useEffect(() => {
    if (isVerifying) return;
    if (!isAuthenticated) {
      navigate('/dashboard');
      return;
    }
    fetchRepos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isVerifying, navigate]);

  const toggleWebhook = async (repo, targetEnabled) => {
    setSavingMap((m) => ({ ...m, [repo.full_name]: true }));
    const endpoint = `/api/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}/webhook`;
    try {
      const res = targetEnabled ? await api.post(endpoint) : await api.delete(endpoint);
      setStatuses((prev) => ({
        ...prev,
        [repo.full_name]: {
          loading: false,
          enabled: Boolean(res.data?.enabled ?? targetEnabled),
          hookId: res.data?.hookId || null,
          active: Boolean(res.data?.active ?? targetEnabled),
          events: targetEnabled ? ['pull_request', 'issue_comment'] : [],
          url: res.data?.url || WEBHOOK_URL,
          serverSecretReady: true,
          error: '',
        },
      }));
      return { ok: true };
    } catch (err) {
      const msg = extractErrorMessage(err, 'Permission denied or GitHub error');
      setStatuses((prev) => ({
        ...prev,
        [repo.full_name]: { ...prev[repo.full_name], loading: false, error: msg },
      }));
      return { ok: false, error: msg };
    } finally {
      setSavingMap((m) => ({ ...m, [repo.full_name]: false }));
    }
  };

  const handleBulkEnable = async (targets) => {
    if (!targets.length || bulkBusy) return;
    setBulkBusy(true);
    let okCount = 0;
    let failCount = 0;
    await mapWithConcurrency(targets, 2, async (repo) => {
      const res = await toggleWebhook(repo, true);
      if (res.ok) okCount++;
      else failCount++;
    });
    setBulkBusy(false);
    toast.success(`Bulk update complete: ${okCount} enabled${failCount ? `, ${failCount} failed` : ''}`);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return repos.filter((r) => {
      if (visibilityFilter === 'private' && !r.private) return false;
      if (visibilityFilter === 'public' && r.private) return false;
      const st = statuses[r.full_name];
      if (hookFilter === 'active' && !st?.enabled) return false;
      if (hookFilter === 'inactive' && st?.enabled) return false;
      if (q && !r.full_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [repos, statuses, query, visibilityFilter, hookFilter]);

  const activeRepoObj = repos.find((r) => r.full_name === selectedRepo) || null;
  const activeStatus = activeRepoObj ? statuses[activeRepoObj.full_name] : null;

  const handleCopyUrl = async () => {
    await copyToClipboard(activeStatus?.url || WEBHOOK_URL);
    setCopiedUrl(true);
    toast.success('Webhook endpoint URL copied');
    setTimeout(() => setCopiedUrl(false), 1500);
  };

  return (
    <AppShell breadcrumbs={[{ label: 'Repositories' }]}>
      <div className="flex-1 p-4 lg:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">Repositories</h1>
            <p className="text-[12px] text-ink-muted mt-0.5">
              Manage per-repository webhook auto-review settings and verify backend readiness.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={bulkBusy || filtered.length === 0}
              onClick={() => handleBulkEnable(filtered.filter((r) => !statuses[r.full_name]?.enabled).slice(0, 5))}
              title="Sequentially calls per-repository webhook endpoint (max 5 per click)"
            >
              {bulkBusy ? 'Enabling...' : 'Enable visible (up to 5)'}
            </Button>
            <Button variant="secondary" size="sm" onClick={fetchRepos} disabled={loading}>
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        {error && (
          <div
            className="px-3.5 py-2 rounded-control border text-[12px]"
            style={{
              backgroundColor: 'var(--mm-critical-soft)',
              borderColor: 'var(--mm-critical-border)',
              color: 'var(--mm-critical)',
            }}
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search repositories..." className="pl-8" />
          </div>
          <Select value={visibilityFilter} onChange={(e) => setVisibilityFilter(e.target.value)} aria-label="Filter visibility">
            <option value="all">All visibility</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </Select>
          <Select value={hookFilter} onChange={(e) => setHookFilter(e.target.value)} aria-label="Filter webhook state">
            <option value="all">All webhook states</option>
            <option value="active">Auto-review active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start">
          {/* Repo Table */}
          <div className="border border-hairline rounded-panel bg-panel overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-2">
                {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-11 w-full" />)}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState icon={Database} title="No matching repositories" description="Try clearing search or filter selections." />
            ) : (
              <div className="divide-y divide-hairline max-h-[600px] overflow-y-auto">
                {filtered.map((repo) => {
                  const st = statuses[repo.full_name];
                  const active = repo.full_name === selectedRepo;
                  const saving = Boolean(savingMap[repo.full_name]);
                  return (
                    <div
                      key={repo.id}
                      onClick={() => setSelectedRepo(repo.full_name)}
                      className={cn(
                        'px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors',
                        active ? 'bg-elevated' : 'hover:bg-hover/60'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {repo.private ? (
                          <Lock className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        ) : (
                          <GitBranch className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-mono text-[12px] text-ink font-medium truncate">
                            {repo.full_name}
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            {st?.loading
                              ? 'Checking webhook...'
                              : st?.error
                                ? st.error
                                : st?.enabled
                                  ? `${st.events?.length || 2} events active`
                                  : st?.unchecked
                                    ? 'Click to check / manage'
                                    : 'Not enabled'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(st?.enabled)}
                          aria-label={`Toggle auto-review for ${repo.full_name}`}
                          disabled={saving || st?.loading}
                          onClick={async () => {
                            const res = await toggleWebhook(repo, !st?.enabled);
                            if (res.ok) toast.success(`${repo.full_name}: ${!st?.enabled ? 'enabled' : 'disabled'}`);
                            else toast.error(res.error);
                          }}
                          className={cn(
                            'relative w-9 h-5 rounded-full transition-colors duration-150 cursor-pointer disabled:opacity-45 border',
                            st?.enabled ? 'bg-accent border-accent' : 'bg-elevated border-strong'
                          )}
                        >
                          <span
                            className={cn(
                              'block w-3.5 h-3.5 rounded-full bg-white transition-transform duration-150',
                              st?.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                            )}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detail + System Diagnostics */}
          <div className="space-y-4">
            <div className="border border-hairline rounded-panel bg-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">Repository webhook detail</h2>
                {activeStatus && (
                  <Badge tone={activeStatus.enabled ? 'accent' : 'neutral'}>
                    {activeStatus.enabled ? 'Active' : 'Inactive'}
                  </Badge>
                )}
              </div>

              {!activeRepoObj ? (
                <p className="text-[12px] text-ink-muted">Select a repository from the list.</p>
              ) : (
                <div className="space-y-3 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-ink truncate">{activeRepoObj.full_name}</span>
                    <Badge>{activeRepoObj.private ? 'Private' : 'Public'}</Badge>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] text-ink-muted">Webhook endpoint</div>
                    <div className="flex items-center gap-1.5 bg-elevated border border-hairline rounded-control px-2.5 py-1.5">
                      <span className="font-mono text-[11px] text-ink truncate flex-1">
                        {activeStatus?.url || WEBHOOK_URL}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="text-ink-muted hover:text-ink cursor-pointer"
                        aria-label="Copy webhook URL"
                      >
                        {copiedUrl ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-elevated border border-hairline rounded-control px-2.5 py-2">
                      <div className="text-ink-muted">Webhook ID</div>
                      <div className="font-mono text-ink mt-0.5">{activeStatus?.hookId || '—'}</div>
                    </div>
                    <div className="bg-elevated border border-hairline rounded-control px-2.5 py-2">
                      <div className="text-ink-muted">Server secret</div>
                      <div className={cn('font-mono mt-0.5', health?.webhooksConfigured ? 'text-accent' : 'text-medium')}>
                        {health?.webhooksConfigured ? 'Configured' : 'Unset'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] text-ink-muted">Events</div>
                    <div className="flex gap-1.5 flex-wrap">
                      {(activeStatus?.events?.length ? activeStatus.events : ['pull_request', 'issue_comment']).map((ev) => (
                        <Badge key={ev}>{ev}</Badge>
                      ))}
                    </div>
                  </div>

                  {activeStatus?.error && (
                    <div
                      className="px-3 py-2 rounded-control border text-[11px]"
                      style={{
                        backgroundColor: 'var(--mm-medium-soft)',
                        borderColor: 'var(--mm-medium-border)',
                        color: 'var(--mm-medium)',
                      }}
                    >
                      {activeStatus.error} — Enabling or disabling webhooks requires repository admin access.
                    </div>
                  )}

                  <div className="text-[11px] text-ink-muted leading-relaxed pt-2 border-t border-hairline space-y-1">
                    <p>• Draft pull requests are skipped until marked ready for review.</p>
                    <p>• Comment <code className="font-mono text-ink">@mergemind review</code> on a PR to re-run (owners/collaborators only).</p>
                  </div>
                </div>
              )}
            </div>

            {/* System Diagnostics from /healthz (Zero Secrets) */}
            <div className="border border-hairline rounded-panel bg-panel p-4 space-y-2.5 text-[12px]">
              <h2 className="text-[13px] font-semibold text-ink">System diagnostics</h2>
              <div className="divide-y divide-hairline font-mono text-[11px]">
                {[
                  ['API', health?.status === 'ok' ? `ok (v${health.version})` : 'Checking...'],
                  ['OAuth', health?.oauthConfigured ? 'Configured' : 'Missing'],
                  ['Webhook HMAC', health?.webhooksConfigured ? 'Configured' : 'Missing'],
                  ['LLM', health?.llm ? `${health.llm.provider} · ${health.llm.model}` : '—'],
                  ['RAG', health?.rag?.configured ? `Enabled (${health.rag.embeddingProvider})` : 'Disabled'],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-ink-muted font-sans">{label}</span>
                    <span className="text-ink truncate">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
