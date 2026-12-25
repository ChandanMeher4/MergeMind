import { QdrantClient } from "@qdrant/js-client-rest";
import { env } from "../config/env.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("QdrantClient");

let client = null;
let warnedDisabled = false;

export function getQdrantClient() {
  if (client) return client;

  if (!env.qdrantUrl) {
    if (!warnedDisabled) {
      warnedDisabled = true;
      log.warn("QDRANT_URL is not set; RAG vector memory is disabled.");
    }
    return null;
  }

  client = new QdrantClient({
    url: env.qdrantUrl,
    ...(env.qdrantApiKey ? { apiKey: env.qdrantApiKey } : {}),
  });

  return client;
}
