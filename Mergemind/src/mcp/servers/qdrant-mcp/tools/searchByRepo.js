import { getQdrantClient } from "../../../../rag/qdrantClient.js";
import { ensureCollectionExists } from "../../../../rag/indexer.js";
import { normalizeRepo } from "../../../../utils/validators.js";
import { searchByRepoSchema } from "../../../shared/toolSchema.js";

export const searchByRepoTool = {
  name: "searchByRepo",
  description: "Lists indexed review records scoped to a repository.",
  schema: searchByRepoSchema,
  handler: async (args) => {
    try {
      const client = getQdrantClient();
      if (!client) {
        return { content: [{ type: "text", text: "[]" }] };
      }

      const normalizedRepo = normalizeRepo(args.repo);
      const { ready, collectionName } = await ensureCollectionExists(client, {
        createIfMissing: false,
      });
      if (!ready) return { content: [{ type: "text", text: "[]" }] };

      const result = await client.scroll(collectionName, {
        filter: {
          must: [{ key: "repo", match: { value: normalizedRepo } }],
        },
        limit: args.limit || 10,
        with_payload: true,
      });

      const payloads = (result.points || [])
        .map((p) => p.payload)
        .filter((p) => normalizeRepo(p?.repo || "") === normalizedRepo);

      return { content: [{ type: "text", text: JSON.stringify(payloads) }] };
    } catch (error) {
      console.error("[qdrant-mcp] searchByRepo error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error searching by repo: ${error.message}` }],
      };
    }
  },
};
