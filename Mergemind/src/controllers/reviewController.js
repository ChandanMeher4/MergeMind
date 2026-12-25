import { runReviewPipeline } from "../services/reviewPipeline.js";
import { verifyUserRepoAccess } from "../services/githubService.js";
import { saveReview } from "../services/persistenceStore.js";
import { createLogger } from "../utils/logger.js";
import { parseRepoFullName, parsePositiveInt } from "../utils/validators.js";

const log = createLogger("ReviewController");

// Prevents duplicate concurrent reviews for the same repository PR.
const activeReviews = new Set();

function emitReviewEvent(io, { userId, normalizedRepo, payload }) {
  if (!io) return;
  if (userId !== null && userId !== undefined) {
    io.to(`user:${userId}`).emit("review-update", payload);
  }
  if (normalizedRepo) {
    io.to(`repo:${normalizedRepo}`).emit("review-update", payload);
  }
}

export function startBackgroundReview({
  io,
  repo,
  normalizedRepo,
  prNumber,
  userId = null,
  githubToken = undefined,
  source = "webhook",
}) {
  const lockKey = `${normalizedRepo}#${prNumber}`;
  if (activeReviews.has(lockKey)) {
    return { started: false, reason: "already-running", lockKey };
  }

  activeReviews.add(lockKey);

  // Execute asynchronously so webhook/trigger endpoints respond immediately.
  (async () => {
    try {
      log.info("Starting PR review", { repo, prNumber, source, userId });

      const result = await runReviewPipeline({
        repo,
        prNumber,
        githubToken,
        onProgress: (update) => {
          emitReviewEvent(io, {
            userId,
            normalizedRepo,
            payload: { repo, prNumber, ...update },
          });
        },
      });

      const saved = saveReview({
        repo,
        prNumber,
        diffText: result.diffText,
        issues: result.issues,
        prSummary: result.prSummary,
        tokenReport: result.tokenReport,
        healthScore: result.healthScore,
        source,
        parseWarnings: result.parseWarnings,
        truncated: result.truncated,
        skippedFiles: result.skippedFiles,
        commentUrl: result.commentUrl || null,
        userId,
      });

      emitReviewEvent(io, {
        userId,
        normalizedRepo,
        payload: {
          repo,
          prNumber,
          reviewId: saved.id,
          healthScore: result.healthScore,
          commentUrl: result.commentUrl || null,
          status: "Review complete & posted to GitHub",
          progress: 100,
          log: `Finished! Health score: ${result.healthScore}/100 (${result.issues.length} issue(s)).`,
        },
      });

      log.info("PR review complete", {
        repo,
        prNumber,
        issues: result.issues.length,
        healthScore: result.healthScore,
      });
    } catch (error) {
      log.error("PR review failed", { repo, prNumber, error: error.message });
      emitReviewEvent(io, {
        userId,
        normalizedRepo,
        payload: {
          repo,
          prNumber,
          status: `Error: ${error.message}`,
          isError: true,
          progress: 0,
          log: `❌ Review failed: ${error.message}`,
        },
      });
    } finally {
      activeReviews.delete(lockKey);
    }
  })();

  return { started: true, lockKey };
}

const ALLOWED_PR_ACTIONS = new Set(["opened", "synchronize", "reopened", "ready_for_review"]);
const ALLOWED_COMMAND_ROLES = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
const COMMAND_REGEX = /^\s*@mergemind\s+review\b/i;

export function classifyWebhookEvent(headers = {}, body = {}) {
  const event = headers["x-github-event"];

  if (event === "pull_request") {
    const action = body?.action;
    if (!ALLOWED_PR_ACTIONS.has(action)) {
      return { shouldReview: false, status: 200, reason: `action:${action || "none"}` };
    }
    // Skip draft PRs (just like CodeRabbit) until marked ready_for_review.
    if (body?.pull_request?.draft === true && action !== "ready_for_review") {
      return { shouldReview: false, status: 200, reason: "draft" };
    }
    const parsedRepo = parseRepoFullName(body?.repository?.full_name);
    const prNumber = parsePositiveInt(body?.pull_request?.number);
    if (!parsedRepo || !prNumber) {
      return { shouldReview: false, status: 400, error: "Malformed pull_request webhook payload" };
    }
    return { shouldReview: true, parsedRepo, prNumber, trigger: `pr:${action}` };
  }

  if (event === "issue_comment") {
    if (body?.action !== "created") {
      return { shouldReview: false, status: 200, reason: `comment-action:${body?.action || "none"}` };
    }
    // Ignore non-PR issue comments and bot comments (prevents self-trigger loops).
    if (!body?.issue?.pull_request) {
      return { shouldReview: false, status: 200, reason: "not-a-pr" };
    }
    if (body?.sender?.type === "Bot") {
      return { shouldReview: false, status: 200, reason: "bot-sender" };
    }
    const commentText = typeof body?.comment?.body === "string" ? body.comment.body : "";
    if (!COMMAND_REGEX.test(commentText)) {
      return { shouldReview: false, status: 200, reason: "no-command" };
    }
    const role = String(body?.comment?.author_association || "").toUpperCase();
    if (!ALLOWED_COMMAND_ROLES.has(role)) {
      return { shouldReview: false, status: 200, reason: `unauthorized-role:${role || "NONE"}` };
    }
    const parsedRepo = parseRepoFullName(body?.repository?.full_name);
    const prNumber = parsePositiveInt(body?.issue?.number);
    if (!parsedRepo || !prNumber) {
      return { shouldReview: false, status: 400, error: "Malformed issue_comment webhook payload" };
    }
    return { shouldReview: true, parsedRepo, prNumber, trigger: "comment:@mergemind" };
  }

  return { shouldReview: false, status: 200, reason: `event:${event || "none"}` };
}

// Express handler for verified GitHub webhook events (never accepts userId from `next`!).
export function handleWebhookEvent(req, res) {
  const decision = classifyWebhookEvent(req.headers, req.body);
  if (!decision.shouldReview) {
    if (decision.error) {
      return res.status(decision.status).json({ error: decision.error });
    }
    return res.status(decision.status).json({ ignored: true, reason: decision.reason });
  }

  const { parsedRepo, prNumber, trigger } = decision;
  const io = req.app.get("io");
  const outcome = startBackgroundReview({
    io,
    repo: parsedRepo.fullName,
    normalizedRepo: parsedRepo.normalized,
    prNumber,
    userId: null,
    githubToken: undefined,
    source: "webhook",
  });

  if (!outcome.started) {
    return res.status(200).json({
      message: "Review already in progress",
      repo: parsedRepo.fullName,
      prNumber,
      trigger,
    });
  }

  return res.status(202).json({
    message: "Review started",
    repo: parsedRepo.fullName,
    prNumber,
    trigger,
  });
}

// Express handler for authenticated manual triggers from the dashboard.
export async function handleManualReviewTrigger(req, res) {
  const parsedRepo = parseRepoFullName(req.body?.repository?.full_name);
  const prNumber = parsePositiveInt(req.body?.pull_request?.number);

  if (!parsedRepo || !prNumber) {
    return res.status(400).json({
      error: "Please provide a valid repository ('owner/repo') and positive pull_request number.",
    });
  }

  // Authorize using the caller's own GitHub token — never act as a confused deputy!
  try {
    await verifyUserRepoAccess(req.user.githubToken, parsedRepo.fullName);
  } catch (err) {
    const status = err.response?.status;
    if (status === 404 || status === 403 || status === 401) {
      return res.status(403).json({
        error: `You do not have access to ${parsedRepo.fullName} with this GitHub account.`,
      });
    }
    return res.status(502).json({ error: "Failed to verify repository access with GitHub." });
  }

  const io = req.app.get("io");
  const outcome = startBackgroundReview({
    io,
    repo: parsedRepo.fullName,
    normalizedRepo: parsedRepo.normalized,
    prNumber,
    userId: req.user.id,
    githubToken: req.user.githubToken,
    source: "manual",
  });

  if (!outcome.started) {
    return res.status(409).json({
      error: `A review for ${parsedRepo.fullName}#${prNumber} is already running.`,
    });
  }

  return res.status(202).json({
    message: "Review started",
    repo: parsedRepo.fullName,
    prNumber,
  });
}
