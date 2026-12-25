import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  History,
  ListChecks,
  FileCode2,
  ClipboardList,
  Coins,
  ArrowLeft,
  Info,
} from 'lucide-react';
import AppShell from '../components/shell/AppShell';
import Badge from '../components/shared/Badge';
import Button from '../components/shared/Button';
import { Input, Select, TabsBar, EmptyState, Skeleton } from '../components/shared/Controls';
import FindingsPanel from '../components/findings/FindingsPanel';
import DiffViewer from '../components/diff/DiffViewer';
import RunSummaryView from '../components/console/RunSummaryView';
import TokenReportView from '../components/console/TokenReportView';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatRelativeTime, getHealthMeta } from '../utils/formatters';
import { cn } from '../utils/cn';

export default function ReviewHistory() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAuthenticated, isVerifying } = useAuth();

  const urlReviewId = searchParams.get('id') || '';
  const urlRepoFilter = searchParams.get('repo') || 'all';

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [repoFilter, setRepoFilter] = useState(urlRepoFilter);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [diffFocusTarget, setDiffFocusTarget] = useState(null);

  useEffect(() => {
    if (isVerifying) return;
    if (!isAuthenticated) {
      navigate('/dashboard');
      return;
    }

    let cancelled = false;
    api
      .get('/api/reviews')
      .then((res) => {
        if (!cancelled) {
          setReviews(res.data || []);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(extractErrorMessage(err, 'Failed to load review history.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isVerifying, navigate]);

  const fetchDetail = useCallback(async (id) => {
    if (!id) {
      setSelectedDetail(null);
      setDetailError('');
      return;
    }
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await api.get(`/api/reviews/${encodeURIComponent(id)}`);
      setSelectedDetail(res.data);
    } catch (err) {
      setSelectedDetail(null);
      setDetailError(extractErrorMessage(err, 'Review not found or inaccessible.'));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchDetail(urlReviewId);
  }, [urlReviewId, isAuthenticated, fetchDetail]);

  const repoOptions = useMemo(() => {
    const set = new Set(reviews.map((r) => r.repo));
    if (urlRepoFilter !== 'all') set.add(urlRepoFilter);
    return Array.from(set).sort();
  }, [reviews, urlRepoFilter]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reviews.filter((r) => {
      if (repoFilter !== 'all' && r.repo !== repoFilter) return false;
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (severityFilter === 'critical' && r.criticalCount === 0) return false;
      if (severityFilter === 'high' && r.highCount === 0) return false;
      if (severityFilter === 'clean' && r.issueCount > 0) return false;
      if (q) {
        const hay = `${r.repo} #${r.prNumber} pr ${r.prNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'health-asc') return (a.healthScore ?? 100) - (b.healthScore ?? 100);
      if (sortBy === 'health-desc') return (b.healthScore ?? 100) - (a.healthScore ?? 100);
      return new Date(b.reviewedAt) - new Date(a.reviewedAt);
    });
  }, [reviews, repoFilter, sourceFilter, severityFilter, searchQuery, sortBy]);

  const selectReview = useCallback(
    (id) => {
      const next = new URLSearchParams(searchParams);
      if (id) next.set('id', id);
      else next.delete('id');
      setSearchParams(next);
      setActiveTab('overview');
      setDiffFocusTarget(null);
    },
    [searchParams, setSearchParams]
  );

  // J / K navigation through review list (ignored when typing)
  useEffect(() => {
    const handler = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey) return;
      if (!filtered.length) return;
      const key = e.key.toLowerCase();
      if (key !== 'j' && key !== 'k') return;
      const curIdx = filtered.findIndex((r) => r.id === urlReviewId);
      const nextIdx =
        key === 'j'
          ? Math.min(filtered.length - 1, curIdx + 1)
          : Math.max(0, curIdx <= 0 ? 0 : curIdx - 1);
      if (filtered[nextIdx]) {
        e.preventDefault();
        selectReview(filtered[nextIdx].id);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [filtered, urlReviewId, selectReview]);

  const handleViewInDiff = (file, line) => {
    setDiffFocusTarget({ file, line });
    setActiveTab('diff');
  };

  const detailTabs = selectedDetail
    ? [
        { id: 'overview', label: 'Overview', icon: ClipboardList },
        { id: 'findings', label: 'Findings', icon: ListChecks, count: selectedDetail.issues?.length || 0 },
        { id: 'diff', label: 'Full diff', icon: FileCode2 },
        { id: 'tokens', label: 'Tokens', icon: Coins },
      ]
    : [];

  return (
    <AppShell
      breadcrumbs={
        selectedDetail
          ? [
              { label: 'History', to: '/history' },
              { label: `${selectedDetail.repo} #${selectedDetail.prNumber}` },
            ]
          : [{ label: 'History' }]
      }
    >
      <div className="flex-1 p-4 lg:p-6 flex flex-col gap-4 max-w-[1600px] w-full mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">Review History</h1>
            <p className="text-[12px] text-ink-muted mt-0.5">
              Inspect past automated and manual pull request reviews. Use <kbd className="font-mono text-[10px] px-1 py-px rounded-sm border border-hairline bg-elevated">J</kbd> / <kbd className="font-mono text-[10px] px-1 py-px rounded-sm border border-hairline bg-elevated">K</kbd> to step through reviews.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted bg-elevated border border-hairline rounded-control px-2.5 py-1">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>History resets on Render restart until persistent storage is attached.</span>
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

        {/* Filter Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search repository or PR number..."
              className="pl-8"
            />
          </div>
          <Select value={repoFilter} onChange={(e) => setRepoFilter(e.target.value)} aria-label="Filter by repository">
            <option value="all">All repositories</option>
            {repoOptions.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
          <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} aria-label="Filter by source">
            <option value="all">All sources</option>
            <option value="webhook">Auto (webhook)</option>
            <option value="manual">Manual</option>
          </Select>
          <Select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} aria-label="Filter by severity">
            <option value="all">All severities</option>
            <option value="critical">Has critical</option>
            <option value="high">Has high</option>
            <option value="clean">Clean (0 issues)</option>
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort reviews">
            <option value="date">Newest first</option>
            <option value="health-asc">Lowest health first</option>
            <option value="health-desc">Highest health first</option>
          </Select>
        </div>

        {/* Master-Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4 flex-1 min-h-[540px]">
          {/* Master List (hidden on mobile when a detail is open) */}
          <div
            className={cn(
              'border border-hairline rounded-panel bg-panel overflow-hidden flex flex-col max-h-[calc(100vh-260px)]',
              urlReviewId ? 'hidden lg:flex' : 'flex'
            )}
          >
            <div className="px-3 py-2 bg-elevated border-b border-hairline text-[10px] font-medium uppercase tracking-wider text-ink-muted flex justify-between">
              <span>Reviews</span>
              <span className="font-mono tabular-nums">{filtered.length}</span>
            </div>

            {isVerifying || loading ? (
              <div className="p-3 space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={History}
                title="No matching reviews"
                description="Run a review from the Console or open a PR on a repo with Auto-Review enabled."
              />
            ) : (
              <ul className="overflow-y-auto divide-y divide-hairline">
                {filtered.map((rev) => {
                  const active = rev.id === urlReviewId;
                  const hMeta = getHealthMeta(rev.healthScore);
                  return (
                    <li key={rev.id}>
                      <button
                        type="button"
                        onClick={() => selectReview(rev.id)}
                        className={cn(
                          'w-full px-3.5 py-3 text-left transition-colors cursor-pointer space-y-1.5',
                          active ? 'bg-elevated' : 'hover:bg-hover/60'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] font-medium text-ink truncate">
                            {rev.repo}
                          </span>
                          <Badge tone={rev.source === 'webhook' ? 'accent' : 'neutral'}>
                            {rev.source === 'webhook' ? 'Auto' : 'Manual'}
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          <span className="text-ink-muted">#{rev.prNumber}</span>
                          <div className="flex items-center gap-2">
                            {rev.criticalCount > 0 && (
                              <span style={{ color: 'var(--mm-critical)' }}>{rev.criticalCount}C</span>
                            )}
                            {rev.highCount > 0 && (
                              <span style={{ color: 'var(--mm-high)' }}>{rev.highCount}H</span>
                            )}
                            <span style={{ color: hMeta.colorVar }}>{rev.healthScore}/100</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1 rounded-full bg-canvas overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${rev.healthScore}%`, backgroundColor: hMeta.colorVar }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-ink-disabled shrink-0">
                            {formatRelativeTime(rev.reviewedAt)}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Detail Pane */}
          <div
            className={cn(
              'border border-hairline rounded-panel bg-panel overflow-hidden flex flex-col min-w-0',
              !urlReviewId ? 'hidden lg:flex' : 'flex'
            )}
          >
            {urlReviewId && (
              <div className="lg:hidden px-3 py-2 border-b border-hairline bg-elevated">
                <Button variant="ghost" size="sm" onClick={() => selectReview('')}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to list
                </Button>
              </div>
            )}

            {detailLoading ? (
              <div className="p-5 space-y-3">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : detailError ? (
              <EmptyState
                icon={History}
                title="Unable to open review"
                description={detailError}
                action={
                  <Button variant="secondary" size="sm" onClick={() => selectReview('')}>
                    Clear selection
                  </Button>
                }
              />
            ) : !selectedDetail ? (
              <EmptyState
                icon={Search}
                title="Select a review to inspect"
                description="Choose any record from the left list to explore summary, findings, full diff, and token costs."
              />
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-5 pt-4 pb-3 border-b border-hairline bg-subtle flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[16px] font-semibold text-ink font-mono truncate">
                        {selectedDetail.repo} #{selectedDetail.prNumber}
                      </h2>
                      <Badge tone={selectedDetail.source === 'webhook' ? 'accent' : 'neutral'}>
                        {selectedDetail.source === 'webhook' ? 'Auto' : 'Manual'}
                      </Badge>
                    </div>
                    <p className="text-[11px] font-mono text-ink-muted mt-0.5">
                      {new Date(selectedDetail.reviewedAt).toLocaleString()}
                    </p>
                  </div>
                  <div
                    className="font-mono text-[14px] font-semibold tabular-nums px-2.5 py-1 rounded-control border"
                    style={{
                      color: getHealthMeta(selectedDetail.healthScore).colorVar,
                      backgroundColor: getHealthMeta(selectedDetail.healthScore).softVar,
                      borderColor: getHealthMeta(selectedDetail.healthScore).borderVar,
                    }}
                  >
                    {selectedDetail.healthScore}/100
                  </div>
                </div>

                <TabsBar
                  tabs={detailTabs}
                  activeId={activeTab}
                  onChange={setActiveTab}
                  className="px-4"
                />

                <div className="flex-1 overflow-y-auto p-5">
                  {activeTab === 'overview' && (
                    <RunSummaryView
                      repo={selectedDetail.repo}
                      prNumber={selectedDetail.prNumber}
                      healthScore={selectedDetail.healthScore}
                      issues={selectedDetail.issues}
                      prSummary={selectedDetail.prSummary}
                      source={selectedDetail.source}
                      reviewedAt={selectedDetail.reviewedAt}
                      commentUrl={selectedDetail.commentUrl}
                      reviewId={selectedDetail.id}
                      parseWarnings={selectedDetail.parseWarnings}
                      truncated={selectedDetail.truncated}
                      skippedFiles={selectedDetail.skippedFiles}
                    />
                  )}
                  {activeTab === 'findings' && (
                    <FindingsPanel
                      issues={selectedDetail.issues}
                      diffText={selectedDetail.diffText}
                      repo={selectedDetail.repo}
                      prNumber={selectedDetail.prNumber}
                      onViewInDiff={handleViewInDiff}
                    />
                  )}
                  {activeTab === 'diff' && (
                    <DiffViewer
                      diffText={selectedDetail.diffText}
                      issues={selectedDetail.issues}
                      skippedFiles={selectedDetail.skippedFiles}
                      truncated={selectedDetail.truncated}
                      repo={selectedDetail.repo}
                      prNumber={selectedDetail.prNumber}
                      focusTarget={diffFocusTarget}
                    />
                  )}
                  {activeTab === 'tokens' && (
                    <TokenReportView tokenReport={selectedDetail.tokenReport} />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
