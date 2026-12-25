import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileCode2, History, AlertCircle, ChevronRight, Search, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { getHealthBadge } from '../utils/formatters';
import IssueCard from '../components/IssueCard';

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

export default function ReviewHistory() {
  const navigate = useNavigate();
  const { isAuthenticated, isVerifying } = useAuth();

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');

  const [selectedReviewId, setSelectedReviewId] = useState(null);
  const [selectedReviewDetails, setSelectedReviewDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    if (isVerifying) return;
    if (!isAuthenticated) {
      navigate('/dashboard');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .get('/api/reviews')
      .then((res) => {
        if (!cancelled) setReviews(res.data || []);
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

  const loadReviewDetails = async (id) => {
    setSelectedReviewId(id);
    setLoadingDetails(true);
    setError('');
    try {
      const res = await api.get(`/api/reviews/${encodeURIComponent(id)}`);
      setSelectedReviewDetails(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load review details.'));
      setSelectedReviewDetails(null);
    } finally {
      setLoadingDetails(false);
    }
  };

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((rev) => {
      const matchesSearch =
        !q || rev.repo.toLowerCase().includes(q) || `pr #${rev.prNumber}`.includes(q) || String(rev.prNumber).includes(q);
      const matchesSeverity =
        severityFilter === 'all' ||
        (severityFilter === 'critical' && rev.criticalCount > 0) ||
        (severityFilter === 'high' && rev.highCount > 0) ||
        (severityFilter === 'clean' && rev.issueCount === 0);
      return matchesSearch && matchesSeverity;
    });
  }, [reviews, searchQuery, severityFilter]);

  if (isVerifying || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-20">
        <div className="flex flex-col items-center gap-3 text-text-muted">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Loading review history...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col max-w-7xl w-full mx-auto px-4 md:px-6 pt-28 pb-16 min-h-screen relative z-10">
      <motion.div initial="hidden" animate="visible" variants={fadeUp} className="mb-6">
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-3 text-white">
          Review{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-emerald-400">
            History
          </span>
        </h1>
        <p className="text-text-muted text-base max-w-2xl">
          Browse past manual and webhook PR analyses, inspect suggested patches, and review diffs.
        </p>
      </motion.div>

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/30 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by repository or PR number..."
            className="w-full bg-surface border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-sm text-text focus:outline-none focus:border-primary/60"
          />
        </div>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="bg-surface border border-white/10 rounded-xl px-4 py-2.5 text-sm text-text focus:outline-none focus:border-primary/60"
        >
          <option value="all">All reviews</option>
          <option value="critical">With critical issues</option>
          <option value="high">With high issues</option>
          <option value="clean">Clean (0 issues)</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-[480px]">
        {/* Left List */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="lg:col-span-1 flex flex-col gap-3 max-h-[70vh] overflow-y-auto pr-1"
        >
          {filteredReviews.length === 0 ? (
            <div className="p-8 rounded-2xl border border-white/10 bg-white/5 flex flex-col items-center justify-center text-center text-text-muted">
              <History className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-white/80">No matching reviews</p>
              <p className="text-xs mt-1">Run a review from the console or push to a PR with a webhook.</p>
            </div>
          ) : (
            filteredReviews.map((rev) => {
              const badge = getHealthBadge(rev.healthScore);
              const active = selectedReviewId === rev.id;
              return (
                <button
                  key={rev.id}
                  onClick={() => loadReviewDetails(rev.id)}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    active
                      ? 'border-primary/60 bg-primary/10'
                      : 'border-white/10 bg-white/5 hover:border-white/25'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <span className="font-semibold text-white truncate">{rev.repo}</span>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 text-text-muted transition-transform ${
                        active ? 'translate-x-0.5 text-indigo-400' : ''
                      }`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted mb-2">
                    <span className="inline-flex items-center gap-1">
                      <FileCode2 className="w-3.5 h-3.5" />
                      PR #{rev.prNumber}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {rev.issueCount} issues
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${badge.className}`}>
                      {rev.healthScore}/100
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-text-muted/80">
                    <span>{new Date(rev.reviewedAt).toLocaleString()}</span>
                    <span className="uppercase">{rev.source}</span>
                  </div>
                </button>
              );
            })
          )}
        </motion.div>

        {/* Details Pane */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="lg:col-span-2 rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden flex flex-col max-h-[70vh]"
        >
          {loadingDetails ? (
            <div className="flex-1 flex items-center justify-center p-12">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : !selectedReviewDetails ? (
            <div className="flex-1 flex flex-col items-center justify-center text-text-muted/70 p-12">
              <Search className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">Select a review from the list to inspect findings and diff context.</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <div className="p-5 border-b border-white/10 sticky top-0 bg-surface/90 backdrop-blur-md z-10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">{selectedReviewDetails.repo}</h2>
                  <p className="text-xs text-text-muted">
                    PR #{selectedReviewDetails.prNumber} · {new Date(selectedReviewDetails.reviewedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                      getHealthBadge(selectedReviewDetails.healthScore).className
                    }`}
                  >
                    Health: {selectedReviewDetails.healthScore}/100
                  </span>
                  {selectedReviewDetails.commentUrl && (
                    <a
                      href={selectedReviewDetails.commentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15"
                    >
                      GitHub
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-6">
                {selectedReviewDetails.prSummary?.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                    <h3 className="text-sm font-semibold text-white mb-2">PR Summary</h3>
                    <ul className="list-disc list-inside space-y-1 text-xs text-text/85">
                      {selectedReviewDetails.prSummary.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="text-base font-semibold mb-3 flex items-center gap-2 text-white">
                    <AlertCircle className="w-4 h-4 text-indigo-400" />
                    Identified Issues ({selectedReviewDetails.issues?.length || 0})
                  </h3>
                  <div className="flex flex-col gap-3">
                    {!selectedReviewDetails.issues?.length ? (
                      <div className="p-4 rounded-xl border border-white/10 text-text-muted text-sm text-center">
                        No issues identified in this review.
                      </div>
                    ) : (
                      selectedReviewDetails.issues.map((issue, idx) => (
                        <IssueCard key={idx} issue={issue} />
                      ))
                    )}
                  </div>
                </div>

                <div className="border-t border-white/10 pt-5">
                  <h3 className="text-base font-semibold mb-3 flex items-center gap-2 text-white">
                    <FileCode2 className="w-4 h-4 text-emerald-400" />
                    Analyzed Diff Context
                  </h3>
                  <div className="rounded-xl border border-white/10 overflow-hidden bg-black/40">
                    <pre className="p-4 text-xs overflow-x-auto font-mono text-emerald-200/80 whitespace-pre-wrap leading-relaxed">
                      {selectedReviewDetails.diffText || 'Diff context unavailable'}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
