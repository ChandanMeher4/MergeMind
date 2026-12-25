import { retrieveSimilarChunks } from "../../../../rag/retriever.js";
import { retrieveSimilarSchema } from "../../../shared/toolSchema.js";

export const retrieveSimilarTool = {
  name: "retrieveSimilar",
  description: "Retrieves repo-isolated similar historical PR reviews from Qdrant.",
  schema: retrieveSimilarSchema,
  handler: async (args) => {
    try {
      const similar = await retrieveSimilarChunks({
        repo: args.repo,
        text: args.text,
        topK: args.topK || 3,
        excludePrNumber: args.excludePrNumber ?? null,
      });

      const formatted = similar
        .map(
          (item, idx) =>
            `# Context Match ${idx + 1}\n` +
            `Repo: ${item.repo}\n` +
            `PR: #${item.prNumber ?? "unknown"}, File: ${item.filePath || "unknown"}, Chunk: ${item.chunkIndex ?? "unknown"}\n` +
            `Similarity: ${Number(item.score || 0).toFixed(3)}\n` +
            (item.findingsSummary ? `Past Findings:\n${item.findingsSummary}\n` : "") +
            `Code Excerpt:\n${item.text.slice(0, 1000)}\n`
        )
        .join("\n----------------\n\n");

      return { content: [{ type: "text", text: formatted }] };
    } catch (error) {
      console.error("[qdrant-mcp] retrieveSimilar error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error retrieving similar chunks: ${error.message}` }],
      };
    }
  },
};
