import {
  getUserRepos,
  getRepoPulls,
  getRepoWebhookStatus,
  upsertRepoWebhook,
  removeRepoWebhook,
} from "../services/githubService.js";
import { env } from "../config/env.js";
import { getSessionRepoCache, setSessionRepoCache } from "../services/sessionStore.js";
import { getReviewsForUser, getReviewByIdForUser, getStatsForUser } from "../services/persistenceStore.js";
import { parseRepoFullName } from "../utils/validators.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("GitHubApiController");

async function resolveAccessibleRepos(user) {
  const cached = getSessionRepoCache(user.sid);
  if (cached) return cached;
  try {
    const repos = await getUserRepos(user.githubToken, { perPage: 100 });
    const names = repos.map((r) => r.full_name);
    setSessionRepoCache(user.sid, names);
    return new Set(names.map((n) => n.toLowerCase()));
  } catch (err) {
    log.warn("Could not refresh accessible repo cache", { error: err.message });
    return null;
  }
}

export async function listRepos(req, res) {
  try {
    const repos = await getUserRepos(req.user.githubToken, { perPage: 100 });
    setSessionRepoCache(
      req.user.sid,
      repos.map((r) => r.full_name)
    );
    return res.json(repos);
  } catch (err) {
    const status = err.response?.status;
    log.warn("Failed to fetch user repos", { status, error: err.message });
    if (status === 401) {
      return res.status(401).json({ error: "GitHub authorization expired. Please sign in again." });
    }
    return res.status(502).json({ error: "Failed to fetch repositories from GitHub." });
  }
}

export async function listPulls(req, res) {
  const parsedRepo = parseRepoFullName(`${req.params.owner}/${req.params.repo}`);
  if (!parsedRepo) {
    return res.status(400).json({ error: "Invalid repository owner or name." });
  }

  try {
    const pulls = await getRepoPulls(req.user.githubToken, parsedRepo.fullName);
    return res.json(pulls);
  } catch (err) {
    const status = err.response?.status;
    log.warn("Failed to fetch PRs", { repo: parsedRepo.fullName, status, error: err.message });
    if (status === 404 || status === 403) {
      return res.status(status).json({ error: "Repository not found or access denied." });
    }
    return res.status(502).json({ error: "Failed to fetch pull requests from GitHub." });
  }
}

export async function listReviews(req, res) {
  const accessible = await resolveAccessibleRepos(req.user);
  return res.json(getReviewsForUser(req.user.id, accessible));
}

export async function getReview(req, res) {
  const accessible = await resolveAccessibleRepos(req.user);
  const review = getReviewByIdForUser(req.params.id, req.user.id, accessible);
  if (!review) return res.status(404).json({ error: "Review not found" });
  return res.json(review);
}

export async function getStats(req, res) {
  const accessible = await resolveAccessibleRepos(req.user);
  const rawTz = Number.parseInt(req.query.tzOffset, 10);
  const tzOffset = Number.isFinite(rawTz) ? rawTz : 0;
  return res.json(getStatsForUser(req.user.id, accessible, tzOffset));
}

function getWebhookTargetUrl() {
  return `${env.backendUrl}/webhook`;
}

export async function getWebhookStatus(req, res) {
  const parsedRepo = parseRepoFullName(`${req.params.owner}/${req.params.repo}`);
  if (!parsedRepo) {
    return res.status(400).json({ error: "Invalid repository owner or name." });
  }
  const url = getWebhookTargetUrl();
  try {
    const status = await getRepoWebhookStatus(req.user.githubToken, parsedRepo.fullName, url);
    return res.json({
      ...status,
      url,
      serverSecretReady: Boolean(env.githubWebhookSecret),
    });
  } catch (err) {
    const httpStatus = err.response?.status;
    if (httpStatus === 403 || httpStatus === 404) {
      return res.status(httpStatus).json({
        error: "Admin access is required on this repository to manage webhooks.",
      });
    }
    return res.status(502).json({ error: "Failed to check webhook status on GitHub." });
  }
}

export async function enableWebhook(req, res) {
  const parsedRepo = parseRepoFullName(`${req.params.owner}/${req.params.repo}`);
  if (!parsedRepo) {
    return res.status(400).json({ error: "Invalid repository owner or name." });
  }
  if (!env.githubWebhookSecret) {
    return res.status(503).json({
      error: "Server is missing GITHUB_WEBHOOK_SECRET. Configure it in Render first.",
    });
  }
  const url = getWebhookTargetUrl();
  try {
    const result = await upsertRepoWebhook(
      req.user.githubToken,
      parsedRepo.fullName,
      url,
      env.githubWebhookSecret
    );
    return res.json({ ...result, active: true, url });
  } catch (err) {
    const httpStatus = err.response?.status;
    if (httpStatus === 403 || httpStatus === 404) {
      return res.status(httpStatus).json({
        error: "Admin access is required on this repository to install a webhook.",
      });
    }
    return res.status(502).json({ error: "Failed to enable auto-review webhook on GitHub." });
  }
}

export async function disableWebhook(req, res) {
  const parsedRepo = parseRepoFullName(`${req.params.owner}/${req.params.repo}`);
  if (!parsedRepo) {
    return res.status(400).json({ error: "Invalid repository owner or name." });
  }
  const url = getWebhookTargetUrl();
  try {
    const result = await removeRepoWebhook(req.user.githubToken, parsedRepo.fullName, url);
    return res.json({ ...result, enabled: false, active: false, url });
  } catch (err) {
    const httpStatus = err.response?.status;
    if (httpStatus === 403 || httpStatus === 404) {
      return res.status(httpStatus).json({
        error: "Admin access is required on this repository to remove a webhook.",
      });
    }
    return res.status(502).json({ error: "Failed to disable webhook on GitHub." });
  }
}
