import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import {
  listRepos,
  listPulls,
  listReviews,
  getReview,
  getStats,
  getWebhookStatus,
  enableWebhook,
  disableWebhook,
} from "../controllers/githubApiController.js";
import { handleManualReviewTrigger } from "../controllers/reviewController.js";

const router = express.Router();

const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 120 });
const triggerLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  message: "Review rate limit reached (max 10 per minute). Please wait a moment.",
});

router.use(requireAuth, apiLimiter);

router.get("/stats", getStats);
router.get("/reviews", listReviews);
router.get("/reviews/:id", getReview);
router.get("/repos", listRepos);
router.get("/repos/:owner/:repo/pulls", listPulls);
router.get("/repos/:owner/:repo/webhook", getWebhookStatus);
router.post("/repos/:owner/:repo/webhook", triggerLimiter, enableWebhook);
router.delete("/repos/:owner/:repo/webhook", triggerLimiter, disableWebhook);
router.post("/trigger-review", triggerLimiter, handleManualReviewTrigger);

export default router;
