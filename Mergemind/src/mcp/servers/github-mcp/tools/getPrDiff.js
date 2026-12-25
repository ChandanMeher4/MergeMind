import { getPRDiff } from "../../../../services/githubService.js";
import { getPrDiffSchema } from "../../../shared/toolSchema.js";

export const getPrDiffTool = {
  name: "getPrDiff",
  description: "Fetches the unified diff of a GitHub pull request.",
  schema: getPrDiffSchema,
  handler: async (args) => {
    try {
      const diff = await getPRDiff(args.repo, args.prNumber, args.token);
      return { content: [{ type: "text", text: diff }] };
    } catch (error) {
      console.error("[github-mcp] getPrDiff error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error fetching PR diff: ${error.message}` }],
      };
    }
  },
};
