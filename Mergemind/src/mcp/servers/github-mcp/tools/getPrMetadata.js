import { getPRMetadata } from "../../../../services/githubService.js";
import { getPrMetadataSchema } from "../../../shared/toolSchema.js";

export const getPrMetadataTool = {
  name: "getPrMetadata",
  description: "Fetches metadata for a GitHub pull request.",
  schema: getPrMetadataSchema,
  handler: async (args) => {
    try {
      const meta = await getPRMetadata(args.repo, args.prNumber, args.token);
      return { content: [{ type: "text", text: JSON.stringify(meta) }] };
    } catch (error) {
      console.error("[github-mcp] getPrMetadata error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error fetching PR metadata: ${error.message}` }],
      };
    }
  },
};
