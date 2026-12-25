import { getQdrantClient } from "./qdrantClient.js";
import { embedText } from "./embedder.js";
import { ensureCollectionExists } from "./indexer.js";
import { createLogger } from "../utils/logger.js";
import { normalizeRepo } from "../utils/validators.js";

const log = createLogger("RagRetriever");

const MIN_SIMILARITY_SCORE = 0.25;

export async function retrieveSimilarChunks({
  repo,
  text,
  topK = 3,
  excludePrNumber = null,
  minScore = MIN_SIMILARITY_SCORE,
}) {
  const client = getQdrantClient();
  if (!client) return [];

  const normalizedRepo = normalizeRepo(repo);
  if (!normalizedRepo) {
    log.warn("Skipped RAG retrieval due to invalid repo name");
    return [];
  }

  try {
    const { ready, collectionName } = await ensureCollectionExists(client, {
      createIfMissing: false,
    });
    if (!ready) return [];

    const vector = await embedText(text);

    // Strictly isolate retrieval to the target repository (no cross-tenant leakage).
    const filter = {
      must: [{ key: "repo", match: { value: normalizedRepo } }],
    };
    if (excludePrNumber !== null && Number.isFinite(Number(excludePrNumber))) {
      filter.must_not = [{ key: "prNumber", match: { value: Number(excludePrNumber) } }];
    }

    const result = await client.search(collectionName, {
      vector,
      limit: Math.min(20, Math.max(1, Number(topK) || 3)),
      filter,
      with_payload: true,
    });

    return (result || [])
      // Defense-in-depth tenant check on returned payload.
      .filter((point) => {
        const pRepo = normalizeRepo(point.payload?.repo || "");
        if (pRepo !== normalizedRepo) return false;
        if (excludePrNumber !== null && Number(point.payload?.prNumber) === Number(excludePrNumber)) {
          return false;
        }
        return (point.score ?? 0) >= minScore;
      })
      .map((point) => ({
        score: point.score,
        repo: point.payload?.repo,
        prNumber: point.payload?.prNumber,
        chunkIndex: point.payload?.chunkIndex,
        filePath: point.payload?.filePath || null,
        findingsSummary: point.payload?.findingsSummary || "",
        text: point.payload?.text || "",
      }));
  } catch (err) {
    log.warn("RAG retrieval failed; continuing without historical context", {
      repo: normalizedRepo,
      error: err.message,
    });
    return [];
  }
}
