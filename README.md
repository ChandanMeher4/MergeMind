# MergeMind v2.0 — AI Pull Request Reviewer

MergeMind is a full-stack automated Pull Request reviewer built with **React 19 + Vite 8 + Tailwind CSS** (`frontend/`) and **Express 5 + Socket.io + MCP + Qdrant** (`Mergemind/`).

- **Live Frontend (Vercel):** https://merge-mind-one.vercel.app/
- **Backend (Render):** https://mergemind-1.onrender.com

---

## Architecture

```text
MergeMind/
├── demo/                         # Demo vulnerable PR file & presentation script
├── Mergemind/                    # Backend (Render root directory)
│   ├── src/
│   │   ├── config/env.js         # Single source of truth for env, validation & pricing
│   │   ├── middleware/           # Auth (server-side sessions), HMAC webhook check, rate limiter
│   │   ├── routes/               # health, auth (OAuth + CSRF state), api, webhook
│   │   ├── controllers/          # Review lifecycle + repo/PR/history/stats handlers
│   │   ├── services/             # GitHub API, LLM (OpenRouter/OpenAI/Groq), formatter, persistence, sessions
│   │   ├── rag/                  # Shift-invariant feature-hash / API embedder, Qdrant indexer & repo-isolated retriever
│   │   ├── mcp/                  # Stdio MCP client & servers (github-mcp, qdrant-mcp) w/ Zod v4 validation
│   │   └── utils/                # Hunk-aware diff chunker, balanced JSON parser, token tracker, validators, logger
│   └── tests/                    # Automated node:test suite
└── frontend/                     # Frontend (Vercel root directory)
    ├── vercel.json               # SPA rewrites + security headers (CSP, HSTS, X-Frame-Options)
    └── src/
        ├── config/env.js         # API_BASE & WEBHOOK_URL (VITE_API_URL + legacy fallback)
        ├── context/AuthContext.jsx
        ├── services/             # Axios client (auto Bearer + 401 handler) & Socket.io client
        ├── components/           # Navbar, ErrorBoundary, IssueCard, AnimatedCounter
        └── pages/                # LandingPage, Dashboard, ReviewHistory, TeamHealth, NotFound
```

---

## Key Security & Engineering Guarantees

- **HMAC-SHA256 webhook verification:** Rejects unsigned or tampered webhooks (`x-hub-signature-256` checked via `crypto.timingSafeEqual`).
- **Server-side encrypted sessions:** GitHub OAuth tokens are encrypted at rest (AES-256-GCM) on the server and **never** embedded inside the client JWT. Logout immediately revokes the session server-side.
- **OAuth CSRF protection:** Single-use cryptographic `state` nonces validated on callback.
- **Least-privilege authorization:** Manual PR triggers verify repository access and execute using the caller's own GitHub token.
- **Authenticated room-scoped WebSockets:** Socket.io handshakes require a valid session and only stream events to the triggering user and authorized subscribers.
- **Repo-isolated RAG memory:** Qdrant retrieval strictly filters by `repo` (and excludes the active `prNumber` on `synchronize`), storing structured findings summaries with deterministic UUIDv5-style IDs.
- **Hunk-aware diff chunking & inline PR reviews:** Preserves `diff --git` and `@@` headers, tracks exact added right-side line numbers, and posts GitHub inline `\`\`\`suggestion` review comments when lines match.
- **Strict Zod v4 MCP validation & quiet stdio:** Child MCP servers run with `dotenv` quiet mode and stderr-only logging so JSON-RPC streams remain clean.

---

## Environment Variables

### Backend (`Mergemind/.env` and Render)
See [Mergemind/.env.example](Mergemind/.env.example). **Required in production:**
- `JWT_SECRET` (at least 32 random characters — generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
- `GITHUB_WEBHOOK_SECRET` (must match the secret set in GitHub repo Webhook settings)
- `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (OAuth callback: `<BACKEND_URL>/auth/github/callback`)
- `OPENROUTER_API_KEY` (or `OPENAI_API_KEY` / `GROQ_API_KEY` with matching `LLM_PROVIDER`)
- `FRONTEND_URL=https://merge-mind-one.vercel.app`
- `BACKEND_URL=https://mergemind-1.onrender.com`

**Optional:**
- `GITHUB_TOKEN` (used only for automatic webhook reviews when no user session exists)
- `QDRANT_URL` and `QDRANT_API_KEY` (for repo-isolated RAG memory)
- `EMBEDDING_PROVIDER` (`local` default, or `openrouter` / `openai`)
- `DATA_DIR` (mount a persistent disk on Render to keep review history & sessions across restarts)

### Frontend (Vercel)
See [frontend/.env.example](frontend/.env.example):
- `VITE_API_URL=https://mergemind-1.onrender.com`
- `VITE_WEBHOOK_URL=https://mergemind-1.onrender.com/webhook`

---

## Local Development & Verification

```bash
# Backend
cd Mergemind
npm install
cp .env.example .env   # Fill in your values
npm test               # Run automated unit tests (node --test)
npm run dev            # Start with auto-reload on :3000

# Frontend (separate terminal)
cd frontend
npm install
npm run lint
npm run build
npm run dev            # Open http://localhost:5173
```

---

## API Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/` | None | Liveness probe |
| `GET` | `/healthz` | None | Safe readiness summary (no secrets) |
| `GET` | `/auth/github/login` | None | Starts OAuth with CSRF `state` |
| `GET` | `/auth/github/callback` | None | Exchanges code, creates encrypted server session, redirects with session JWT |
| `GET` | `/auth/github/me` | Bearer | Returns authenticated user profile |
| `POST` | `/auth/github/logout` | Bearer | Revokes session immediately |
| `GET` | `/api/repos` | Bearer | Lists accessible GitHub repositories |
| `GET` | `/api/repos/:owner/:repo/pulls` | Bearer | Lists open PRs for a validated repo |
| `POST` | `/api/trigger-review` | Bearer | Starts async review for an authorized repo PR (rate-limited) |
| `GET` | `/api/reviews` | Bearer | Lists user-visible manual + webhook reviews |
| `GET` | `/api/reviews/:id` | Bearer | Full findings, summary, and redacted diff |
| `GET` | `/api/stats?tzOffset=...` | Bearer | Timezone-accurate Team Health & compute stats |
| `POST` | `/webhook` / `/webhooks/github` | HMAC | GitHub `pull_request` webhook (`opened`, `synchronize`, `reopened`) |
