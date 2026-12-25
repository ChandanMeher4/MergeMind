import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GitPullRequest,
  Loader2,
  GitBranch,
  Info,
  Copy,
  Check,
  ChevronDown,
  Terminal,
  ExternalLink,
  AlertCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { createReviewSocket } from '../services/socket';
import { WEBHOOK_URL } from '../config/env';
import { copyToClipboard, getHealthBadge } from '../utils/formatters';
import IssueCard from '../components/IssueCard';

export default function Dashboard() {
  const { token, isAuthenticated, isVerifying, loginUrl } = useAuth();

  const [socketConnected, setSocketConnected] = useState(false);
  const [repos, setRepos] = useState([]);
  const [pulls, setPulls] = useState([]);
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);
  const [isLoadingPulls, setIsLoadingPulls] = useState(false);
  const [dataError, setDataError] = useState('');

  const [selectedRepo, setSelectedRepo] = useState('');
  const [selectedPr, setSelectedPr] = useState('');

  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [analyzedChunks, setAnalyzedChunks] = useState([]);
  const [healthScore, setHealthScore] = useState(null);
  const [commentUrl, setCommentUrl] = useState(null);
  const [webhookCopied, setWebhookCopied] = useState(false);
  const [autoReview, setAutoReview] = useState({
    loading: false,
    saving: false,
    enabled: false,
    error: '',
    checkedRepo: '',
  });

  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const activeRunRef = useRef({ repo: '', prNumber: '' });

  const authErrorParam = new URLSearchParams(window.location.search).get('authError');

  // 1. Fetch user repositories once authenticated
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    api
      .get('/api/repos')
      .then((res) => {
        if (!cancelled) {
          setRepos(res.data || []);
          setDataError('');
        }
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

  // 2. Fetch open PRs when repo changes
  useEffect(() => {
    if (!isAuthenticated || !selectedRepo) return;

    const repoObj = repos.find((r) => r.full_name === selectedRepo);
    if (!repoObj) return;

    let cancelled = false;

    api
      .get(`/api/repos/${encodeURIComponent(repoObj.owner.login)}/${encodeURIComponent(repoObj.name)}/pulls`)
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
      .get(`/api/repos/${encodeURIComponent(repoObj.owner.login)}/${encodeURIComponent(repoObj.name)}/webhook`)
      .then((res) => {
        if (cancelled) return;
        setAutoReview({
          loading: false,
          saving: false,
          enabled: Boolean(res.data?.enabled),
          error: '',
          checkedRepo: selectedRepo,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setAutoReview({
          loading: false,
          saving: false,
          enabled: false,
          error: extractErrorMessage(err, 'Unable to check auto-review status.'),
          checkedRepo: selectedRepo,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRepo, isAuthenticated, repos]);

  // 3. Single authenticated Socket.io connection per session (never reconnects on dropdown changes!)
  useEffect(() => {
    if (!token) return;

    const socket = createReviewSocket(token);
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      if (activeRunRef.current.repo) {
        socket.emit('subscribe-repo', activeRunRef.current.repo);
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', () => {
      setSocketConnected(false);
    });

    socket.on('review-update', (data) => {
      if (data.status) setMessage(data.status);
      if (typeof data.progress === 'number') setProgress(data.progress);
      if (data.healthScore != null) setHealthScore(data.healthScore);
      if (data.commentUrl) setCommentUrl(data.commentUrl);

      if (data.log) {
        setLogs((prev) => [...prev, { time: new Date().toLocaleTimeString(), text: data.log }]);
      }

      if (data.chunkDiff) {
        setAnalyzedChunks((prev) => [...prev, data.chunkDiff]);
      }

      if (Array.isArray(data.newReviews) && data.newReviews.length > 0) {
        setReviews((prev) => [...prev, ...data.newReviews]);
      }

      if (data.isError) {
        setStatus('error');
      } else if (data.progress === 100) {
        setStatus('success');
      } else {
        setStatus('loading');
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [token]);

  // 4. Subscribe to selected repo for live webhook updates without tearing down socket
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs, analyzedChunks, reviews]);

  const handleReviewTrigger = async (e) => {
    e.preventDefault();
    if (!selectedRepo || !selectedPr) return;

    setStatus('loading');
    setProgress(5);
    setLogs([{ time: new Date().toLocaleTimeString(), text: `Queuing review for ${selectedRepo}#${selectedPr}...` }]);
    setReviews([]);
    setAnalyzedChunks([]);
    setHealthScore(null);
    setCommentUrl(null);
    setMessage('Triggering review on backend...');

    try {
      await api.post('/api/trigger-review', {
        repository: { full_name: selectedRepo },
        pull_request: { number: Number(selectedPr) },
      });
    } catch (err) {
      setStatus('error');
      const errMsg = extractErrorMessage(err, 'Failed to trigger review.');
      setMessage(errMsg);
      setLogs((prev) => [...prev, { time: new Date().toLocaleTimeString(), text: `Error: ${errMsg}` }]);
    }
  };

  const handleCopyWebhook = async () => {
    try {
      await copyToClipboard(WEBHOOK_URL);
      setWebhookCopied(true);
      setTimeout(() => setWebhookCopied(false), 1800);
    } catch {
      // Clipboard blocked silently
    }
  };

  const isSocketLive = Boolean(token) && socketConnected;
  const visibleRepos = isAuthenticated ? repos : [];
  const visiblePulls = isAuthenticated && selectedRepo ? pulls : [];
  const healthBadge = healthScore !== null ? getHealthBadge(healthScore) : null;

  const handleRepoChange = (e) => {
    const nextRepo = e.target.value;
    setSelectedRepo(nextRepo);
    setSelectedPr('');
    setPulls([]);
    setDataError('');
    if (nextRepo && isAuthenticated) {
      setIsLoadingPulls(true);
      setAutoReview({ loading: true, saving: false, enabled: false, error: '', checkedRepo: '' });
    } else {
      setIsLoadingPulls(false);
      setAutoReview({ loading: false, saving: false, enabled: false, error: '', checkedRepo: '' });
    }
  };

  const handleToggleAutoReview = async () => {
    const repoObj = repos.find((r) => r.full_name === selectedRepo);
    if (!repoObj || autoReview.saving) return;

    const targetEnabled = !autoReview.enabled;
    setAutoReview((prev) => ({ ...prev, saving: true, error: '' }));
    const endpoint = `/api/repos/${encodeURIComponent(repoObj.owner.login)}/${encodeURIComponent(repoObj.name)}/webhook`;

    try {
      if (targetEnabled) {
        await api.post(endpoint);
      } else {
        await api.delete(endpoint);
      }
      setAutoReview({
        loading: false,
        saving: false,
        enabled: targetEnabled,
        error: '',
        checkedRepo: selectedRepo,
      });
    } catch (err) {
      setAutoReview((prev) => ({
        ...prev,
        saving: false,
        error: extractErrorMessage(err, 'Failed to update auto-review webhook.'),
      }));
    }
  };

  return (
    <div className="relative pt-28 pb-20 px-4 md:px-6 max-w-6xl mx-auto w-full min-h-screen flex flex-col">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 text-center"
      >
        <h1 className="text-3xl md:text-4xl font-bold mb-3 tracking-tight">Real-time Review Console</h1>
        <p className="text-text-muted text-base md:text-lg flex flex-wrap items-center justify-center gap-2">
          Select a PR and watch MergeMind analyze each diff chunk live.
          <span
            className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full border ${
              isSocketLive
                ? 'bg-success/10 text-success border-success/25'
                : 'bg-danger/10 text-danger border-danger/25'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isSocketLive ? 'bg-success animate-pulse' : 'bg-danger'}`} />
            {isSocketLive ? 'Live Stream Connected' : token ? 'Connecting...' : 'Sign In for Live Stream'}
          </span>
        </p>
      </motion.div>

      {authErrorParam && (
        <div className="mb-6 p-3.5 rounded-2xl bg-danger/10 border border-danger/30 text-red-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          GitHub authentication error: {authErrorParam}
        </div>
      )}

      <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Controls Column */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel p-6 rounded-3xl flex flex-col h-fit lg:col-span-1"
        >
          <div className="flex items-center gap-3 mb-5">
            <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/20 text-primary">
              <GitPullRequest className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-semibold">Run PR Review</h2>
          </div>

          {isVerifying ? (
            <div className="py-10 flex flex-col items-center justify-center text-text-muted gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-sm">Verifying session...</span>
            </div>
          ) : !isAuthenticated ? (
            <div className="flex flex-col items-center justify-center p-6 bg-surface/60 rounded-2xl border border-white/10 text-center">
              <GitBranch className="w-10 h-10 text-text-muted mb-3 opacity-60" />
              <h3 className="font-semibold mb-2">Connect GitHub</h3>
              <p className="text-sm text-text-muted mb-5">
                Sign in with GitHub to browse your repositories and trigger reviews securely.
              </p>
              <a
                href={loginUrl}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-white/90 transition-all shadow-lg"
              >
                Sign in with GitHub
              </a>
            </div>
          ) : (
            <form onSubmit={handleReviewTrigger} className="flex flex-col gap-4">
              {dataError && (
                <div className="p-2.5 rounded-xl bg-danger/10 border border-danger/30 text-red-300 text-xs">
                  {dataError}
                </div>
              )}

              <div>
                <label htmlFor="repo-select" className="block text-sm font-medium text-text-muted mb-1.5">
                  Repository
                </label>
                <div className="relative">
                  <GitBranch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted/60 pointer-events-none" />
                  <select
                    id="repo-select"
                    value={selectedRepo}
                    onChange={handleRepoChange}
                    disabled={isLoadingRepos}
                    className="w-full bg-surface border border-white/10 rounded-xl py-2.5 pl-10 pr-9 text-text focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/50 appearance-none cursor-pointer disabled:opacity-50"
                  >
                    <option value="">Select a repository...</option>
                    {visibleRepos.map((r) => (
                      <option key={r.id} value={r.full_name}>
                        {r.full_name} {r.private ? '(private)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted/60 pointer-events-none" />
                  {isLoadingRepos && (
                    <Loader2 className="absolute right-9 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-primary" />
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="pr-select" className="block text-sm font-medium text-text-muted mb-1.5">
                  Open Pull Request
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted/60 font-mono text-sm pointer-events-none">
                    #
                  </span>
                  <select
                    id="pr-select"
                    value={selectedPr}
                    onChange={(e) => setSelectedPr(e.target.value)}
                    disabled={!selectedRepo || isLoadingPulls || visiblePulls.length === 0}
                    className="w-full bg-surface border border-white/10 rounded-xl py-2.5 pl-9 pr-9 text-text focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/50 appearance-none cursor-pointer disabled:opacity-50"
                  >
                    {visiblePulls.length === 0 ? (
                      <option value="">{selectedRepo ? 'No open PRs found' : 'Select a repo first'}</option>
                    ) : (
                      visiblePulls.map((pr) => (
                        <option key={pr.id} value={String(pr.number)}>
                          PR #{pr.number}: {pr.title.slice(0, 36)}
                          {pr.title.length > 36 ? '...' : ''}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted/60 pointer-events-none" />
                  {isLoadingPulls && (
                    <Loader2 className="absolute right-9 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-primary" />
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={status === 'loading' || !selectedRepo || !selectedPr}
                className="mt-1 w-full flex items-center justify-center gap-2 bg-text text-background hover:bg-white disabled:opacity-40 py-3 rounded-xl font-semibold transition-all shadow-xl shadow-white/5 disabled:shadow-none"
              >
                {status === 'loading' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  'Trigger Analysis'
                )}
              </button>

              {/* One-click CodeRabbit-style Auto-Review Webhook Toggle */}
              {selectedRepo && (
                <div className="mt-2 p-3.5 rounded-2xl bg-surface/80 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className={`w-4 h-4 ${autoReview.enabled ? 'text-success' : 'text-text-muted'}`} />
                      <span className="text-xs font-semibold text-white">Auto-Review PRs</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleAutoReview}
                      disabled={autoReview.loading || autoReview.saving}
                      className={`text-xs font-semibold px-3 py-1 rounded-full border transition-all disabled:opacity-50 ${
                        autoReview.enabled
                          ? 'bg-success/15 text-success border-success/40 hover:bg-danger/15 hover:text-danger hover:border-danger/40'
                          : 'bg-primary/20 text-indigo-300 border-primary/40 hover:bg-primary/35'
                      }`}
                    >
                      {autoReview.loading
                        ? 'Checking...'
                        : autoReview.saving
                          ? 'Updating...'
                          : autoReview.enabled
                            ? 'ON'
                            : 'Enable'}
                    </button>
                  </div>
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    {autoReview.enabled
                      ? 'Active! New PRs & pushes auto-review with instant 👀 status, skip drafts, and accept @mergemind review comments.'
                      : 'Install the webhook automatically in one click — no manual GitHub setup needed (requires repo admin access).'}
                  </p>
                  {autoReview.error && (
                    <p className="text-[11px] text-red-300">{autoReview.error}</p>
                  )}
                </div>
              )}
            </form>
          )}

          {/* Webhook URL */}
          <div className="mt-6 pt-5 border-t border-white/10">
            <div className="flex items-center gap-2 text-xs text-text-muted mb-2">
              <Info className="w-3.5 h-3.5" />
              <span>GitHub Webhook Endpoint</span>
            </div>
            <div className="flex items-center justify-between bg-surface border border-white/10 px-3 py-2 rounded-xl font-mono text-xs overflow-hidden">
              <span className="truncate text-indigo-300 mr-2">{WEBHOOK_URL}</span>
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="shrink-0 p-1.5 hover:bg-white/10 rounded-lg text-text-muted hover:text-white transition-colors"
                aria-label="Copy webhook URL"
              >
                {webhookCopied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[11px] text-text-muted/80 mt-2">
              Configure the same <code className="text-text/90">GITHUB_WEBHOOK_SECRET</code> on GitHub and Render.
            </p>
          </div>
        </motion.div>

        {/* Live Stream Column */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel rounded-3xl p-6 flex flex-col lg:col-span-2 min-h-[540px] max-h-[720px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-5 h-5 text-indigo-400" />
              <h2 className="text-xl font-semibold">Live Analysis Stream</h2>
            </div>
            <div className="flex items-center gap-2">
              {healthBadge && (
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${healthBadge.className}`}>
                  Score: {healthScore}/100 ({healthBadge.label})
                </span>
              )}
              {commentUrl && (
                <a
                  href={commentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-white transition-colors"
                >
                  GitHub Comment
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {status !== 'idle' && (
            <div className="text-xs font-medium text-text-muted flex items-center gap-2 mb-2">
              {status === 'loading' && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
              <span className={status === 'error' ? 'text-danger' : ''}>{message}</span>
            </div>
          )}

          <div className="w-full bg-surface h-1.5 rounded-full overflow-hidden mb-5 border border-white/5">
            <motion.div
              className={`h-full ${status === 'error' ? 'bg-danger' : 'bg-gradient-to-r from-primary to-emerald-400'}`}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>

          <div className="flex-1 bg-surface/90 border border-white/10 rounded-2xl p-4 overflow-y-auto space-y-4">
            {status === 'idle' && logs.length === 0 && (
              <div className="h-full flex items-center justify-center text-text-muted/60 text-sm italic">
                Waiting for a manual trigger or GitHub pull request webhook...
              </div>
            )}

            {logs.length > 0 && (
              <div className="space-y-1 font-mono text-xs text-text-muted bg-black/30 rounded-xl p-3 border border-white/5">
                {logs.map((entry, i) => (
                  <div key={i}>
                    <span className="text-indigo-400/80">[{entry.time}]</span> {entry.text}
                  </div>
                ))}
              </div>
            )}

            <AnimatePresence>
              {analyzedChunks.map((chunk, idx) => (
                <motion.div
                  key={`chunk-${idx}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-1.5"
                >
                  <div className="text-xs font-mono text-indigo-300">Analyzed Chunk {idx + 1}</div>
                  <pre className="bg-black/40 p-3 rounded-xl overflow-x-auto text-[11px] font-mono border border-white/10 text-gray-300">
                    {chunk.split('\n').slice(0, 12).join('\n')}
                    {chunk.split('\n').length > 12 ? '\n... (truncated)' : ''}
                  </pre>
                </motion.div>
              ))}

              {reviews.map((issue, idx) => (
                <motion.div
                  key={`rev-${idx}`}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                >
                  <IssueCard issue={issue} />
                </motion.div>
              ))}
            </AnimatePresence>

            <div ref={bottomRef} />
          </div>
        </motion.div>
      </div>
    </div>
  );
}
