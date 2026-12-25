import { listPRChangedFiles } from "../../../../services/githubService.js";
import { listChangedFilesSchema } from "../../../shared/toolSchema.js";

export const listChangedFilesTool = {
  name: "listChangedFiles",
  description: "Lists files changed in a GitHub pull request.",
  schema: listChangedFilesSchema,
  handler: async (args) => {
    try {
      const files = await listPRChangedFiles(args.repo, args.prNumber, args.token);
      return { content: [{ type: "text", text: JSON.stringify(files) }] };
    } catch (error) {
      console.error("[github-mcp] listChangedFiles error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error listing changed files: ${error.message}` }],
      };
    }
  },
};
