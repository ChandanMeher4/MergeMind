import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Cell,
} from 'recharts';
import { RefreshCw, ShieldAlert, ArrowUpDown } from 'lucide-react';
import AppShell from '../components/shell/AppShell';
import Button from '../components/shared/Button';
import Badge from '../components/shared/Badge';
import { Skeleton, EmptyState } from '../components/shared/Controls';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatWeekdayShort, getHealthMeta } from '../utils/formatters';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-control bg-panel border border-strong px-3 py-2 shadow-xl text-[11px] font-mono space-y-1">
      <div className="text-ink font-medium">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-ink-secondary">
            <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="text-ink tabular-nums">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function TeamHealth() {
  const navigate = useNavigate();
  const { isAuthenticated, isVerifying } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [sortCol, setSortCol] = useState('issuesPerPr');
  const [sortDir, setSortDir] = useState('desc');

  const fetchStats = async (cancelledRef = { current: false }) => {
    // Preserve exact JS getTimezoneOffset() convention (-330 for IST).
    const tzOffset = new Date().getTimezoneOffset();
    try {
      const res = await api.get('/api/stats', { params: { tzOffset } });
      if (!cancelledRef.current) {
        setStats(res.data);
        setError('');
        setLastUpdated(new Date().toLocaleTimeString('en-GB', { hour12: false }));
      }
    } catch (err) {
      if (!cancelledRef.current) {
        setError(extractErrorMessage(err, 'Failed to load team telemetry.'));
      }
    } finally {
      if (!cancelledRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (isVerifying) return;
    if (!isAuthenticated) {
      navigate('/dashboard');
      return;
    }

    const ref = { current: false };
    fetchStats(ref);
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') fetchStats(ref);
    }, 30000);
    return () => {
      ref.current = true;
      clearInterval(id);
    };
  }, [isAuthenticated, isVerifying, navigate]);

  const dailyData = useMemo(() => {
    if (!stats?.daily) return [];
    return stats.daily.map((d) => ({
      date: d.date,
      label: formatWeekdayShort(d.date),
      critical: d.critical || 0,
      high: d.high || 0,
      other: Math.max(0, (d.issues || 0) - (d.critical || 0) - (d.high || 0)),
      prs: d.prs || 0,
    }));
  }, [stats]);

  const categoryData = useMemo(() => {
    if (!stats?.byCategory) return [];
    return Object.entries(stats.byCategory)
      .map(([name, count]) => ({
        name: name.replace('-', ' '),
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [stats]);

  const sortedLeaderboard = useMemo(() => {
    if (!stats?.leaderboard) return [];
    const copy = [...stats.leaderboard];
    copy.sort((a, b) => {
      const av = a[sortCol] ?? 0;
      const bv = b[sortCol] ?? 0;
      if (typeof av === 'string') return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return copy;
  }, [stats, sortCol, sortDir]);

  const toggleSort = (col) => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir('desc');
    }
  };

  const sevTotal = stats
    ? Math.max(
        1,
        (stats.bySeverity?.critical || 0) +
          (stats.bySeverity?.high || 0) +
          (stats.bySeverity?.medium || 0) +
          (stats.bySeverity?.low || 0) +
          (stats.bySeverity?.suggestion || 0)
      )
    : 1;

  return (
    <AppShell breadcrumbs={[{ label: 'Team Health' }]}>
      <div className="flex-1 p-4 lg:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {/* Compact Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">Team Health</h1>
            <p className="text-[12px] text-ink-muted mt-0.5">
              Aggregated telemetry across your accessible manual and webhook reviews.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {stats?.activeModel && (
              <Badge>
                <span className="font-mono">{stats.activeProvider} · {stats.activeModel}</span>
              </Badge>
            )}
            {lastUpdated && (
              <span className="text-[11px] font-mono text-ink-muted hidden sm:inline">
                Updated {lastUpdated}
              </span>
            )}
            <Button variant="secondary" size="sm" onClick={() => fetchStats()}>
              <RefreshCw className="w-3.5 h-3.5" />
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

        {isVerifying || loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Skeleton className="h-72 lg:col-span-2" />
              <Skeleton className="h-72" />
            </div>
          </div>
        ) : !stats ? (
          <EmptyState
            title="Telemetry unavailable"
            description="Ensure the backend API is reachable and try refreshing."
          />
        ) : (
          <>
            {/* Exactly 4 Compact KPI Groups */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-hairline rounded-panel bg-panel divide-y sm:divide-y-0 sm:divide-x divide-hairline overflow-hidden">
              <div className="p-4">
                <div className="text-[11px] text-ink-muted uppercase tracking-wider">Total PRs reviewed</div>
                <div className="text-[26px] font-semibold font-mono tabular-nums text-ink mt-1">
                  {stats.totalPRs}
                </div>
                <div className="text-[11px] font-mono text-ink-muted mt-1">
                  {stats.today?.prs || 0} today
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] text-ink-muted uppercase tracking-wider">Average health</div>
                <div
                  className="text-[26px] font-semibold font-mono tabular-nums mt-1"
                  style={{ color: getHealthMeta(stats.avgHealthScore).colorVar }}
                >
                  {stats.avgHealthScore}/100
                </div>
                <div className="text-[11px] text-ink-muted mt-1">
                  {getHealthMeta(stats.avgHealthScore).label} baseline
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] text-ink-muted uppercase tracking-wider">Issues caught</div>
                <div className="text-[26px] font-semibold font-mono tabular-nums text-ink mt-1">
                  {stats.totalIssues}
                </div>
                {/* Stacked Severity Micro-Bar */}
                <div className="flex h-1.5 rounded-full overflow-hidden bg-elevated mt-2">
                  {[
                    { k: 'critical', c: 'var(--mm-critical)' },
                    { k: 'high', c: 'var(--mm-high)' },
                    { k: 'medium', c: 'var(--mm-medium)' },
                    { k: 'low', c: 'var(--mm-low)' },
                    { k: 'suggestion', c: 'var(--mm-suggestion)' },
                  ].map((s) => (
                    <div
                      key={s.k}
                      style={{
                        width: `${((stats.bySeverity?.[s.k] || 0) / sevTotal) * 100}%`,
                        backgroundColor: s.c,
                      }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 text-[10px] font-mono tabular-nums text-ink-muted mt-1.5">
                  <span style={{ color: 'var(--mm-critical)' }}>{stats.bySeverity?.critical || 0}C</span>
                  <span style={{ color: 'var(--mm-high)' }}>{stats.bySeverity?.high || 0}H</span>
                  <span style={{ color: 'var(--mm-medium)' }}>{stats.bySeverity?.medium || 0}M</span>
                  <span style={{ color: 'var(--mm-low)' }}>{stats.bySeverity?.low || 0}L</span>
                  <span>{stats.bySeverity?.suggestion || 0}S</span>
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] text-ink-muted uppercase tracking-wider">Est. hours saved / AI cost</div>
                <div className="text-[26px] font-semibold font-mono tabular-nums text-ink mt-1">
                  {stats.hoursSaved}h
                </div>
                <div className="text-[11px] font-mono text-ink-muted mt-1">
                  {stats.tokenUsage?.totalCost || '$0.0000'} est. · 0.5h/PR model
                </div>
              </div>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* 7-Day Activity Composed Chart */}
              <div className="lg:col-span-2 border border-hairline rounded-panel bg-panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="text-[13px] font-semibold text-ink">Seven-day review activity</h2>
                  <div className="flex items-center gap-3 text-[11px] text-ink-muted font-mono">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: 'var(--mm-critical)' }} />
                      Critical
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: 'var(--mm-high)' }} />
                      High
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: 'var(--mm-low)' }} />
                      Other
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-0.5" style={{ backgroundColor: 'var(--mm-accent)' }} />
                      PRs
                    </span>
                  </div>
                </div>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={dailyData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid stroke="var(--mm-border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'var(--mm-text-muted)', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' }}
                        axisLine={{ stroke: 'var(--mm-border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: 'var(--mm-text-muted)', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="critical" name="Critical" stackId="a" fill="var(--mm-critical)" radius={[0, 0, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="high" name="High" stackId="a" fill="var(--mm-high)" maxBarSize={28} />
                      <Bar dataKey="other" name="Other" stackId="a" fill="var(--mm-low)" radius={[3, 3, 0, 0]} maxBarSize={28} />
                      <Line
                        type="monotone"
                        dataKey="prs"
                        name="PRs"
                        stroke="var(--mm-accent)"
                        strokeWidth={2}
                        dot={{ r: 3, fill: 'var(--mm-accent)' }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category Distribution Horizontal Chart */}
              <div className="border border-hairline rounded-panel bg-panel p-4 flex flex-col">
                <h2 className="text-[13px] font-semibold text-ink mb-4">Category distribution</h2>
                {categoryData.length === 0 ? (
                  <EmptyState title="No issues categorized yet" className="py-10" />
                ) : (
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={categoryData}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                      >
                        <CartesianGrid stroke="var(--mm-border)" strokeDasharray="3 3" horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fill: 'var(--mm-text-muted)', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={86}
                          tick={{ fill: 'var(--mm-text-secondary)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="count" name="Findings" radius={[0, 3, 3, 0]} maxBarSize={18} isAnimationActive={false}>
                          {categoryData.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={
                                entry.name === 'security'
                                  ? 'var(--mm-critical)'
                                  : entry.name === 'bug'
                                    ? 'var(--mm-high)'
                                    : entry.name === 'performance'
                                      ? 'var(--mm-medium)'
                                      : 'var(--mm-low)'
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* Repository Leaderboard */}
            <div className="border border-hairline rounded-panel bg-panel overflow-hidden">
              <div className="px-4 py-3 border-b border-hairline flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-ink">Repository leaderboard</h2>
                <span className="text-[11px] text-ink-muted">Click a row to filter History</span>
              </div>
              {sortedLeaderboard.length === 0 ? (
                <EmptyState title="No repositories reviewed yet" className="py-8" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px] border-collapse">
                    <thead>
                      <tr className="bg-elevated border-b border-hairline text-[11px] text-ink-muted uppercase tracking-wider">
                        {[
                          { key: 'repo', label: 'Repository', align: 'left' },
                          { key: 'prs', label: 'PRs', align: 'right' },
                          { key: 'issues', label: 'Issues', align: 'right' },
                          { key: 'issuesPerPr', label: 'Issues / PR', align: 'right' },
                          { key: 'critical', label: 'Critical', align: 'right' },
                          { key: 'high', label: 'High', align: 'right' },
                          { key: 'avgHealthScore', label: 'Avg health', align: 'right' },
                        ].map((col) => (
                          <th
                            key={col.key}
                            className={`px-4 py-2.5 font-medium ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleSort(col.key)}
                              className="inline-flex items-center gap-1 hover:text-ink transition-colors cursor-pointer"
                            >
                              {col.label}
                              <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {sortedLeaderboard.map((row) => {
                        const hm = getHealthMeta(row.avgHealthScore);
                        return (
                          <tr
                            key={row.repo}
                            onClick={() => navigate(`/history?repo=${encodeURIComponent(row.repo)}`)}
                            className="hover:bg-hover/60 transition-colors cursor-pointer"
                          >
                            <td className="px-4 py-2.5 font-mono text-ink font-medium">{row.repo}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">{row.prs}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">{row.issues}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{row.issuesPerPr}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums" style={{ color: row.critical > 0 ? 'var(--mm-critical)' : 'var(--mm-text-muted)' }}>
                              {row.critical}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums" style={{ color: row.high > 0 ? 'var(--mm-high)' : 'var(--mm-text-muted)' }}>
                              {row.high}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium" style={{ color: hm.colorVar }}>
                              {row.avgHealthScore}/100
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Bottom Two Panels: Top Vulnerability + Compute Cost */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-hairline rounded-panel bg-panel p-4 space-y-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <ShieldAlert className="w-4 h-4 text-critical" />
                  Top recurring security finding
                </div>
                {stats.topVulnerability ? (
                  <div className="pt-1 space-y-1">
                    <div className="text-[14px] font-medium text-ink">
                      {stats.topVulnerability.title}
                    </div>
                    <div className="text-[12px] font-mono text-ink-muted tabular-nums">
                      Observed {stats.topVulnerability.count} time{stats.topVulnerability.count !== 1 ? 's' : ''} across recorded reviews.
                    </div>
                  </div>
                ) : (
                  <p className="text-[12px] text-ink-muted pt-1">
                    No recurring security vulnerabilities detected in current review records.
                  </p>
                )}
              </div>

              <div className="border border-hairline rounded-panel bg-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-ink">Compute & token cost</span>
                  <Badge tone="medium">Estimated totals</Badge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-[12px]">
                  <div>
                    <div className="text-[10px] text-ink-muted font-sans">Input tokens</div>
                    <div className="text-ink mt-0.5">{(stats.tokenUsage?.totalInput || 0).toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted font-sans">Output tokens</div>
                    <div className="text-ink mt-0.5">{(stats.tokenUsage?.totalOutput || 0).toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted font-sans">Total cost</div>
                    <div className="text-ink mt-0.5">{stats.tokenUsage?.totalCost || '$0.0000'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted font-sans">Today</div>
                    <div className="text-ink mt-0.5">{stats.today?.cost || '$0.0000'}</div>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-ink-muted pt-2 border-t border-hairline">
                  LLM: {stats.activeProvider} / {stats.activeModel} · Embeddings: {stats.embeddingProvider}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
