import { postPRComment } from "../../../../services/githubService.js";
import { postReviewCommentSchema } from "../../../shared/toolSchema.js";

export const postReviewCommentTool = {
  name: "postReviewComment",
  description: "Posts a markdown review summary comment to a GitHub pull request.",
  schema: postReviewCommentSchema,
  handler: async (args) => {
    try {
      const result = await postPRComment(args.repo, args.prNumber, args.body, args.token);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch (error) {
      console.error("[github-mcp] postReviewComment error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error posting comment: ${error.message}` }],
      };
    }
  },
};
