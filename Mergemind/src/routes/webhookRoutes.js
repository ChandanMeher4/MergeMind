import express from "express";
import { verifyGitHubWebhook } from "../middleware/webhookSignature.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { handleWebhookEvent } from "../controllers/reviewController.js";

const router = express.Router();
const webhookLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });

router.get("/", (_req, res) => {
  res.send("Webhook endpoint is active. Use POST with X-Hub-Signature-256 to trigger reviews.");
});

router.post("/", webhookLimiter, verifyGitHubWebhook, handleWebhookEvent);

export default router;
