import express from "express";
import { env } from "../config/env.js";
import { getEmbeddingInfo } from "../rag/embedder.js";

const router = express.Router();

router.get("/", (_req, res) => {
  res.send("MergeMind AI PR Reviewer Running");
});

router.get("/healthz", (_req, res) => {
  const embed = getEmbeddingInfo();
  res.json({
    status: "ok",
    version: "2.0.0",
    llm: {
      provider: env.llm.provider,
      model: env.llm.model,
      configured: Boolean(env.llm.apiKey),
    },
    rag: {
      configured: Boolean(env.qdrantUrl),
      embeddingProvider: embed.provider,
    },
    webhooksConfigured: Boolean(env.githubWebhookSecret),
    oauthConfigured: Boolean(env.githubClientId && env.githubClientSecret),
  });
});

export default router;
