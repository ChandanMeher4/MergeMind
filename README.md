<div align="center">

<a href="https://merge-mind-one.vercel.app/">
  <img src="docs/assets/mergemind-banner.svg" alt="MergeMind v2.0.0 — Every change deserves a closer look." width="100%" />
</a>

<br />

[![Live App](https://img.shields.io/badge/LIVE_APP-merge--mind--one.vercel.app-22C55E?style=flat-square&labelColor=111216)](https://merge-mind-one.vercel.app/)
[![Backend Health](https://img.shields.io/badge/API-mergemind--1.onrender.com%2Fhealthz-22C55E?style=flat-square&labelColor=111216)](https://mergemind-1.onrender.com/healthz)
[![Tests](https://img.shields.io/badge/TESTS-22%2F22_PASSING-22C55E?style=flat-square&labelColor=111216)](#testing--verification)
[![Vulnerabilities](https://img.shields.io/badge/NPM_AUDIT-0_CVES-22C55E?style=flat-square&labelColor=111216)](#security-posture)
[![Version](https://img.shields.io/badge/VERSION-2.0.0-9298A3?style=flat-square&labelColor=111216)](https://github.com/ChandanMeher4/MergeMind)
[![Stack](https://img.shields.io/badge/STACK-React_19_%C2%B7_Express_5_%C2%B7_MCP_%C2%B7_Qdrant-9298A3?style=flat-square&labelColor=111216)](#architecture)

<p>
  <strong>An engineering instrument for pull-request review.</strong><br />
  No purple glow blobs. No duplicate bot spam. No black-box prompts.<br />
  Just real diffs, repo-isolated memory, inline GitHub patches, and verifiable security.
</p>

<p>
  <a href="https://merge-mind-one.vercel.app/"><strong>Launch App ↗</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/ChandanMeher4/MergeMind/pull/19"><strong>Live Test (PR #19) ↗</strong></a>
  &nbsp;·&nbsp;
  <a href="#quickstart"><strong>Quickstart</strong></a>
  &nbsp;·&nbsp;
  <a href="#architecture"><strong>Architecture</strong></a>
  &nbsp;·&nbsp;
  <a href="#api--realtime-contracts"><strong>API Reference</strong></a>
</p>

</div>

---

> **Design Principle —** *Every change deserves a closer look. Less noise. Better reviews.*
> MergeMind is built to stay open all day beside GitHub: it makes five things unmistakable — **what changed**, **what is wrong**, **why it matters**, **how to fix it**, and **whether it actually shipped to GitHub**.

<br />

## Contents

- [Why MergeMind Exists](#why-mergemind-exists)
- [Live Field Test — PR #19](#live-field-test--pr-19)
- [The Precision Workspace UI](#the-precision-workspace-ui)
- [Architecture](#architecture)
- [How the Review Pipeline Works](#how-the-review-pipeline-works)
- [Security Posture](#security-posture)
- [RAG & Dual MCP Servers](#rag--dual-mcp-servers)
- [Repository Layout](#repository-layout)
- [API & Real-Time Contracts](#api--real-time-contracts)
- [Configuration Reference](#configuration-reference)
- [Quickstart](#quickstart)
- [Deployment (Vercel + Render)](#deployment-vercel--render)
- [Testing & Verification](#testing--verification)
- [Honest Limitations & Roadmap](#honest-limitations--roadmap)

---

## Why MergeMind Exists

Most "AI PR reviewers" are a single prompt glued to a webhook that dumps a wall of markdown onto your pull request and forgets everything five seconds later.

MergeMind is engineered differently:

| Capability | What MergeMind Actually Does |
| :--- | :--- |
| **One live comment, zero spam** | Immediately reacts with `eyes` when a PR opens, posts a status comment marked with `<!-- mergemind-review -->`, and **PATCHes that exact comment in place** on completion or subsequent pushes. |
| **Native inline suggestions** | Parses unified diffs along file and `@@` hunk boundaries, skips lockfiles/binaries/deletions, tracks exact right-side added line numbers, and publishes GitHub PR Review comments with one-click **`suggestion`** blocks. |
| **One-click auto-review** | Toggle signed webhooks directly from `/dashboard` or `/repos` (`pull_request` + `issue_comment`). Draft PRs are skipped automatically until marked ready for review; collaborators can re-run anytime with `@mergemind review`. |
| **Repo-isolated RAG memory** | Indexes structured findings summaries (not just raw diffs) in Qdrant with deterministic UUIDv5-style IDs, mandatory `repo` keyword filtering, and `prNumber` exclusion so `synchronize` runs never echo themselves or leak private code across repos. |
| **Dual MCP server design** | Delegates GitHub and Qdrant operations to two isolated Node child processes (`github-mcp`, `qdrant-mcp`) communicating over quiet stdio JSON-RPC with Zod v4 schema validation. |
| **Total transparency** | Exposes confidence scores, 6-axis quality breakdowns (`security`, `bugs`, `performance`, `architecture`, `testability`, `quality`), skipped files with reasons, parser warnings, truncation notices, and API-reported vs. estimated token costs. |

---

## Live Field Test — PR #19

<img src="docs/assets/pr19-timeline.svg" alt="PR #19 response timeline comparing MergeMind, Vercel, and CodeRabbit" width="100%" />

On a live pull request ([`ChandanMeher4/MergeMind#19`](https://github.com/ChandanMeher4/MergeMind/pull/19)) introducing `demo/silly_coffee_shop.js`:

- **`15:14:24Z` (+0s):** MergeMind added an `eyes` reaction and posted its live reviewing placeholder — *1 second before the Vercel Preview Bot (`15:14:25Z`) and 7 seconds before CodeRabbit (`15:14:31Z`)*.
- **`15:14:49Z` (+25s):** MergeMind updated that **same comment** ([`#issuecomment-8069621070`](https://github.com/ChandanMeher4/MergeMind/pull/19#issuecomment-8069621070)) with a full health score (`62/100`), PR summary, severity counts (`2 high · 1 medium`), and token report.
- **Same run:** Published **3 inline PR review comments** with native GitHub `suggestion` blocks on lines **10** (SQL injection), **20** (N+1 query), and **24** (missing error handling).

> *Transparency note:* These timestamps come from one specific live test run, not a guaranteed latency SLA. In that same test, the default `openai/gpt-4o-mini` model also missed four additional seeded flaws (MD5 hashing, `<=` off-by-one, unchecked `rows[0]`, insecure cookie flags) — see [Honest Limitations](#honest-limitations--roadmap).

---

## The Precision Workspace UI

MergeMind separates its public **marketing shell** (`/`) from a fixed-sidebar **engineering workspace** (`/dashboard`, `/history`, `/team`, `/repos`). Dark graphite is default (`#0D0E11` canvas, `#111216` panel, `#22242B` hairline borders, emerald `#22C55E` accent), alongside a genuine GitHub-grade **Light** theme and **System** sync — bundled locally with **Geist Variable** and **JetBrains Mono Variable** fonts.

<div align="center">
  <img src="docs/assets/console-preview.jpg" alt="MergeMind Console workbench layout mockup" width="100%" />
  <sub><em>Console workbench design target implemented in v2.0 (illustrative sample content in mockup; live data comes directly from the API &amp; Socket.io).</em></sub>
</div>

<br />

### Routes & Workspaces

| Route | Shell | What It Does |
| :--- | :--- | :--- |
| **`/`** | Marketing | Editorial hero, interactive product preview built from the real PR #19 test, 4-stage pipeline strip, genuine differentiators, and minimal footer. |
| **`/dashboard`** | Workspace | Two-column IDE review console: searchable repo/PR selectors (lock icon, author avatar, relative age, short `head_sha`), separated **Run review** action vs. **Auto-review** webhook switch, 6-stage measured pipeline timeline, and 5 tabs (**Findings**, **Changed diff**, **Run summary**, **Activity log**, **Tokens**). |
| **`/history`** | Workspace | Dense master-detail explorer with search, repo/source/severity filters, date/health sorting, `/history?id=<UUID>` & `?repo=<owner/repo>` deep links, `J`/`K` navigation, and shared Findings/Diff/Summary/Tokens views. |
| **`/team`** | Workspace | 4-group KPI strip (honest *Est. hours saved* `0.5h/PR` model + stacked severity micro-bar), **Recharts** 7-day stacked issue + PR line composed chart (timezone-aware via `tzOffset`), horizontal category chart, sortable leaderboard linking into `/history`, top recurring vulnerability, and compute cost breakdown. |
| **`/repos`** | Workspace | Dedicated webhook control plane: public/private & active/inactive filters, bounded-concurrency webhook status checks, per-repo detail panel (ID, events, endpoint, boolean secret readiness), sequential bulk enable (up to 5 per click — no fake bulk API), and live `/healthz` diagnostics. |

### Keyboard Workflow

| Shortcut | Action |
| :--- | :--- |
| `Ctrl / Cmd + K` | Open command palette (navigation, copy webhook URL, theme switch, sign out) |
| `G` then `D` | Jump to **Console** (`/dashboard`) |
| `G` then `H` | Jump to **History** (`/history`) |
| `G` then `T` | Jump to **Team Health** (`/team`) |
| `G` then `R` | Jump to **Repositories** (`/repos`) |
| `J` / `K` | Step through reviews in **History** |
| `Esc` | Close active palette, popover, or mobile drawer |

*Shortcuts never fire inside inputs, textareas, selects, or editable elements.*

### Diff & Syntax Engine
- **Unified & Split modes** with separate old/new line numbers, red/green change gutters, file rail with `+/-` counts and finding badges, skipped files with exact reasons, and issue-to-diff line jumping.
- **Lazy pure-JS Shiki highlighting** (`createJavaScriptRegexEngine`) — loads language grammars on demand *only* when viewing code, keeping the initial landing bundle lean (`~385 kB`) and requiring **no WASM**, so Vercel's strict `script-src 'self'` CSP remains completely intact.
- **No fabricated code:** Finding cards show a side-by-side **Before / After** view *only* when real diff lines can be extracted from `diffText`; otherwise they honestly label the code block **Suggested replacement**.

---

## Architecture

<img src="docs/assets/architecture.svg" alt="MergeMind v2.0.0 System Architecture Diagram" width="100%" />

### Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`frontend/`)** | React 19.2 · Vite 8 · Tailwind CSS 3.4 · React Router 7 · Recharts · Shiki (pure JS engine) · Sonner · Geist & JetBrains Mono (Fontsource) · Socket.io Client · Axios |
| **Backend (`Mergemind/`)** | Node.js `>=20` (ESM) · Express 5 · Socket.io 4.8 · Helmet 9 · Zod 4 · JSON Web Token · Axios · OpenAI SDK (OpenRouter / OpenAI / Groq compatible) |
| **AI & Memory** | OpenRouter (`openai/gpt-4o-mini` default) · Pluggable OpenAI / Groq · Qdrant Cloud · 384-d signed feature-hash local embedder (or OpenRouter/OpenAI API embeddings) |
| **Protocol Layer** | `@modelcontextprotocol/sdk` (`github-mcp` + `qdrant-mcp` over quiet stdio JSON-RPC) |
| **Hosting** | Vercel (`frontend` root, SPA rewrites + CSP/HSTS) · Render (`Mergemind` root) |

---

## How the Review Pipeline Works

1. **Trigger enters** via either an HMAC-verified GitHub webhook (`pull_request` opened/synchronize/reopened/ready_for_review, or authorized `@mergemind review` `issue_comment`), or an authenticated `POST /api/trigger-review` call.
   - Draft PRs are skipped automatically until `ready_for_review`.
   - Bot comments and unauthorized commenters (`author_association` not in `OWNER | MEMBER | COLLABORATOR`) are ignored.
   - An in-flight lock (`repo#prNumber`) deduplicates overlapping reviews (`409` on manual trigger).
2. **Instant acknowledgement:** MergeMind adds an `eyes` reaction and creates (or reuses via `<!-- mergemind-review -->`) a live placeholder comment on the PR.
3. **Fetch & chunk:** `github-mcp` fetches metadata (`headSha`, base/head branches, title) and unified diff in parallel. `diffChunker.js` splits by file and `@@` hunk boundaries, skips lockfiles (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, etc.), binaries, and deletions, caps total chunks (`MAX_DIFF_CHUNKS`), and records exact right-side added line numbers.
4. **PR summary:** Generates 3–5 concise bullets treating the diff strictly as untrusted data inside `<untrusted_pr_diff>` tags.
5. **Per-chunk analysis & streaming:** For each chunk:
   - Queries `qdrant-mcp` (`retrieveSimilar`) strictly scoped to `repo` with `excludePrNumber`.
   - Calls the LLM with strict JSON schema instructions and untrusted-data boundaries.
   - Parses output with a balanced-bracket JSON scanner + Zod-aligned normalizer (`reviewParser.js`) — **never silently drops unparseable chunks as "clean"**.
   - Records real API `usage` (falling back to full-prompt estimation flagged `estimated: true`) with accurate model pricing.
   - Streams `review-update` events over authenticated, room-scoped Socket.io (`user:<id>` and authorized `repo:<normalized>`).
   - Indexes a redacted diff excerpt + **structured findings summary** back into Qdrant asynchronously.
6. **Publish:** Deduplicates findings, computes the PR health score (`0–100`), posts **native inline PR review comments** on verified added lines (`postInlineReview`), and **PATCHes the live status comment** with the complete markdown report (escaped fences + `\u003c` JSON escaping).
7. **Persist:** Saves the review atomically to `persistenceStore.js` (bounded retention, secret-redacted diff capped at `50k` chars) and emits `reviewId` + final `healthScore` so the Console links directly to `/history?id=<reviewId>`.

---

## Security Posture

Every boundary in v2.0.0 is hardened by default (with **0 npm audit vulnerabilities** across both backend and frontend):

| Threat | Mitigation |
| :--- | :--- |
| **Forged / spoofed webhooks** | `verifyGitHubWebhook` checks `x-hub-signature-256` against `req.rawBody` using `crypto.timingSafeEqual`. Fails closed (`503`) when `GITHUB_WEBHOOK_SECRET` is unset. |
| **Hardcoded or weak JWT secrets** | Production startup fails fast unless `JWT_SECRET` is explicitly set (`>= 32` chars). Dev generates an ephemeral random secret in memory. `jwt.verify` pins `algorithms: ["HS256"]`. |
| **OAuth token theft via XSS / `localStorage`** | Raw GitHub `repo`-scoped OAuth tokens are **never** placed inside client JWTs. They are encrypted at rest (**AES-256-GCM**) in server-side `sessionStore.js`; the client JWT holds only `{ sub, username, avatar_url, sid }`. Logout revokes the session immediately. |
| **OAuth login CSRF** | Single-use cryptographic `state` nonces validated on `/auth/github/callback`. |
| **Confused-deputy repo access** | `POST /api/trigger-review` verifies caller access with the **caller's own GitHub token** and runs the review under that token rather than a global admin token. |
| **Cross-tenant RAG data leakage** | Qdrant creates keyword/integer payload indexes on `repo` and `prNumber`; `retriever.js` enforces a mandatory `repo` filter + `must_not` on `prNumber` + defense-in-depth payload check in JS. |
| **Anonymous WebSocket eavesdropping** | Socket.io handshakes require a valid server-verified session. Clients only receive `user:<id>` events or `repo:<normalized>` rooms after GitHub repo access verification. |
| **URL path traversal / SSRF** | `parseRepoFullName` and `parsePositiveInt` strictly reject `..`, extra slashes, and non-positive PR numbers before any GitHub API call. |
| **Markdown / HTML / prompt injection** | Diffs and RAG excerpts are wrapped in `<untrusted_*>` boundaries; GitHub comments neutralize dangerous HTML tags, use collision-proof dynamic backtick fences, and escape `<` as `\u003c` inside raw JSON blocks. |
| **Secret leakage in diffs/logs** | `redactSecretsPreview()` scrubs common GitHub, OpenRouter, OpenAI, and Groq token prefixes before streaming or storing diffs. |
| **Abuse & browser attacks** | Sliding-window bounded rate limiters (`429` + `Retry-After`), `helmet` headers, explicit CORS allowlist, `5mb` JSON cap, and strict Vercel CSP (no `wasm-unsafe-eval`, no external font CDNs), HSTS, `X-Frame-Options: DENY`. |

---

## RAG & Dual MCP Servers

### Embedder (`Mergemind/src/rag/embedder.js`)
- **Default (`EMBEDDING_PROVIDER=local`):** A deterministic, **shift-invariant, zero-centered 384-d signed feature-hashing embedder** (Weinberger et al.) over code tokens, `camelCase`/`snake_case` subwords, API bigrams (e.g. `db::execute`, `create hash::md5`), and character 4-grams, with sublinear TF scaling and L2 normalization. Unlike naive positional char-code sums, vectors span `[-1, 1]^384`, survive leading indentation changes, and reliably separate similar vs. unrelated code with zero extra API cost.
- **Optional API embeddings (`openrouter` / `openai`):** Uses `openai/text-embedding-3-small` (1536-d). Collection names encode provider and dimension (`pr-history-<provider>-<dim>`) so switching providers never causes dimension collisions.
- **Idempotent indexing:** Point IDs are deterministic UUIDv5-style hashes of `repo::prNumber::chunkIndex::kind` — concurrent chunk writes never overwrite each other.

### MCP Tool Inventory (Quiet Stdio JSON-RPC)

All child MCP servers set `MCP_STDIO=1`, run `dotenv.config({ quiet: true })`, route logs strictly to `stderr`, expose accurate Zod v4 `z.toJSONSchema()` tool schemas, and validate every incoming invocation with `tool.schema.safeParse()`.

| Server | Tool | Purpose |
| :--- | :--- | :--- |
| `github-mcp` | `getPrMetadata` | Fetches PR title, body, branches, `headSha`, and stats |
| `github-mcp` | `getPrDiff` | Fetches unified PR diff (`application/vnd.github.v3.diff`, 5 MB cap) |
| `github-mcp` | `listChangedFiles` | Lists modified files, statuses, and additions/deletions |
| `github-mcp` | `postReviewComment` | Posts the markdown summary report comment |
| `github-mcp` | `postInlineReview` | Posts batched inline PR review comments with native `suggestion` blocks |
| `qdrant-mcp` | `retrieveSimilar` | Repo-isolated similarity search excluding the active `prNumber` |
| `qdrant-mcp` | `storeChunk` | Upserts structured findings summary + redacted diff excerpt |
| `qdrant-mcp` | `searchByRepo` | Scrolls indexed review records strictly scoped to one repo |

---

## Repository Layout

```text
MergeMind/
├── docs/assets/                   # Bespoke SVG banner, PR #19 timeline, architecture & preview
├── demo/
│   ├── DEMO_SCRIPT.md             # 4-minute live demo walkthrough
│   └── demo_bad_code.js           # Synthetic vulnerable PR file (fake example keys only)
├── Mergemind/                     # Backend — Render root directory
│   ├── .env.example
│   ├── package.json               # start, dev, test (node --test), Node >=20
│   ├── src/
│   │   ├── server.js              # HTTP + authenticated Socket.io + graceful shutdown
│   │   ├── app.js                 # Express 5, Helmet, CORS, rawBody capture, error handler
│   │   ├── config/env.js          # Single source of truth for env, validation & pricing
│   │   ├── middleware/            # auth.js, rateLimit.js, webhookSignature.js
│   │   ├── routes/                # healthRoutes, authRoutes, apiRoutes, webhookRoutes
│   │   ├── controllers/           # reviewController.js, githubApiController.js
│   │   ├── services/              # githubService, llmService, reviewPipeline,
│   │   │                          # reviewFormatter, sessionStore, persistenceStore
│   │   ├── rag/                   # embedder.js, qdrantClient.js, indexer.js, retriever.js
│   │   ├── mcp/
│   │   │   ├── client/            # mcpClient.js (single-flight init + crash reset), toolRegistry.js
│   │   │   ├── shared/            # mcpError.js, toolSchema.js (Zod v4)
│   │   │   └── servers/           # github-mcp/ (5 tools), qdrant-mcp/ (3 tools)
│   │   └── utils/                 # diffChunker, reviewParser, tokenTracker, validators, logger
│   └── tests/                     # 6 test files · 22 passing unit tests
└── frontend/                      # Frontend — Vercel root directory
    ├── .env.example
    ├── index.html                 # Title, meta description, theme color
    ├── vercel.json                # SPA rewrites + strict CSP/HSTS security headers
    ├── tailwind.config.js         # Semantic CSS-variable color/font/radius mapping
    └── src/
        ├── main.jsx               # Local Fontsource Geist + JetBrains Mono imports
        ├── App.jsx                # ThemeProvider, AuthProvider, lazy routes, Toaster
        ├── config/env.js          # API_BASE & WEBHOOK_URL resolver
        ├── context/               # AuthContext.jsx, ThemeContext.jsx
        ├── hooks/                 # useHealthStatus.js, useKeyboardShortcuts.js
        ├── services/              # api.js (Bearer + 401 handler), socket.js
        ├── styles/tokens.css      # Complete dark graphite + light theme tokens
        ├── utils/                 # cn, diffParser, highlighter (Shiki JS),
        │                          # formatters, pipelineStages, reviewFilters
        ├── components/
        │   ├── shell/             # AppShell, Sidebar, Topbar, CommandPalette, ThemeToggle
        │   ├── console/           # SearchableSelectors, WebhookPopover, PipelineTimeline,
        │   │                      # ActivityLogView, RunSummaryView, TokenReportView
        │   ├── findings/          # FindingsPanel, FindingCard, ScoreBreakdown
        │   ├── diff/              # DiffViewer (unified/split + Shiki)
        │   ├── shared/            # Button, Badge, Controls, ErrorBoundary
        └── pages/                 # LandingPage, Dashboard, ReviewHistory,
                                   # TeamHealth, Repositories, NotFound
```

---

## API & Real-Time Contracts

<details>
<summary><strong>REST Endpoints (click to expand)</strong></summary>

| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | None | Liveness text probe |
| `GET` | `/healthz` | None | Safe readiness summary (`status`, `version`, `llm`, `rag`, `webhooksConfigured`, `oauthConfigured`) |
| `GET` | `/auth/github/login` | None | Redirects to GitHub OAuth with single-use CSRF `state` |
| `GET` | `/auth/github/callback` | None | Creates AES-256-GCM server session, redirects with session JWT in `#token=` |
| `GET` | `/auth/github/me` | Bearer | `{ id, username, avatar_url }` |
| `POST` | `/auth/github/logout` | Bearer | Revokes session server-side |
| `GET` | `/api/repos` | Bearer | Up to 100 accessible repos (caches repo list in session for 5 min) |
| `GET` | `/api/repos/:owner/:repo/pulls` | Bearer | Up to 50 open PRs (`head_sha`, author avatar, timestamps) |
| `GET` | `/api/repos/:owner/:repo/webhook` | Bearer | Webhook status, ID, events, URL, `serverSecretReady` |
| `POST` | `/api/repos/:owner/:repo/webhook` | Bearer | Installs/activates signed webhook (`pull_request`, `issue_comment`); requires repo admin |
| `DELETE` | `/api/repos/:owner/:repo/webhook` | Bearer | Removes webhook; requires repo admin |
| `POST` | `/api/trigger-review` | Bearer | Starts async review (`202`, `409` if running, `403` if denied, `429` rate-limited) |
| `GET` | `/api/reviews` | Bearer | User's manual runs + webhook runs for accessible repos |
| `GET` | `/api/reviews/:id` | Bearer | Full detail (findings, summary, redacted diff, `tokenReport`, `parseWarnings`, `skippedFiles`) |
| `GET` | `/api/stats?tzOffset=<mins>` | Bearer | Timezone-aware 7-day metrics, category counts, leaderboard, cost totals (`-330` for IST) |
| `POST` | `/webhook` · `/webhooks/github` | HMAC | GitHub `pull_request` + `@mergemind review` `issue_comment` webhooks |

</details>

<details>
<summary><strong>Socket.io <code>review-update</code> Payload (click to expand)</strong></summary>

Connect once per authenticated session: `io(API_BASE, { auth: { token } })`. Clients subscribe/unsubscribe to repo rooms via `subscribe-repo` / `unsubscribe-repo` (access verified server-side).

```ts
interface ReviewUpdateEvent {
  repo: string;          // "owner/repo"
  prNumber: number;
  status?: string;       // Current pipeline stage label
  progress?: number;     // 0..100
  log?: string;          // Single chronological timeline message
  chunkDiff?: string;    // Redacted unified diff chunk with headers
  newReviews?: Issue[];  // Incremental findings from completed chunk
  reviewId?: string;     // Sent on completion for /history?id= deep link
  healthScore?: number;  // 0..100
  commentUrl?: string;   // Arrives early as soon as placeholder posts
  isError?: boolean;     // Preserves prior logs on failure
}
```

</details>

---

## Configuration Reference

### Backend (`Mergemind/.env` & Render)

| Variable | Required | Default | Purpose |
| :--- | :---: | :--- | :--- |
| `JWT_SECRET` | **Prod** | Ephemeral dev key | Signs session JWTs & derives AES-256-GCM key (`>= 32` chars) |
| `GITHUB_WEBHOOK_SECRET` | **Prod** | — | HMAC-SHA256 secret shared with GitHub webhooks |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Yes | — | GitHub OAuth App credentials |
| `FRONTEND_URL` | Yes | `http://localhost:5173` | Redirect target & default CORS origin |
| `BACKEND_URL` | Yes | `http://localhost:3000` | OAuth callback & webhook target base URL |
| `OPENROUTER_API_KEY` | Yes* | — | Default LLM provider key (*or `OPENAI_API_KEY` / `GROQ_API_KEY`) |
| `GITHUB_TOKEN` | Webhooks | — | Fine-grained PAT (Contents R, Pull Requests R/W, Issues R/W) for headless webhook runs |
| `LLM_PROVIDER` / `LLM_MODEL` | No | Auto / `openai/gpt-4o-mini` | `openrouter` · `openai` · `groq` |
| `QDRANT_URL` / `QDRANT_API_KEY` | No | Disabled | Enables repo-isolated vector memory |
| `EMBEDDING_PROVIDER` | No | `local` | `local` (384-d signed feature hash) · `openrouter` · `openai` |
| `MAX_DIFF_CHUNKS` / `CHUNK_MAX_CHARS` | No | `20` / `3500` | Controls PR cost and context sizing |
| `LLM_TIMEOUT_MS` / `LLM_MAX_RETRIES` | No | `45000` / `2` | LLM request resilience |
| `DATA_DIR` | No | `./data` | Mount a Render Persistent Disk here to persist history & sessions |
| `NODE_ENV` | Prod | `development` | Enables strict production security checks |

### Frontend (`frontend/.env` & Vercel)

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `VITE_API_URL` | Yes | Backend API base URL (falls back to legacy `VITE_BACKEND_URL`) |
| `VITE_WEBHOOK_URL` | No | Webhook display URL (defaults to `<VITE_API_URL>/webhook`) |

---

## Quickstart

Generate fresh backend secrets locally (never commit `.env`):

```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex')); console.log('GITHUB_WEBHOOK_SECRET=' + require('crypto').randomBytes(32).toString('hex'));"
```

Run both services locally in separate terminals:

```bash
# 1) Backend
cd Mergemind
npm install
cp .env.example .env      # fill in your keys
npm test                  # 22/22 unit tests
npm run dev               # http://localhost:3000

# 2) Frontend
cd frontend
npm install
npm run lint              # 0 errors, 0 warnings
npm run build             # production build check
npm run dev               # http://localhost:5173
```

---

## Deployment (Vercel + Render)

1. **Render (`MergeMind-1`):** Root directory `Mergemind`, start command `npm start`. Configure `NODE_ENV=production`, `JWT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `FRONTEND_URL`, `BACKEND_URL`, GitHub OAuth keys, `GITHUB_TOKEN`, `OPENROUTER_API_KEY`, and Qdrant keys.
2. **GitHub OAuth App:** Set Authorization callback URL to `<BACKEND_URL>/auth/github/callback`.
3. **Vercel (`merge-mind`):** Root directory `frontend`. Configure `VITE_API_URL` and `VITE_WEBHOOK_URL`. `vercel.json` handles SPA rewrites and strict CSP/HSTS headers automatically.
4. **Enable Auto-Review:** Sign in at `/dashboard` or `/repos` and flip **Auto-Review** `ON` on any repo where you have admin access (no manual webhook form needed).
5. **Verify readiness:** Confirm `GET <BACKEND_URL>/healthz` reports `"status": "ok"`, `"webhooksConfigured": true`, `"oauthConfigured": true`, and `"llm": { "configured": true }`.

---

## Testing & Verification

```bash
cd Mergemind && npm test        # chunker, embedder, parser, security, stats, webhook automation (22/22)
cd frontend && npm run lint     # ESLint 9 + strict react-hooks rules (0 errors, 0 warnings)
cd frontend && npm run build    # Vite 8 production build with lazy Shiki & Recharts chunks
```

Want to present MergeMind live? See [`demo/DEMO_SCRIPT.md`](demo/DEMO_SCRIPT.md) and [`demo/demo_bad_code.js`](demo/demo_bad_code.js).

---

## Honest Limitations & Roadmap

- **Ephemeral storage on free Render tier:** Without a persistent disk (`DATA_DIR`) or external database, review history and sessions reset on redeploy/spin-down. *Planned:* Postgres / Supabase storage + real `?days=` and `?repo=` stats filters.
- **Fine-grained PAT for webhooks:** Automated webhook reviews currently authenticate with `GITHUB_TOKEN` (comments post under the token owner's account). *Planned:* Convert to a **GitHub App (`mergemind[bot]`)** with org-wide install and Check Runs merge gates.
- **Model recall on default tier:** `openai/gpt-4o-mini` is fast and cheap but can miss subtler bugs (as observed on PR #19). Switching `LLM_MODEL` on Render to `openai/gpt-4o` or `anthropic/claude-sonnet-4` improves recall with zero code changes.
- **Lexical default embeddings:** The zero-cost local feature-hash embedder is shift-invariant and fast, but lexical — not deep neural semantics. Set `EMBEDDING_PROVIDER=openrouter` (`openai/text-embedding-3-small`) to upgrade.
- **On the roadmap:** Incremental `synchronize` commit-range reviews, conversational replies on inline PR comments (`pull_request_review_comment`) feeding team decisions back into Qdrant, per-repo `.mergemind.yml` configuration, Slack/Discord critical alerts, and Playwright E2E coverage.

---

<div align="center">

<sub>Built by <a href="https://github.com/ChandanMeher4">Chandan Meher</a> &nbsp;·&nbsp; <a href="https://merge-mind-one.vercel.app/">merge-mind-one.vercel.app</a> &nbsp;·&nbsp; MergeMind v2.0.0</sub>

</div>
