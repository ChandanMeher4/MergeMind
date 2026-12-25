import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";

// Quiet mode prevents dotenv v17 from writing banner messages to stdout,
// which would corrupt MCP stdio JSON-RPC streams in child processes.
dotenv.config({ quiet: true });

export const MODEL_PRICING = {
  "openai/gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  "openai/gpt-4o": { inputPerMillion: 2.5, outputPerMillion: 10.0 },
  "gpt-4o": { inputPerMillion: 2.5, outputPerMillion: 10.0 },
  "llama-3.3-70b-versatile": { inputPerMillion: 0.59, outputPerMillion: 0.79 },
  "llama-3.1-8b-instant": { inputPerMillion: 0.05, outputPerMillion: 0.08 },
};

const stripTrailingSlash = (url = "") => url.trim().replace(/\/+$/, "");

function resolveLlmConfig() {
  const explicit = (process.env.LLM_PROVIDER || "").trim().toLowerCase();
  const provider =
    explicit ||
    (process.env.OPENROUTER_API_KEY
      ? "openrouter"
      : process.env.OPENAI_API_KEY
        ? "openai"
        : process.env.GROQ_API_KEY
          ? "groq"
          : "openrouter");

  if (provider === "groq") {
    return {
      provider: "groq",
      apiKey: process.env.GROQ_API_KEY || "",
      baseURL: "https://api.groq.com/openai/v1",
      model: process.env.LLM_MODEL || "llama-3.3-70b-versatile",
    };
  }

  if (provider === "openai") {
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY || "",
      baseURL: undefined,
      model: process.env.LLM_MODEL || "gpt-4o-mini",
    };
  }

  return {
    provider: "openrouter",
    apiKey: process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY || "",
    baseURL: "https://openrouter.ai/api/v1",
    model: process.env.LLM_MODEL || "openai/gpt-4o-mini",
  };
}

function resolveEmbeddingConfig() {
  const explicit = (process.env.EMBEDDING_PROVIDER || "").trim().toLowerCase();
  const provider = explicit === "openrouter" || explicit === "openai" ? explicit : "local";

  if (provider === "openrouter") {
    return {
      provider: "openrouter",
      apiKey: process.env.EMBEDDING_API_KEY || process.env.OPENROUTER_API_KEY || "",
      baseURL: "https://openrouter.ai/api/v1",
      model: process.env.EMBEDDING_MODEL || "openai/text-embedding-3-small",
      dimension: Number(process.env.EMBEDDING_DIMENSION) || 1536,
    };
  }

  if (provider === "openai") {
    return {
      provider: "openai",
      apiKey: process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY || "",
      baseURL: undefined,
      model: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
      dimension: Number(process.env.EMBEDDING_DIMENSION) || 1536,
    };
  }

  return {
    provider: "local",
    apiKey: "",
    baseURL: undefined,
    model: "signed-feature-hash-v2",
    dimension: 384,
  };
}

const nodeEnv = process.env.NODE_ENV || "development";
const isProd = nodeEnv === "production";
const isTest = nodeEnv === "test";

let jwtSecret = process.env.JWT_SECRET || "";
let usingEphemeralJwtSecret = false;

if (!jwtSecret) {
  if (isProd) {
    throw new Error(
      "FATAL: JWT_SECRET environment variable must be set in production (>= 32 characters)."
    );
  }
  jwtSecret = crypto.randomBytes(32).toString("hex");
  usingEphemeralJwtSecret = true;
} else if (isProd && jwtSecret.length < 32) {
  throw new Error(
    "FATAL: JWT_SECRET must be at least 32 characters long in production."
  );
}

const frontendUrl = stripTrailingSlash(process.env.FRONTEND_URL || "http://localhost:5173");
const backendUrl = stripTrailingSlash(process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 3000}`);

const extraOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map(stripTrailingSlash)
  .filter(Boolean);

const corsOrigins = Array.from(
  new Set([
    frontendUrl,
    ...extraOrigins,
    ...(!isProd ? ["http://localhost:5173", "http://127.0.0.1:5173"] : []),
  ])
);

const clampInt = (val, fallback, min, max) => {
  const num = Number.parseInt(val, 10);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
};

export const env = {
  nodeEnv,
  isProd,
  isTest,
  port: clampInt(process.env.PORT, 3000, 1, 65535),
  frontendUrl,
  backendUrl,
  corsOrigins,
  jwtSecret,
  usingEphemeralJwtSecret,
  sessionTtlMs: clampInt(process.env.SESSION_TTL_HOURS, 24, 1, 168) * 60 * 60 * 1000,
  githubClientId: process.env.GITHUB_CLIENT_ID || "",
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || "",
  githubToken: process.env.GITHUB_TOKEN || "",
  githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET || "",
  llm: resolveLlmConfig(),
  embeddings: resolveEmbeddingConfig(),
  qdrantUrl: stripTrailingSlash(process.env.QDRANT_URL || ""),
  qdrantApiKey: process.env.QDRANT_API_KEY || "",
  maxDiffChunks: clampInt(process.env.MAX_DIFF_CHUNKS, 20, 1, 100),
  chunkMaxChars: clampInt(process.env.CHUNK_MAX_CHARS, 3500, 500, 12000),
  llmTimeoutMs: clampInt(process.env.LLM_TIMEOUT_MS, 45000, 5000, 120000),
  llmMaxRetries: clampInt(process.env.LLM_MAX_RETRIES, 2, 0, 5),
  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(process.cwd(), "data"),
  maxStoredReviews: clampInt(process.env.MAX_STORED_REVIEWS, 250, 20, 5000),
  maxDiffStoredChars: clampInt(process.env.MAX_DIFF_STORED_CHARS, 50000, 2000, 200000),
};

export function getModelPricing(modelName = env.llm.model) {
  return MODEL_PRICING[modelName] || MODEL_PRICING["openai/gpt-4o-mini"];
}

export function getStartupWarnings() {
  const warnings = [];
  if (env.usingEphemeralJwtSecret) {
    warnings.push("JWT_SECRET is unset; using an ephemeral dev secret (sessions reset on restart).");
  }
  if (!env.githubWebhookSecret) {
    warnings.push("GITHUB_WEBHOOK_SECRET is unset; incoming webhooks will be rejected with 503.");
  }
  if (!env.githubClientId || !env.githubClientSecret) {
    warnings.push("GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are missing; OAuth login will be unavailable.");
  }
  if (!env.llm.apiKey) {
    warnings.push(`API key for LLM provider '${env.llm.provider}' is missing; reviews will fail.`);
  }
  if (!env.qdrantUrl) {
    warnings.push("QDRANT_URL is unset; RAG vector memory is disabled.");
  }
  return warnings;
}
