import crypto from "crypto";
import fs from "fs";
import path from "path";
import { env } from "../config/env.js";
import { createLogger } from "../utils/logger.js";
import { normalizeRepo } from "../utils/validators.js";

const log = createLogger("PersistenceStore");

let reviews = [];
let loaded = false;

function getStorePath() {
  return path.join(env.dataDir, "reviews.json");
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  if (env.isTest) return;
  try {
    const file = getStorePath();
    if (!fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(raw)) {
      reviews = raw;
    }
  } catch (err) {
    log.warn("Could not load persisted reviews; starting empty", { error: err.message });
    reviews = [];
  }
}

function persist() {
  if (env.isTest) return;
  try {
    fs.mkdirSync(env.dataDir, { recursive: true });
    const file = getStorePath();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(reviews), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (err) {
    log.warn("Failed to persist reviews", { error: err.message });
  }
}

/**
 * Formats a Date into YYYY-MM-DD in a chosen timezone (defaults to UTC) so
 * daily buckets never shift backwards in positive-offset timezones like IST.
 */
export function formatLocalDateKey(dateInput, tzOffsetMinutes = 0) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeOffset = Number.isFinite(tzOffsetMinutes)
    ? Math.max(-840, Math.min(840, tzOffsetMinutes))
    : 0;
  // Convert JS getTimezoneOffset()-style (minutes behind UTC, e.g. IST = -330)
  // to shifted timestamp whose UTC date equals the user's local calendar date.
  const shifted = new Date(date.getTime() - safeOffset * 60_000);
  return shifted.toISOString().slice(0, 10);
}

export function saveReview({
  repo,
  prNumber,
  diffText = "",
  issues = [],
  prSummary = [],
  tokenReport = null,
  healthScore = 100,
  source = "webhook",
  parseWarnings = [],
  truncated = false,
  skippedFiles = [],
  commentUrl = null,
  userId = null,
  reviewedAt = new Date().toISOString(),
}) {
  ensureLoaded();
  const normalizedRepo = normalizeRepo(repo) || String(repo).toLowerCase();
  const storedDiff =
    typeof diffText === "string" && diffText.length > env.maxDiffStoredChars
      ? `${diffText.slice(0, env.maxDiffStoredChars)}\n... [diff truncated for storage]`
      : diffText;

  const entry = {
    id: crypto.randomUUID(),
    userId: typeof userId === "number" ? userId : null,
    repo: String(repo),
    normalizedRepo,
    prNumber: Number(prNumber),
    source,
    healthScore: Number.isFinite(healthScore) ? healthScore : 100,
    prSummary: Array.isArray(prSummary) ? prSummary : [],
    diffText: storedDiff,
    issues: Array.isArray(issues) ? issues : [],
    tokenReport: tokenReport || null,
    parseWarnings: Array.isArray(parseWarnings) ? parseWarnings : [],
    truncated: Boolean(truncated),
    skippedFiles: Array.isArray(skippedFiles) ? skippedFiles : [],
    commentUrl: commentUrl || null,
    reviewedAt,
  };

  reviews.push(entry);

  // Enforce bounded retention to prevent unbounded memory/disk growth.
  if (reviews.length > env.maxStoredReviews) {
    reviews = reviews.slice(reviews.length - env.maxStoredReviews);
  }

  persist();
  return entry;
}

function isVisibleToUser(review, userId, accessibleRepos) {
  if (review.userId !== null && Number(review.userId) === Number(userId)) {
    return true;
  }
  if (accessibleRepos && accessibleRepos.has(review.normalizedRepo)) {
    return true;
  }
  return false;
}

export function getReviewsForUser(userId, accessibleRepos = null) {
  ensureLoaded();
  return reviews
    .filter((r) => isVisibleToUser(r, userId, accessibleRepos))
    .map((r) => ({
      id: r.id,
      repo: r.repo,
      prNumber: r.prNumber,
      source: r.source,
      healthScore: r.healthScore,
      issueCount: r.issues.length,
      criticalCount: r.issues.filter((i) => i.severity === "critical").length,
      highCount: r.issues.filter((i) => i.severity === "high").length,
      reviewedAt: r.reviewedAt,
    }))
    .sort((a, b) => new Date(b.reviewedAt) - new Date(a.reviewedAt));
}

export function getReviewByIdForUser(id, userId, accessibleRepos = null) {
  ensureLoaded();
  const found = reviews.find((r) => r.id === id);
  if (!found) return null;
  if (!isVisibleToUser(found, userId, accessibleRepos)) return null;
  return found;
}

export function getStatsForUser(userId, accessibleRepos = null, tzOffsetMinutes = 0, nowInput = Date.now()) {
  ensureLoaded();
  const userHistory = reviews.filter((r) => isVisibleToUser(r, userId, accessibleRepos));
  const totalPRs = userHistory.length;
  const allIssues = userHistory.flatMap((r) => r.issues);
  const totalIssues = allIssues.length;

  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, suggestion: 0 };
  const byCategory = {};
  const vulnCounts = {};

  for (const issue of allIssues) {
    if (issue.severity in bySeverity) bySeverity[issue.severity]++;
    const cat = issue.category || "quality";
    byCategory[cat] = (byCategory[cat] || 0) + 1;
    if (cat === "security" && issue.title) {
      vulnCounts[issue.title] = (vulnCounts[issue.title] || 0) + 1;
    }
  }

  const topVuln = Object.entries(vulnCounts).sort((a, b) => b[1] - a[1])[0];
  const hoursSaved = Number((totalPRs * 0.5).toFixed(1));

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCost = 0;
  for (const r of userHistory) {
    if (r.tokenReport?.total) {
      totalInputTokens += Number(r.tokenReport.total.input || 0);
      totalOutputTokens += Number(r.tokenReport.total.output || 0);
      totalCost += Number.parseFloat(String(r.tokenReport.total.cost || "0").replace("$", "")) || 0;
    }
  }

  const avgHealthScore =
    totalPRs === 0
      ? 100
      : Math.round(userHistory.reduce((s, r) => s + (r.healthScore ?? 100), 0) / totalPRs);

  const nowDate = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const DAY_MS = 86_400_000;
  const dailyMap = new Map();
  const dailyKeys = [];

  for (let d = 6; d >= 0; d--) {
    const key = formatLocalDateKey(new Date(nowDate.getTime() - d * DAY_MS), tzOffsetMinutes);
    dailyKeys.push(key);
    dailyMap.set(key, { date: key, prs: 0, issues: 0, critical: 0, high: 0 });
  }

  for (const r of userHistory) {
    const key = formatLocalDateKey(r.reviewedAt, tzOffsetMinutes);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;
    bucket.prs++;
    bucket.issues += r.issues.length;
    for (const issue of r.issues) {
      if (issue.severity === "critical") bucket.critical++;
      if (issue.severity === "high") bucket.high++;
    }
  }

  const daily = dailyKeys.map((k) => dailyMap.get(k));

  const repoMap = {};
  for (const r of userHistory) {
    if (!repoMap[r.normalizedRepo]) {
      repoMap[r.normalizedRepo] = {
        repo: r.repo,
        prs: 0,
        issues: 0,
        critical: 0,
        high: 0,
        healthScoreSum: 0,
      };
    }
    const row = repoMap[r.normalizedRepo];
    row.prs++;
    row.issues += r.issues.length;
    row.healthScoreSum += r.healthScore ?? 100;
    for (const issue of r.issues) {
      if (issue.severity === "critical") row.critical++;
      if (issue.severity === "high") row.high++;
    }
  }

  const leaderboard = Object.values(repoMap)
    .map((row) => ({
      repo: row.repo,
      prs: row.prs,
      issues: row.issues,
      critical: row.critical,
      high: row.high,
      avgHealthScore: Math.round(row.healthScoreSum / row.prs),
      issuesPerPr: Number((row.issues / row.prs).toFixed(1)),
    }))
    .sort((a, b) => b.issuesPerPr - a.issuesPerPr || b.critical - a.critical);

  const todayKey = formatLocalDateKey(nowDate, tzOffsetMinutes);
  const todayReviews = userHistory.filter(
    (r) => formatLocalDateKey(r.reviewedAt, tzOffsetMinutes) === todayKey
  );
  const todayIssues = todayReviews.reduce((sum, r) => sum + r.issues.length, 0);
  const todayTokens = todayReviews.reduce((sum, r) => sum + (r.tokenReport?.total?.grand || 0), 0);
  const todayCost = todayReviews.reduce(
    (sum, r) => sum + (Number.parseFloat(String(r.tokenReport?.total?.cost || "0").replace("$", "")) || 0),
    0
  );

  return {
    totalPRs,
    totalIssues,
    avgHealthScore,
    bySeverity,
    byCategory,
    topVulnerability: topVuln ? { title: topVuln[0], count: topVuln[1] } : null,
    hoursSaved,
    activeModel: env.llm.model,
    activeProvider: env.llm.provider,
    embeddingProvider: env.embeddings.provider,
    tokenUsage: {
      totalInput: totalInputTokens,
      totalOutput: totalOutputTokens,
      totalGrand: totalInputTokens + totalOutputTokens,
      totalCost: `$${totalCost.toFixed(4)}`,
    },
    daily,
    leaderboard,
    today: {
      prs: todayReviews.length,
      issues: todayIssues,
      hoursSaved: Number((todayReviews.length * 0.5).toFixed(1)),
      tokens: todayTokens,
      cost: `$${todayCost.toFixed(4)}`,
    },
  };
}

export function clearReviewsForTest() {
  reviews = [];
  loaded = true;
}
