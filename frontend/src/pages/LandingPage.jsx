import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, Github, GitPullRequest, Check } from 'lucide-react';
import { BrandMark } from '../components/shared/Controls';
import Badge from '../components/shared/Badge';
import Button from '../components/shared/Button';
import ThemeToggle from '../components/shell/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { GITHUB_REPO_URL } from '../config/env';
import { cn } from '../utils/cn';

const SAMPLE_PREVIEW_FINDINGS = [
  {
    id: 'sqli',
    severity: 'high',
    category: 'SECURITY',
    location: 'demo/silly_coffee_shop.js:10',
    title: 'SQL Injection Vulnerability in findCoffeeOrder',
    description:
      'The customerName parameter is directly interpolated into the SQL query, allowing arbitrary SQL execution.',
    before: `const query = \`SELECT * FROM orders WHERE customer = '\${customerName}'\`;`,
    after: `const [rows] = await db.execute(\n  "SELECT * FROM orders WHERE customer = ?",\n  [customerName]\n);`,
  },
  {
    id: 'nplus1',
    severity: 'high',
    category: 'PERFORMANCE',
    location: 'demo/silly_coffee_shop.js:20',
    title: 'N+1 Query Issue in fetchAllBaristasWithLattes',
    description:
      'A separate database query runs inside the loop for each barista instead of batching with a JOIN or IN clause.',
    before: `const [lattes] = await db.execute(\`SELECT * FROM lattes WHERE barista_id = '\${barista.id}'\`);`,
    after: `const [rows] = await db.execute(\n  "SELECT b.id, b.name, l.* FROM baristas b LEFT JOIN lattes l ON l.barista_id = b.id"\n);`,
  },
  {
    id: 'err',
    severity: 'medium',
    category: 'TESTING',
    location: 'demo/silly_coffee_shop.js:24',
    title: 'Lack of Error Handling in Database Operations',
    description:
      'Database calls have no error handling, risking unhandled promise rejections on connection or query failures.',
    before: `const [rows] = await db.execute(query);`,
    after: `try {\n  const [rows] = await db.execute(query);\n  return rows;\n} catch (err) {\n  throw new Error(\`Query failed: \${err.message}\`);\n}`,
  },
];

const ARCHITECTURE_STEPS = [
  { step: '01', title: 'GitHub webhook', desc: 'Receives signed pull_request or authorized @mergemind review events.' },
  { step: '02', title: 'Diff engine', desc: 'Chunks relevant hunks, skips lockfiles/binaries, tracks exact line numbers.' },
  { step: '03', title: 'Repository memory', desc: 'Retrieves repo-isolated prior review findings from Qdrant.' },
  { step: '04', title: 'Review & publish', desc: 'Updates one live status comment and posts inline GitHub suggestions.' },
];

const DIFFERENTIATORS = [
  {
    title: 'Reviews that stay in GitHub',
    desc: 'Reacts with eyes on PR open and updates the same live status comment in place rather than flooding PRs with duplicate updates.',
  },
  {
    title: 'Repository-aware memory',
    desc: 'Historical review context is strictly filtered by repository and excludes the current PR to surface recurring patterns without cross-repo leakage.',
  },
  {
    title: 'Actual actionable suggestions',
    desc: 'Findings anchored to verified added lines publish as native GitHub inline review comments with one-click suggestion blocks.',
  },
  {
    title: 'Automation under your control',
    desc: 'Enable or disable signed webhooks per repository, skip draft PRs automatically, and re-run on demand via @mergemind review.',
  },
  {
    title: 'Transparent analysis',
    desc: 'Inspect confidence scores, six-axis quality breakdowns, skipped files, parser warnings, and estimated token usage.',
  },
];

export default function LandingPage() {
  const { isAuthenticated, loginUrl } = useAuth();
  const [activeFindingId, setActiveFindingId] = useState('sqli');
  const activeFinding =
    SAMPLE_PREVIEW_FINDINGS.find((f) => f.id === activeFindingId) || SAMPLE_PREVIEW_FINDINGS[0];

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Conventional solid sticky header (no floating pill) */}
      <header className="sticky top-0 z-30 h-14 bg-canvas/95 border-b border-hairline">
        <div className="max-w-[1280px] mx-auto h-full px-5 lg:px-8 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-[15px] tracking-tight text-ink">
            <BrandMark className="w-5 h-5 text-accent" />
            <span>MergeMind</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-[13px] text-ink-secondary">
            <a href="#product" className="hover:text-ink transition-colors">Product</a>
            <a href="#how-it-works" className="hover:text-ink transition-colors">How it works</a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-ink transition-colors"
            >
              GitHub
              <ExternalLink className="w-3 h-3" />
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            {isAuthenticated ? (
              <Link to="/dashboard">
                <Button variant="primary" size="sm">
                  Open Console
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            ) : (
              <a href={loginUrl}>
                <Button variant="primary" size="sm">
                  <Github className="w-3.5 h-3.5" />
                  Sign in with GitHub
                </Button>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric Product-First Hero */}
        <section className="max-w-[1280px] mx-auto px-5 lg:px-8 pt-14 lg:pt-20 pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-10 lg:gap-12 items-start">
            <div className="space-y-6 pt-2">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                Automated code review · GitHub-native
              </div>

              <h1 className="text-[34px] sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.12] text-ink">
                Your pull requests deserve more than a quick glance. Find the issues before they find production.
              </h1>

              <p className="text-[15px] text-ink-secondary leading-relaxed max-w-[52ch]">
                MergeMind analyzes pull request changes, learns from repository-specific review history, and delivers actionable suggestions directly in GitHub.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isAuthenticated ? (
                  <Link to="/dashboard">
                    <Button variant="primary" size="lg">
                      Open Review Console
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                ) : (
                  <a href={loginUrl}>
                    <Button variant="primary" size="lg">
                      <Github className="w-4 h-4" />
                      Connect GitHub
                    </Button>
                  </a>
                )}
                <a
                  href={`${GITHUB_REPO_URL}/pull/19`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button variant="secondary" size="lg">
                    Explore a real review
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                </a>
              </div>

              <div className="pt-4 border-t border-hairline text-[12px] text-ink-muted leading-relaxed">
                <span className="font-mono text-ink-secondary">Verified test example (PR #19):</span>{' '}
                On a live test pull request, MergeMind reacted with eyes, posted and updated a single status comment in place (25s total), and published 3 inline suggestion comments on changed lines.
                <span className="block text-[11px] text-ink-disabled mt-1">
                  Timings reflect that specific test run, not a guaranteed SLA.
                </span>
              </div>
            </div>

            {/* Real Curated Product Preview (PR #19) */}
            <div className="border border-hairline rounded-panel bg-panel overflow-hidden shadow-2xl">
              <div className="px-4 py-2.5 bg-elevated border-b border-hairline flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-[12px] text-ink">
                  <GitPullRequest className="w-3.5 h-3.5 text-accent" />
                  <span>ChandanMeher4/MergeMind</span>
                  <span className="text-ink-muted">#19</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                  <span style={{ color: 'var(--mm-high)' }}>62/100</span>
                  <span className="text-ink-disabled">·</span>
                  <span className="text-ink-secondary">3 findings</span>
                  <span className="text-ink-disabled">·</span>
                  <span className="text-ink-muted">2 high · 1 med</span>
                </div>
              </div>

              {/* Selectable Real Findings List */}
              <div className="divide-y divide-hairline border-b border-hairline">
                {SAMPLE_PREVIEW_FINDINGS.map((item) => {
                  const selected = item.id === activeFindingId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveFindingId(item.id)}
                      className={cn(
                        'w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer',
                        selected ? 'bg-elevated' : 'hover:bg-hover/50'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge tone={item.severity}>{item.severity.toUpperCase()}</Badge>
                        <span className="text-[12px] font-medium text-ink truncate">
                          {item.title}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-ink-muted shrink-0 hidden sm:inline">
                        {item.location.split(':')[1] ? `:${item.location.split(':')[1]}` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Finding Detail + Red/Green Diff Preview */}
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge>{activeFinding.category}</Badge>
                  <span className="font-mono text-[11px] text-ink-muted">{activeFinding.location}</span>
                </div>
                <p className="text-[12px] text-ink-secondary leading-relaxed">
                  {activeFinding.description}
                </p>

                <div className="border border-hairline rounded-control overflow-hidden bg-canvas font-mono text-[11px] leading-[1.6]">
                  <div className="px-3 py-1 bg-subtle border-b border-hairline text-ink-muted text-[10px] flex justify-between">
                    <span>demo/silly_coffee_shop.js</span>
                    <span>inline suggestion</span>
                  </div>
                  <div className="overflow-x-auto">
                    {activeFinding.before.split('\n').map((l, i) => (
                      <div key={`b-${i}`} className="flex diff-line-del px-3 py-0.5 whitespace-pre">
                        <span className="w-4 select-none" style={{ color: 'var(--mm-diff-del-text)' }}>−</span>
                        <span className="text-ink-secondary">{l}</span>
                      </div>
                    ))}
                    {activeFinding.after.split('\n').map((l, i) => (
                      <div key={`a-${i}`} className="flex diff-line-add px-3 py-0.5 whitespace-pre">
                        <span className="w-4 select-none" style={{ color: 'var(--mm-diff-add-text)' }}>+</span>
                        <span className="text-ink">{l}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1">
                  <span className="inline-flex items-center gap-1.5 text-ink-muted">
                    <Check className="w-3.5 h-3.5 text-accent" />
                    Status comment updated in place
                  </span>
                  <a
                    href={`${GITHUB_REPO_URL}/pull/19#issuecomment-8069621070`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    View PR #19 review
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architecture Strip */}
        <section id="how-it-works" className="border-y border-hairline bg-panel">
          <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-12">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-5">
              Review pipeline architecture
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-hairline rounded-panel divide-y sm:divide-y-0 sm:divide-x divide-hairline overflow-hidden bg-canvas">
              {ARCHITECTURE_STEPS.map((item) => (
                <div key={item.step} className="p-5 space-y-1.5">
                  <div className="font-mono text-[11px] text-ink-disabled">{item.step}</div>
                  <div className="text-[14px] font-semibold text-ink">{item.title}</div>
                  <p className="text-[12px] text-ink-muted leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Genuine Differentiators */}
        <section id="product" className="max-w-[1280px] mx-auto px-5 lg:px-8 py-16">
          <div className="max-w-xl mb-10">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-2">
              Design principle
            </div>
            <h2 className="text-[24px] font-semibold tracking-tight text-ink">
              Every change deserves a closer look. Less noise. Better reviews.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8 border-t border-hairline pt-8">
            {DIFFERENTIATORS.map((d) => (
              <div key={d.title} className="space-y-1.5">
                <h3 className="text-[14px] font-semibold text-ink">{d.title}</h3>
                <p className="text-[13px] text-ink-muted leading-relaxed">{d.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Restrained Footer (real links only) */}
      <footer className="border-t border-hairline bg-panel">
        <div className="max-w-[1280px] mx-auto px-5 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-[12px] text-ink-muted">
          <div className="flex items-center gap-2">
            <BrandMark className="w-4 h-4 text-accent" />
            <span className="text-ink font-medium">MergeMind</span>
            <span className="font-mono text-[11px]">v2.0.0</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/dashboard" className="hover:text-ink transition-colors">Console</Link>
            <Link to="/history" className="hover:text-ink transition-colors">History</Link>
            <Link to="/team" className="hover:text-ink transition-colors">Team Health</Link>
            <Link to="/repos" className="hover:text-ink transition-colors">Repositories</Link>
            <a
              href={`${GITHUB_REPO_URL}#readme`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              Documentation
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
