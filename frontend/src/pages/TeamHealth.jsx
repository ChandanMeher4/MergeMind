import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  TrendingUp,
  Shield,
  Clock,
  Bug,
  Zap,
  Code2,
  TestTube,
  BookOpen,
  AlertTriangle,
  BarChart3,
  Trophy,
  Activity,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatWeekdayShort, getHealthBadge } from '../utils/formatters';
import AnimatedCounter from '../components/AnimatedCounter';

const categoryIcons = {
  bug: <Bug className="w-4 h-4" />,
  security: <Shield className="w-4 h-4" />,
  performance: <Zap className="w-4 h-4" />,
  architecture: <Layers className="w-4 h-4" />,
  quality: <Code2 className="w-4 h-4" />,
  testing: <TestTube className="w-4 h-4" />,
  'best-practice': <BookOpen className="w-4 h-4" />,
};

const categoryColors = {
  bug: 'text-red-400 bg-red-500/10',
  security: 'text-amber-400 bg-amber-500/10',
  performance: 'text-yellow-400 bg-yellow-500/10',
  architecture: 'text-purple-400 bg-purple-500/10',
  quality: 'text-indigo-400 bg-indigo-500/10',
  testing: 'text-cyan-400 bg-cyan-500/10',
  'best-practice': 'text-emerald-400 bg-emerald-500/10',
};

const categoryBarColor = {
  security: 'bg-amber-500/75',
  bug: 'bg-red-500/75',
  performance: 'bg-yellow-500/75',
  architecture: 'bg-purple-500/75',
  quality: 'bg-indigo-500/75',
  testing: 'bg-cyan-500/75',
  'best-practice': 'bg-emerald-500/75',
};

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
};

export default function TeamHealth() {
  const navigate = useNavigate();
  const { isAuthenticated, isVerifying } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isVerifying) return;
    if (!isAuthenticated) {
      navigate('/dashboard');
      return;
    }

    const tzOffset = new Date().getTimezoneOffset();
    let cancelled = false;

    const fetchStats = async () => {
      try {
        const res = await api.get('/api/stats', { params: { tzOffset } });
        if (!cancelled) {
          setStats(res.data);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Failed to load team insights.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchStats();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchStats();
    }, 15000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isAuthenticated, isVerifying, navigate]);

  if (isVerifying || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-20">
        <div className="flex flex-col items-center gap-3 text-text-muted">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Loading team insights...</p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-20 px-6">
        <p className="text-red-400 text-base">{error || 'Unable to load stats from the backend.'}</p>
      </div>
    );
  }

  const maxDailyIssues = Math.max(...stats.daily.map((d) => d.issues), 1);

  return (
    <div className="relative pt-28 pb-20 px-4 md:px-6 max-w-7xl mx-auto w-full min-h-screen text-text space-y-8">
      <motion.div {...fadeUp} transition={{ duration: 0.45 }} className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 border border-primary/30 text-indigo-300 mb-5">
          <Activity className="w-4 h-4" />
          <span className="text-sm font-medium">Engineering Intelligence</span>
        </div>
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3 text-white">
          Team Health Dashboard
        </h1>
        <p className="text-text-muted text-base md:text-lg max-w-2xl mx-auto">
          Live metrics across manual and webhook pull request reviews you have access to.
        </p>
      </motion.div>

      {error && (
        <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Hero KPI Row */}
      <motion.div {...fadeUp} transition={{ duration: 0.45, delay: 0.05 }} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Clock className="w-5 h-5" />
            </div>
            <span className="text-sm text-text-muted font-medium">Hours Saved Today</span>
          </div>
          <div className="text-4xl font-bold text-emerald-400">
            <AnimatedCounter value={stats.today.hoursSaved} decimals={1} suffix="h" />
          </div>
          <p className="text-xs text-text-muted mt-2">{stats.hoursSaved}h total all-time</p>
        </div>

        <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-xl bg-primary/10 border border-primary/20 text-primary">
              <BarChart3 className="w-5 h-5" />
            </div>
            <span className="text-sm text-text-muted font-medium">PRs Reviewed</span>
          </div>
          <div className="text-4xl font-bold text-white">
            <AnimatedCounter value={stats.totalPRs} />
          </div>
          <p className="text-xs text-text-muted mt-2">
            {stats.today.prs} today · Avg score {stats.avgHealthScore}/100
          </p>
        </div>

        <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <span className="text-sm text-text-muted font-medium">Issues Caught</span>
          </div>
          <div className="text-4xl font-bold text-amber-400">
            <AnimatedCounter value={stats.totalIssues} />
          </div>
          <div className="flex items-center gap-1.5 text-xs mt-2 text-text-muted">
            <span className="text-red-400">{stats.bySeverity.critical} crit</span>·
            <span className="text-orange-400">{stats.bySeverity.high} high</span>·
            <span className="text-yellow-400">{stats.bySeverity.medium} med</span>
          </div>
        </div>

        <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
              <Shield className="w-5 h-5" />
            </div>
            <span className="text-sm text-text-muted font-medium">Top Vulnerability</span>
          </div>
          <div className="text-lg font-bold text-red-400 leading-tight">
            {stats.topVulnerability?.title || 'None detected'}
          </div>
          {stats.topVulnerability && (
            <p className="text-xs text-text-muted mt-2">Seen {stats.topVulnerability.count} time(s)</p>
          )}
        </div>
      </motion.div>

      {/* Compute & Model Row */}
      <motion.div {...fadeUp} transition={{ duration: 0.45, delay: 0.1 }} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 border border-white/10 bg-white/5">
          <div className="text-xs text-text-muted font-medium mb-2">Total AI Tokens</div>
          <div className="text-3xl font-bold text-indigo-400">
            <AnimatedCounter value={stats.tokenUsage.totalGrand} />
          </div>
          <p className="text-xs text-text-muted mt-1">{stats.today.tokens.toLocaleString()} today</p>
        </div>

        <div className="rounded-2xl p-5 border border-white/10 bg-white/5">
          <div className="text-xs text-text-muted font-medium mb-2">Estimated AI Cost</div>
          <div className="text-3xl font-bold text-emerald-400">{stats.tokenUsage.totalCost}</div>
          <p className="text-xs text-text-muted mt-1">{stats.today.cost} today</p>
        </div>

        <div className="rounded-2xl p-5 border border-white/10 bg-white/5">
          <div className="text-xs text-text-muted font-medium mb-2">Token Split</div>
          <div className="flex justify-between text-sm mt-2">
            <span className="text-text-muted">Input</span>
            <span className="font-mono text-white">{stats.tokenUsage.totalInput.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-sm mt-1">
            <span className="text-text-muted">Output</span>
            <span className="font-mono text-white">{stats.tokenUsage.totalOutput.toLocaleString()}</span>
          </div>
        </div>

        <div className="rounded-2xl p-5 border border-white/10 bg-white/5">
          <div className="text-xs text-text-muted font-medium mb-2">Active Stack</div>
          <div className="text-base font-semibold text-indigo-300 truncate">{stats.activeModel}</div>
          <p className="text-xs text-text-muted mt-1">
            LLM: {stats.activeProvider} · Embeddings: {stats.embeddingProvider}
          </p>
        </div>
      </motion.div>

      {/* Trend & Category Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          {...fadeUp}
          transition={{ duration: 0.45, delay: 0.15 }}
          className="rounded-2xl p-6 lg:col-span-2 border border-white/10 bg-white/5"
        >
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold text-white">7-Day Issue Trend</h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-text-muted">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary/80 inline-block" /> Issues
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-500/80 inline-block" /> Critical
              </span>
            </div>
          </div>
          <div className="flex items-end gap-2 h-48">
            {stats.daily.map((day, i) => {
              const barPct = day.issues > 0 ? Math.max((day.issues / maxDailyIssues) * 100, 6) : 0;
              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                  <div className="w-full flex flex-col items-center justify-end h-40 relative">
                    {barPct > 0 ? (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${barPct}%` }}
                        transition={{ duration: 0.7, delay: i * 0.06 }}
                        className="w-full rounded-t-lg relative bg-gradient-to-t from-primary/70 to-primary/35"
                        title={`${day.date}: ${day.issues} issues (${day.critical} critical)`}
                      >
                        {day.critical > 0 && (
                          <div
                            className="absolute bottom-0 w-full rounded-t-lg bg-red-500/65"
                            style={{ height: `${(day.critical / day.issues) * 100}%` }}
                          />
                        )}
                      </motion.div>
                    ) : (
                      <div className="w-full h-1 rounded-full bg-white/10" title={`${day.date}: 0 issues`} />
                    )}
                    <div className="absolute -top-9 left-1/2 -translate-x-1/2 rounded-lg px-2 py-1 text-[11px] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 border border-white/10 bg-surface shadow-xl">
                      {day.issues} issues{day.critical > 0 ? ` (${day.critical} crit)` : ''}
                    </div>
                  </div>
                  <span className="text-xs text-text-muted">{formatWeekdayShort(day.date)}</span>
                </div>
              );
            })}
          </div>
        </motion.div>

        <motion.div
          {...fadeUp}
          transition={{ duration: 0.45, delay: 0.2 }}
          className="rounded-2xl p-6 border border-white/10 bg-white/5"
        >
          <div className="flex items-center gap-2 mb-6">
            <BarChart3 className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">By Category</h2>
          </div>
          {stats.totalIssues === 0 ? (
            <p className="text-sm text-text-muted text-center py-12">No issues recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {Object.entries(stats.byCategory)
                .sort(([, a], [, b]) => b - a)
                .map(([cat, count]) => {
                  const pct = Math.round((count / stats.totalIssues) * 100);
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className={`inline-flex items-center gap-2 px-2 py-0.5 rounded-md ${categoryColors[cat] || 'text-gray-300 bg-gray-500/10'}`}>
                          {categoryIcons[cat]}
                          <span className="capitalize">{cat.replace('-', ' ')}</span>
                        </span>
                        <span className="text-text-muted font-mono text-xs">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden bg-white/5">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.8 }}
                          className={`h-full rounded-full ${categoryBarColor[cat] || 'bg-gray-400/70'}`}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </motion.div>
      </div>

      {/* Repo Leaderboard */}
      <motion.div
        {...fadeUp}
        transition={{ duration: 0.45, delay: 0.25 }}
        className="rounded-2xl p-6 border border-white/10 bg-white/5"
      >
        <div className="flex items-center gap-2 mb-5">
          <Trophy className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">Repository Leaderboard</h2>
          <span className="ml-auto text-xs text-text-muted">Sorted by avg issues per PR</span>
        </div>

        {stats.leaderboard.length === 0 ? (
          <p className="text-sm text-text-muted text-center py-8">No reviewed repositories yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-text-muted text-xs uppercase tracking-wider border-b border-white/10">
                  <th className="text-left py-3 px-4 font-medium">#</th>
                  <th className="text-left py-3 px-4 font-medium">Repository</th>
                  <th className="text-center py-3 px-4 font-medium">PRs</th>
                  <th className="text-center py-3 px-4 font-medium">Issues / PR</th>
                  <th className="text-center py-3 px-4 font-medium">Critical</th>
                  <th className="text-center py-3 px-4 font-medium">High</th>
                  <th className="text-right py-3 px-4 font-medium">Avg Health</th>
                </tr>
              </thead>
              <tbody>
                {stats.leaderboard.map((repo, i) => {
                  const badge = getHealthBadge(repo.avgHealthScore);
                  return (
                    <tr key={repo.repo} className="hover:bg-white/[0.03] border-b border-white/5 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-text-muted">{i + 1}</td>
                      <td className="py-3.5 px-4 font-medium text-white">{repo.repo}</td>
                      <td className="py-3.5 px-4 text-center text-text-muted">{repo.prs}</td>
                      <td className="py-3.5 px-4 text-center font-semibold text-white">{repo.issuesPerPr}</td>
                      <td className="py-3.5 px-4 text-center text-red-400 font-medium">{repo.critical}</td>
                      <td className="py-3.5 px-4 text-center text-orange-400 font-medium">{repo.high}</td>
                      <td className="py-3.5 px-4 text-right">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${badge.className}`}>
                          {repo.avgHealthScore}/100
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
