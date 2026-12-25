import crypto from "crypto";
import { getQdrantClient } from "./qdrantClient.js";
import { embedText, getEmbeddingInfo } from "./embedder.js";
import { createLogger } from "../utils/logger.js";
import { normalizeRepo } from "../utils/validators.js";

const log = createLogger("RagIndexer");
const readyCollections = new Set();

/**
 * Generates a deterministic UUIDv5-style string from SHA-256 so repeated upserts
 * for the same repo/PR/chunk are idempotent and concurrent chunks never collide.
 */
export function buildDeterministicPointId(repo, prNumber, chunkIndex, kind = "review") {
  const key = `${normalizeRepo(repo) || repo}::${prNumber}::${chunkIndex}::${kind}`;
  const hex = crypto.createHash("sha256").update(key).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

export async function ensureCollectionExists(client, { createIfMissing = true } = {}) {
  const { collectionName, dimension } = getEmbeddingInfo();
  if (!client) return { ready: false, collectionName };
  if (readyCollections.has(collectionName)) return { ready: true, collectionName };

  try {
    await client.getCollection(collectionName);
    readyCollections.add(collectionName);
  } catch (err) {
    const status = err?.status || err?.response?.status;
    if (!createIfMissing) {
      if (status === 404 || /not found|doesn't exist/i.test(err.message || "")) {
        return { ready: false, collectionName };
      }
      throw err;
    }

    await client.createCollection(collectionName, {
      vectors: {
        size: dimension,
        distance: "Cosine",
      },
    });
    readyCollections.add(collectionName);
    log.info("Created Qdrant collection", { collectionName, dimension });
  }

  // Qdrant Cloud requires payload indexes for filtered searches on keyword/integer fields.
  for (const field of [
    { field_name: "repo", field_schema: "keyword" },
    { field_name: "prNumber", field_schema: "integer" },
  ]) {
    try {
      await client.createPayloadIndex(collectionName, field);
    } catch {
      // Index may already exist or be unsupported on older local builds.
    }
  }

  return { ready: true, collectionName };
}

export async function indexPrChunk({
  repo,
  prNumber,
  chunkIndex,
  text,
  filePath = null,
  findingsSummary = "",
  kind = "review",
}) {
  const client = getQdrantClient();
  if (!client) return { indexed: false, reason: "qdrant-disabled" };

  const normalizedRepo = normalizeRepo(repo);
  if (!normalizedRepo) {
    throw new Error(`Invalid repository name for RAG indexing: ${String(repo)}`);
  }

  const { collectionName } = await ensureCollectionExists(client, { createIfMissing: true });
  const embeddingSource = findingsSummary ? `${findingsSummary}\n${text}` : text;
  const vector = await embedText(embeddingSource);
  const id = buildDeterministicPointId(normalizedRepo, prNumber, chunkIndex, kind);

  await client.upsert(collectionName, {
    wait: false,
    points: [
      {
        id,
        vector,
        payload: {
          repo: normalizedRepo,
          prNumber: Number(prNumber),
          chunkIndex: Number(chunkIndex),
          filePath: filePath || null,
          kind,
          findingsSummary: String(findingsSummary || "").slice(0, 2000),
          text: String(text || "").slice(0, 3000),
          createdAt: new Date().toISOString(),
        },
      },
    ],
  });

  return { indexed: true, id, collectionName };
}
