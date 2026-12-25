# MergeMind — Live Demo Script

> **Total demo time: ~4 minutes.**

## Pre-Show Setup

1. Start the backend (`cd Mergemind && npm start`) and frontend (`cd frontend && npm run dev`) — or use the hosted Vercel & Render deployments.
2. Confirm `GET /healthz` shows `"status": "ok"` and your LLM provider configured.
3. Open a test PR containing [demo_bad_code.js](demo_bad_code.js) (wait to trigger the review until presenting).

## Demo Walkthrough

1. **The Hook (30s):** Explain how MergeMind automates first-pass security, bug, and performance reviews with repo-specific historical context.
2. **Live Analysis Console (90s):** Open `/dashboard`, sign in with GitHub, pick the test repo and PR, and click **Trigger Analysis**. Narrate the real-time per-chunk logs, diff excerpts, severity-ranked `IssueCard` findings, and one-click **Copy Fix** button.
3. **GitHub Review Output (30s):** Refresh the PR on GitHub to show the health score report, severity breakdown, and inline PR review suggestion comments on changed lines.
4. **Team Health & History (60s):** Open `/team` for timezone-accurate 7-day trends, category breakdown, token/cost tracking, and repo leaderboard; open `/history` to filter past manual and webhook reviews.
5. **Repo-Isolated RAG Memory (30s):** Highlight how Qdrant stores structured review findings scoped strictly per repository, excluding the current PR to flag recurring issues honestly without cross-repo leaks.

## Key Technical Talking Points

| Question | Answer |
|---|---|
| "Which LLM does it use?" | Configured via `LLM_PROVIDER` / `LLM_MODEL` — defaults to OpenRouter `openai/gpt-4o-mini` (also supports OpenAI and Groq). |
| "How is RAG isolated?" | Every Qdrant lookup enforces a keyword payload filter on `repo` plus a defense-in-depth payload check and excludes the active `prNumber`. |
| "What about security?" | HMAC-SHA256 webhook verification, encrypted server-side OAuth sessions (no GitHub token in client JWT), OAuth `state` CSRF nonces, Helmet + CSP headers, rate limiting, and authenticated room-scoped WebSockets. |
| "How do one-click fixes work?" | The hunk-aware diff chunker records exact added right-side line numbers and posts native GitHub PR review comments with `suggestion` blocks. |
