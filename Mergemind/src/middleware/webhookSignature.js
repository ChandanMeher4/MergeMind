import crypto from "crypto";
import { env } from "../config/env.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("WebhookSignature");

export function computeGitHubSignature(rawBodyBuffer, secret) {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(rawBodyBuffer);
  return `sha256=${hmac.digest("hex")}`;
}

export function isValidGitHubSignature(rawBodyBuffer, signatureHeader, secret) {
  if (!secret || !Buffer.isBuffer(rawBodyBuffer)) return false;
  if (typeof signatureHeader !== "string" || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const expected = Buffer.from(computeGitHubSignature(rawBodyBuffer, secret), "utf8");
  const received = Buffer.from(signatureHeader.trim(), "utf8");
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

export function verifyGitHubWebhook(req, res, next) {
  if (!env.githubWebhookSecret) {
    log.error("Rejected webhook because GITHUB_WEBHOOK_SECRET is not configured");
    return res.status(503).json({
      error: "Webhook endpoint is not configured: missing GITHUB_WEBHOOK_SECRET",
    });
  }

  const sig = req.headers["x-hub-signature-256"];
  if (!isValidGitHubSignature(req.rawBody, sig, env.githubWebhookSecret)) {
    log.warn("Rejected webhook with invalid or missing x-hub-signature-256", {
      ip: req.ip,
      event: req.headers["x-github-event"] || "unknown",
    });
    return res.status(401).json({ error: "Invalid webhook signature" });
  }

  return next();
}
