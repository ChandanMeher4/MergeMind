import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Loader2,
  GitBranch,
  ExternalLink,
  AlertCircle,
  FileCode2,
  ListChecks,
  Terminal,
  Coins,
  ClipboardList,
} from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '../components/shell/AppShell';
import Button from '../components/shared/Button';
import { TabsBar, EmptyState, Skeleton } from '../components/shared/Controls';
import { RepositorySelector, PullRequestSelector } from '../components/console/SearchableSelectors';
import WebhookPopover from '../components/console/WebhookPopover';
import PipelineTimeline from '../components/console/PipelineTimeline';
import { PIPELINE_STAGES, deriveStageIndex } from '../utils/pipelineStages';
import ActivityLogView from '../components/console/ActivityLogView';
import RunSummaryView from '../components/console/RunSummaryView';
import TokenReportView from '../components/console/TokenReportView';
import FindingsPanel from '../components/findings/FindingsPanel';
import DiffViewer from '../components/diff/DiffViewer';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { createReviewSocket } from '../services/socket';
import { mergeChunkDiffs } from '../utils/diffParser';
import { countIssuesBySeverity, computeLiveHealthScore } from '../utils/reviewFilters';
import { formatRelativeTime, shortSha, getHealthMeta, buildGitHubPrUrl } from '../utils/formatters';
import { cn } from '../utils/cn';

export default function Dashboard() {
  const { token, isAuthenticated, isVerifying, loginUrl } = useAuth();

  const [socketState, setSocketState] = useState('disconnected'); // disconnected | connected | error
  const [lastEventTime, setLastEventTime] = useState('');
  const [repos, setRepos] = useState([]);
  const [pulls, setPulls] = useState([]);
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);
  const [isLoadingPulls, setIsLoadingPulls] = useState(false);
  const [dataError, setDataError] = useState('');

  const [selectedRepo, setSelectedRepo] = useState('');
  const [selectedPr, setSelectedPr] = useState('');

  const [autoReview, setAutoReview] = useState({
    loading: false,
    saving: false,
    enabled: false,
    url: '',
    serverSecretReady: true,
    error: '',
  });

  // Live review state
  const [runState, setRunState] = useState('idle'); // idle | running | complete | error
  const [statusText, setStatusText] = useState('');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState([]);
  const [issues, setIssues] = useState([]);
  const [chunkDiffs, setChunkDiffs] = useState([]);
  const [healthScore, setHealthScore] = useState(null);
  const [commentUrl, setCommentUrl] = useState(null);
  const [reviewId, setReviewId] = useState(null);
  const [tokenReport, setTokenReport] = useState(null);
  const [stageDurations, setStageDurations] = useState({});
  const [activeTab, setActiveTab] = useState('findings');
  const [diffFocusTarget, setDiffFocusTarget] = useState(null);
  const [rateLimitWait, setRateLimitWait] = useState(0);
  const [infoNotice, setInfoNotice] = useState('');

  const socketRef = useRef(null);
  const activeRunRef = useRef({ repo: '' });
  const stageTimingRef = useRef({ stageIdx: -1, startedAt: 0 });

  const authErrorParam = new URLSearchParams(window.location.search).get('authError');

  // 1. Fetch user repos
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    api
      .get('/api/repos')
      .then((res) => {
        if (cancelled) return;
        const list = res.data || [];
        setRepos(list);
        setDataError('');
      })
      .catch((err) => {
        if (!cancelled) setDataError(extractErrorMessage(err, 'Failed to load repositories.'));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRepos(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // 2. Fetch open PRs + webhook status when selectedRepo changes
  useEffect(() => {
    if (!isAuthenticated || !selectedRepo) return;
    const repoObj = repos.find((r) => r.full_name === selectedRepo);
    if (!repoObj) return;

    let cancelled = false;
    const base = `/api/repos/${encodeURIComponent(repoObj.owner.login)}/${encodeURIComponent(repoObj.name)}`;

    api
      .get(`${base}/pulls`)
      .then((res) => {
        if (cancelled) return;
        const list = res.data || [];
        setPulls(list);
        setDataError('');
        setSelectedPr(list.length > 0 ? String(list[0].number) : '');
      })
      .catch((err) => {
        if (!cancelled) setDataError(extractErrorMessage(err, 'Failed to load pull requests.'));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPulls(false);
      });

    api
      .get(`${base}/webhook`)
      .then((res) => {
        if (cancelled) return;
        setAutoReview({
          loading: false,
          saving: false,
          enabled: Boolean(res.data?.enabled),
          url: res.data?.url || '',
          serverSecretReady: res.data?.serverSecretReady !== false,
          error: '',
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setAutoReview({
          loading: false,
          saving: false,
          enabled: false,
          url: '',
          serverSecretReady: true,
          error: extractErrorMessage(err, 'Admin access required to manage webhooks.'),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRepo, isAuthenticated, repos]);

  // 3. Single authenticated Socket.io connection per session (NEVER tied to selectedRepo/selectedPr)
  useEffect(() => {
    if (!token) return;

    const socket = createReviewSocket(token);
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketState('connected');
      if (activeRunRef.current.repo) {
        socket.emit('subscribe-repo', activeRunRef.current.repo);
      }
    });

    socket.on('disconnect', () => setSocketState('disconnected'));
    socket.on('connect_error', () => setSocketState('error'));

    socket.on('review-update', (data) => {
      const now = Date.now();
      const timeLabel = new Date(now).toLocaleTimeString('en-GB', { hour12: false });
      setLastEventTime(timeLabel);

      if (data.status) setStatusText(data.status);
      if (typeof data.progress === 'number') setProgress(data.progress);
      if (data.healthScore != null) setHealthScore(data.healthScore);
      if (data.commentUrl) setCommentUrl(data.commentUrl);
      if (data.reviewId) setReviewId(data.reviewId);
      if (data.tokenReport) setTokenReport(data.tokenReport);

      if (data.log) {
        setLogs((prev) => [...prev, { time: timeLabel, text: data.log, isError: Boolean(data.isError) }]);
      }
      if (data.chunkDiff) {
        setChunkDiffs((prev) => [...prev, data.chunkDiff]);
      }
      if (Array.isArray(data.newReviews) && data.newReviews.length > 0) {
        setIssues((prev) => [...prev, ...data.newReviews]);
      }

      // Measure real elapsed time between observed pipeline stages (never fabricated).
      const nextStageIdx = deriveStageIndex(data.progress ?? 0, data.status || '');
      const prevTiming = stageTimingRef.current;
      if (nextStageIdx !== prevTiming.stageIdx && nextStageIdx >= 0) {
        if (prevTiming.stageIdx >= 0 && prevTiming.startedAt > 0) {
          const prevId = PIPELINE_STAGES[prevTiming.stageIdx]?.id;
          if (prevId) {
            const elapsed = now - prevTiming.startedAt;
            setStageDurations((old) => ({ ...old, [prevId]: elapsed }));
          }
        }
        stageTimingRef.current = { stageIdx: nextStageIdx, startedAt: now };
      }

      if (data.isError) {
        setRunState('error');
        setInfoNotice('');
      } else if (data.progress === 100) {
        const finalId = PIPELINE_STAGES[5].id;
        if (prevTiming.stageIdx === 5 && prevTiming.startedAt > 0) {
          const elapsed = now - prevTiming.startedAt;
          setStageDurations((old) => ({ ...old, [finalId]: elapsed }));
        }
        setRunState('complete');
        setInfoNotice('');
        if (data.reviewId) {
          // Hydrate exact saved token report from History API once complete.
          api
            .get(`/api/reviews/${encodeURIComponent(data.reviewId)}`)
            .then((res) => {
              if (res.data?.tokenReport) setTokenReport(res.data.tokenReport);
            })
            .catch(() => {});
        }
      } else {
        setRunState('running');
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketState('disconnected');
    };
  }, [token]);

  // 4. Room subscribe/unsubscribe without tearing down socket
  useEffect(() => {
    const socket = socketRef.current;
    const prevRepo = activeRunRef.current.repo;
    if (socket?.connected && prevRepo && prevRepo !== selectedRepo) {
      socket.emit('unsubscribe-repo', prevRepo);
    }
    activeRunRef.current.repo = selectedRepo;
    if (socket?.connected && selectedRepo) {
      socket.emit('subscribe-repo', selectedRepo);
    }
  }, [selectedRepo]);

  // Countdown for 429 rate-limit waits
  useEffect(() => {
    if (rateLimitWait <= 0) return;
    const id = setInterval(() => setRateLimitWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [rateLimitWait]);

  const handleRepoChange = (nextRepo) => {
    setSelectedRepo(nextRepo);
    setSelectedPr('');
    setPulls([]);
    setDataError('');
    if (nextRepo && isAuthenticated) {
      setIsLoadingPulls(true);
      setAutoReview({ loading: true, saving: false, enabled: false, url: '', serverSecretReady: true, error: '' });
    } else {
      setIsLoadingPulls(false);
      setAutoReview({ loading: false, saving: false, enabled: false, url: '', serverSecretReady: true, error: '' });
    }
  };

  const handleToggleAutoReview = async () => {
    const repoObj = repos.find((r) => r.full_name === selectedRepo);
    if (!repoObj || autoReview.saving) return;

    const target = !autoReview.enabled;
    setAutoReview((prev) => ({ ...prev, saving: true, error: '' }));
    const endpoint = `/api/repos/${encodeURIComponent(repoObj.owner.login)}/${encodeURIComponent(repoObj.name)}/webhook`;

    try {
      const res = target ? await api.post(endpoint) : await api.delete(endpoint);
      setAutoReview((prev) => ({
        ...prev,
        saving: false,
        enabled: Boolean(res.data?.enabled ?? target),
        error: '',
      }));
      toast.success(target ? `Auto-review enabled for ${selectedRepo}` : `Auto-review disabled for ${selectedRepo}`);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to update repository webhook.');
      setAutoReview((prev) => ({ ...prev, saving: false, error: msg }));
      toast.error(msg);
    }
  };

  const handleRunReview = async () => {
    if (!selectedRepo || !selectedPr || rateLimitWait > 0) return;

    setRunState('running');
    setProgress(5);
    setStatusText('Queuing manual review...');
    setLogs([
      {
        time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
        text: `Triggered manual review for ${selectedRepo}#${selectedPr}`,
        isError: false,
      },
    ]);
    setIssues([]);
    setChunkDiffs([]);
    setHealthScore(null);
    setCommentUrl(null);
    setReviewId(null);
    setTokenReport(null);
    setStageDurations({});
    setDiffFocusTarget(null);
    setInfoNotice('');
    stageTimingRef.current = { stageIdx: 0, startedAt: Date.now() };

    try {
      await api.post('/api/trigger-review', {
        repository: { full_name: selectedRepo },
        pull_request: { number: Number(selectedPr) },
      });
    } catch (err) {
      const status = err.response?.status;
      const msg = extractErrorMessage(err, 'Failed to trigger review.');
      if (status === 409) {
        // Already running is an informative state, not a red failure.
        setInfoNotice(`A review for ${selectedRepo}#${selectedPr} is already running. Listening for updates...`);
        setRunState('running');
        return;
      }
      if (status === 429) {
        const retry = Number(err.response?.data?.retryAfterSec) || 60;
        setRateLimitWait(retry);
        setInfoNotice(`Rate limit reached. You can retry in ${retry}s.`);
      }
      setRunState('error');
      setStatusText(msg);
      setLogs((prev) => [
        ...prev,
        { time: new Date().toLocaleTimeString('en-GB', { hour12: false }), text: msg, isError: true },
      ]);
    }
  };

  const handleViewInDiff = (file, line) => {
    setDiffFocusTarget({ file, line });
    setActiveTab('diff');
  };

  const visibleRepos = isAuthenticated ? repos : [];
  const visiblePulls = isAuthenticated && selectedRepo ? pulls : [];
  const selectedPrObj = visiblePulls.find((p) => String(p.number) === String(selectedPr));
  const combinedDiff = useMemo(() => mergeChunkDiffs(chunkDiffs), [chunkDiffs]);
  const counts = useMemo(() => countIssuesBySeverity(issues), [issues]);
  const effectiveScore = healthScore !== null ? healthScore : issues.length > 0 ? computeLiveHealthScore(issues) : null;
  const hMeta = effectiveScore !== null ? getHealthMeta(effectiveScore) : null;
  const activeStageIndex = deriveStageIndex(progress, statusText);
  const prUrl = buildGitHubPrUrl(selectedRepo, selectedPr);

  const breadcrumbs = selectedRepo
    ? [{ label: 'Console', to: '/dashboard' }, { label: selectedRepo }]
    : [{ label: 'Console' }];

  const footerStatus = (
    <div className="flex items-center gap-3 min-w-0">
      <span className="inline-flex items-center gap-1.5">
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{
            backgroundColor:
              isAuthenticated && token && socketState === 'connected'
                ? 'var(--mm-accent)'
                : token
                  ? 'var(--mm-medium)'
                  : 'var(--mm-text-disabled)',
          }}
        />
        {!isAuthenticated
          ? 'Not signed in'
          : socketState === 'connected'
            ? 'WebSocket live'
            : socketState === 'error'
              ? 'WebSocket reconnecting'
              : 'WebSocket disconnected'}
      </span>
      {lastEventTime && (
        <span className="text-ink-disabled hidden sm:inline">Last event {lastEventTime}</span>
      )}
    </div>
  );

  const tabs = [
    { id: 'findings', label: 'Findings', icon: ListChecks, count: issues.length },
    { id: 'diff', label: 'Changed diff', icon: FileCode2 },
    { id: 'summary', label: 'Run summary', icon: ClipboardList },
    { id: 'activity', label: 'Activity log', icon: Terminal, count: logs.length },
    { id: 'tokens', label: 'Tokens', icon: Coins },
  ];

  return (
    <AppShell breadcrumbs={breadcrumbs} footerStatus={footerStatus}>
      <div className="flex-1 p-4 lg:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {authErrorParam && (
          <div
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-control border text-[12px]"
            style={{
              backgroundColor: 'var(--mm-critical-soft)',
              borderColor: 'var(--mm-critical-border)',
              color: 'var(--mm-critical)',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            GitHub authentication failed: {authErrorParam}
          </div>
        )}

        {/* Unauthenticated State */}
        {isVerifying ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-12 w-full" />
            <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-4">
              <Skeleton className="h-72" />
              <Skeleton className="h-96" />
            </div>
          </div>
        ) : !isAuthenticated ? (
          <div className="border border-hairline rounded-panel bg-panel p-8 max-w-lg mx-auto mt-12">
            <EmptyState
              icon={GitBranch}
              title="Connect your GitHub account"
              description="Sign in with GitHub OAuth to browse repositories, trigger manual reviews, and enable one-click webhook auto-review."
              action={
                <a href={loginUrl}>
                  <Button variant="primary" size="lg">
                    Sign in with GitHub
                  </Button>
                </a>
              }
            />
          </div>
        ) : (
          <>
            {/* Top Control Bar: Manual Action visually separated from Auto-Review switch */}
            <div className="flex flex-col xl:flex-row xl:items-center gap-3 pb-4 border-b border-hairline">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                <RepositorySelector
                  repos={visibleRepos}
                  value={selectedRepo}
                  onChange={handleRepoChange}
                  loading={isLoadingRepos}
                />
                <PullRequestSelector
                  pulls={visiblePulls}
                  value={selectedPr}
                  onChange={setSelectedPr}
                  disabled={!selectedRepo}
                  loading={isLoadingPulls}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {/* Explicit Manual Review Action */}
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleRunReview}
                  disabled={runState === 'running' || !selectedRepo || !selectedPr || rateLimitWait > 0}
                >
                  {runState === 'running' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Reviewing...
                    </>
                  ) : rateLimitWait > 0 ? (
                    `Wait ${rateLimitWait}s`
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Run review
                    </>
                  )}
                </Button>

                {selectedRepo && (
                  <div className="flex items-center gap-2.5 pl-3 border-l border-hairline">
                    <span className="text-[12px] text-ink-secondary whitespace-nowrap">
                      Auto-review{' '}
                      <span
                        className="font-mono text-[11px] font-medium"
                        style={{ color: autoReview.enabled ? 'var(--mm-accent)' : 'var(--mm-text-muted)' }}
                      >
                        {autoReview.loading ? '...' : autoReview.enabled ? 'ON' : 'OFF'}
                      </span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoReview.enabled}
                      aria-label="Toggle automatic webhook reviews for selected repository"
                      disabled={autoReview.loading || autoReview.saving}
                      onClick={handleToggleAutoReview}
                      className={cn(
                        'relative w-9 h-5 rounded-full transition-colors duration-150 cursor-pointer disabled:opacity-45 shrink-0 border',
                        autoReview.enabled
                          ? 'bg-accent border-accent'
                          : 'bg-elevated border-strong'
                      )}
                    >
                      <span
                        className={cn(
                          'block w-3.5 h-3.5 rounded-full bg-white transition-transform duration-150 translate-y-0',
                          autoReview.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                        )}
                      />
                    </button>
                    <WebhookPopover autoReview={autoReview} repoFullName={selectedRepo} />
                  </div>
                )}
              </div>
            </div>

            {dataError && (
              <div
                className="px-3.5 py-2 rounded-control border text-[12px]"
                style={{
                  backgroundColor: 'var(--mm-critical-soft)',
                  borderColor: 'var(--mm-critical-border)',
                  color: 'var(--mm-critical)',
                }}
              >
                {dataError}
              </div>
            )}

            {autoReview.error && selectedRepo && (
              <div
                className="px-3.5 py-2 rounded-control border text-[12px]"
                style={{
                  backgroundColor: 'var(--mm-medium-soft)',
                  borderColor: 'var(--mm-medium-border)',
                  color: 'var(--mm-medium)',
                }}
              >
                Auto-review status: {autoReview.error}
              </div>
            )}

            {infoNotice && (
              <div className="px-3.5 py-2 rounded-control border border-hairline bg-elevated text-[12px] text-ink-secondary">
                {infoNotice}
              </div>
            )}

            {/* Heading & PR Metadata */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-[22px] font-semibold tracking-tight text-ink leading-tight">
                  Pull request review
                </h1>
                <p className="text-[12px] font-mono text-ink-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {selectedRepo ? (
                    <>
                      <span>{selectedRepo}</span>
                      {selectedPrObj && (
                        <>
                          <span>·</span>
                          <span>#{selectedPrObj.number}</span>
                          {selectedPrObj.head_sha && (
                            <>
                              <span>·</span>
                              <span>{shortSha(selectedPrObj.head_sha)}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>opened {formatRelativeTime(selectedPrObj.created_at)}</span>
                        </>
                      )}
                    </>
                  ) : (
                    'Select a repository and pull request to begin.'
                  )}
                </p>
              </div>
              {commentUrl ? (
                <a
                  href={commentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[12px] text-ink-secondary hover:text-ink transition-colors"
                >
                  Open MergeMind comment
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : prUrl ? (
                <a
                  href={prUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[12px] text-ink-secondary hover:text-ink transition-colors"
                >
                  Open PR in GitHub
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : null}
            </div>

            {/* Compact Single Summary Strip (no 8-card KPI wall) */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 rounded-panel bg-panel border border-hairline text-[12px] tabular-nums">
              <div className="flex items-center gap-2.5">
                <span className="text-ink-muted">Health</span>
                <span className="font-mono font-semibold text-ink">
                  {effectiveScore !== null ? `${effectiveScore}/100` : '—'}
                </span>
                {hMeta && (
                  <div className="w-16 h-1.5 rounded-full bg-elevated overflow-hidden hidden sm:block">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${effectiveScore}%`, backgroundColor: hMeta.colorVar }}
                    />
                  </div>
                )}
              </div>

              <span className="h-4 w-px bg-hairline hidden sm:block" />

              <span className="font-mono text-ink-secondary">
                {issues.length} finding{issues.length !== 1 ? 's' : ''}
              </span>

              <span className="font-mono" style={{ color: counts.critical > 0 ? 'var(--mm-critical)' : 'var(--mm-text-muted)' }}>
                {counts.critical} critical
              </span>
              <span className="font-mono" style={{ color: counts.high > 0 ? 'var(--mm-high)' : 'var(--mm-text-muted)' }}>
                {counts.high} high
              </span>
              <span className="font-mono" style={{ color: counts.medium > 0 ? 'var(--mm-medium)' : 'var(--mm-text-muted)' }}>
                {counts.medium} medium
              </span>

              <span className="h-4 w-px bg-hairline hidden sm:block" />

              <span className="font-mono text-ink-muted">
                Token cost{' '}
                <span className="text-ink">
                  {tokenReport?.total?.cost || '—'}
                </span>
              </span>
            </div>

            {/* No Open PRs Banner */}
            {selectedRepo && !isLoadingPulls && visiblePulls.length === 0 && (
              <div className="px-4 py-3 rounded-panel border border-hairline bg-panel flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-ink-secondary">
                  No open pull requests found in <span className="font-mono text-ink">{selectedRepo}</span>.
                </span>
                <a
                  href={`https://github.com/${selectedRepo}/pulls`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  Open pull requests on GitHub
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {/* Main Two-Column IDE Workbench */}
            <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-4 items-start">
              {/* Mobile puts Findings/Diff first; Desktop puts Pipeline Rail left */}
              <div className="order-2 lg:order-1">
                <PipelineTimeline
                  activeStageIndex={activeStageIndex}
                  runState={runState}
                  stageDurations={stageDurations}
                  logs={logs}
                  onViewAllLogs={() => setActiveTab('activity')}
                />
              </div>

              <div className="order-1 lg:order-2 min-w-0 space-y-3">
                <TabsBar tabs={tabs} activeId={activeTab} onChange={setActiveTab} />

                <div className="min-w-0">
                  {activeTab === 'findings' && (
                    <FindingsPanel
                      issues={issues}
                      diffText={combinedDiff}
                      repo={selectedRepo}
                      prNumber={selectedPr}
                      onViewInDiff={handleViewInDiff}
                    />
                  )}

                  {activeTab === 'diff' && (
                    <DiffViewer
                      diffText={combinedDiff}
                      issues={issues}
                      repo={selectedRepo}
                      prNumber={selectedPr}
                      focusTarget={diffFocusTarget}
                    />
                  )}

                  {activeTab === 'summary' && (
                    <RunSummaryView
                      repo={selectedRepo}
                      prNumber={selectedPr}
                      healthScore={effectiveScore}
                      issues={issues}
                      source={runState !== 'idle' ? 'manual' : null}
                      commentUrl={commentUrl}
                      reviewId={reviewId}
                    />
                  )}

                  {activeTab === 'activity' && (
                    <ActivityLogView logs={logs} runState={runState} />
                  )}

                  {activeTab === 'tokens' && (
                    <TokenReportView tokenReport={tokenReport} />
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
