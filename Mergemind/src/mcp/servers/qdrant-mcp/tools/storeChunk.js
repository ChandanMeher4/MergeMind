import { indexPrChunk } from "../../../../rag/indexer.js";
import { storeChunkSchema } from "../../../shared/toolSchema.js";

export const storeChunkTool = {
  name: "storeChunk",
  description: "Indexes a reviewed PR chunk and its findings summary into Qdrant.",
  schema: storeChunkSchema,
  handler: async (args) => {
    try {
      const result = await indexPrChunk(args);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch (error) {
      console.error("[qdrant-mcp] storeChunk error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error indexing chunk: ${error.message}` }],
      };
    }
  },
};
