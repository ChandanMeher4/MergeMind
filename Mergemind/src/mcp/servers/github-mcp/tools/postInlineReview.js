import { postInlinePRReview } from "../../../../services/githubService.js";
import { postInlineReviewSchema } from "../../../shared/toolSchema.js";

export const postInlineReviewTool = {
  name: "postInlineReview",
  description: "Posts inline PR review comments with GitHub one-click suggestion blocks.",
  schema: postInlineReviewSchema,
  handler: async (args) => {
    try {
      const result = await postInlinePRReview(
        args.repo,
        args.prNumber,
        {
          commitId: args.commitId,
          body: args.body,
          comments: args.comments,
        },
        args.token
      );
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch (error) {
      console.error("[github-mcp] postInlineReview error:", error.message);
      return {
        isError: true,
        content: [{ type: "text", text: `Error posting inline review: ${error.message}` }],
      };
    }
  },
};
