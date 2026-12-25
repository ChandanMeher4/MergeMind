import OpenAI from "openai";
import { env } from "../config/env.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("Embedder");

const LOCAL_DIMENSION = 384;

export function getEmbeddingInfo() {
  if (env.embeddings.provider !== "local" && env.embeddings.apiKey) {
    return {
      provider: env.embeddings.provider,
      model: env.embeddings.model,
      dimension: env.embeddings.dimension,
      collectionName: `pr-history-${env.embeddings.provider}-${env.embeddings.dimension}`,
    };
  }
  return {
    provider: "local",
    model: "signed-feature-hash-v2",
    dimension: LOCAL_DIMENSION,
    collectionName: `pr-history-local-${LOCAL_DIMENSION}`,
  };
}

// Fast, deterministic 32-bit FNV-1a hash
function fnv1a(str, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const STOP_WORDS = new Set([
  "const", "let", "var", "function", "return", "true", "false", "null", "undefined",
  "the", "and", "for", "with", "this", "that", "from", "import", "export", "default",
  "async", "await", "new", "try", "catch", "else", "if",
]);

function splitIdentifier(token) {
  return token
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_./:-]+/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function extractFeatures(text) {
  const counts = new Map();
  const add = (feature, weight = 1) => {
    counts.set(feature, (counts.get(feature) || 0) + weight);
  };

  // Strip diff prefix markers (+ / -) so identical code matches whether added/context/removed.
  const cleaned = String(text || "")
    .replace(/^[+-](?![+-])/gm, " ")
    .replace(/^@@.*@@/gm, " ")
    .slice(0, 12000);

  const rawTokens = cleaned.match(/[A-Za-z_][A-Za-z0-9_]{1,40}|[=!<>]{2,3}/g) || [];
  const subwords = [];

  for (const tok of rawTokens) {
    const lower = tok.toLowerCase();
    if (!STOP_WORDS.has(lower) && lower.length >= 2) {
      add(`tok:${lower}`, 2.0);
    }
    const parts = splitIdentifier(tok);
    for (const part of parts) {
      subwords.push(part);
      add(`sub:${part}`, 1.2);
    }
  }

  // Token bigrams capture API idioms (e.g. "create hash::md5", "db::execute", "select::from")
  for (let i = 0; i < Math.min(subwords.length - 1, 600); i++) {
    add(`bi:${subwords[i]}::${subwords[i + 1]}`, 1.4);
  }

  // Character 4-grams help partial matches across typos / variations / SQL / secrets
  const compact = cleaned.toLowerCase().replace(/\s+/g, " ").slice(0, 2000);
  for (let i = 0; i <= compact.length - 4; i++) {
    const gram = compact.slice(i, i + 4);
    if (gram.trim().length < 3) continue;
    add(`c4:${gram}`, 0.35);
  }

  return counts;
}

/**
 * Deterministic, shift-invariant, zero-centered signed feature-hashing embedder
 * (Weinberger et al.). Unlike positional char-code summation, vectors span [-1, 1]^384,
 * survive leading whitespace/line shifts, and distinguish code tokens & security idioms.
 */
export function embedTextLocal(text, dimension = LOCAL_DIMENSION) {
  const vector = new Float64Array(dimension);
  if (!text || !String(text).trim()) return Array.from(vector);

  const features = extractFeatures(text);
  for (const [feature, count] of features.entries()) {
    const bucket = fnv1a(feature, 0x811c9dc5) % dimension;
    const sign = (fnv1a(feature, 0x9e3779b9) & 1) === 0 ? 1 : -1;
    const tf = 1 + Math.log(1 + count);
    vector[bucket] += sign * tf;
  }

  let normSq = 0;
  for (let i = 0; i < dimension; i++) normSq += vector[i] * vector[i];
  const norm = Math.sqrt(normSq);
  if (norm === 0) return Array.from(vector);

  const out = new Array(dimension);
  for (let i = 0; i < dimension; i++) {
    out[i] = Number((vector[i] / norm).toFixed(6));
  }
  return out;
}

let apiClient = null;
function getEmbeddingClient() {
  if (apiClient) return apiClient;
  apiClient = new OpenAI({
    apiKey: env.embeddings.apiKey,
    ...(env.embeddings.baseURL ? { baseURL: env.embeddings.baseURL } : {}),
    timeout: 20_000,
    maxRetries: 1,
  });
  return apiClient;
}

export async function embedText(text) {
  const info = getEmbeddingInfo();
  if (info.provider === "local") {
    return embedTextLocal(text, info.dimension);
  }

  try {
    const input = String(text || "").slice(0, 8000);
    const res = await getEmbeddingClient().embeddings.create({
      model: info.model,
      input,
    });
    const vec = res?.data?.[0]?.embedding;
    if (!Array.isArray(vec) || vec.length !== info.dimension) {
      throw new Error(`Unexpected embedding dimension: got ${vec?.length}, expected ${info.dimension}`);
    }
    return vec;
  } catch (err) {
    log.warn("API embedding failed; falling back to local vector skipped to preserve collection integrity", {
      error: err.message,
      provider: info.provider,
    });
    throw err;
  }
}
