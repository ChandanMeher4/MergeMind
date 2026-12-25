import { z } from "zod";

const repoSchema = z
  .string()
  .trim()
  .regex(
    /^(?!\.{1,2}\/)(?!.*\/\.\.(?:$|\/))[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?\/[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/,
    "Invalid repository format (expected 'owner/repo')"
  )
  .describe("Full repository name ('owner/repo')");

const prNumberSchema = z
  .number()
  .int()
  .positive()
  .describe("Pull request number");

const optionalTokenSchema = z
  .string()
  .min(1)
  .optional()
  .describe("Optional scoped GitHub token for this request");

// GitHub MCP Tool Schemas
export const getPrDiffSchema = z.object({
  repo: repoSchema,
  prNumber: prNumberSchema,
  token: optionalTokenSchema,
});

export const getPrMetadataSchema = z.object({
  repo: repoSchema,
  prNumber: prNumberSchema,
  token: optionalTokenSchema,
});

export const listChangedFilesSchema = z.object({
  repo: repoSchema,
  prNumber: prNumberSchema,
  token: optionalTokenSchema,
});

export const postReviewCommentSchema = z.object({
  repo: repoSchema,
  prNumber: prNumberSchema,
  body: z.string().min(1).max(65000).describe("Markdown formatted review comment body"),
  token: optionalTokenSchema,
});

export const postInlineReviewSchema = z.object({
  repo: repoSchema,
  prNumber: prNumberSchema,
  commitId: z.string().optional().describe("Head commit SHA for inline review anchoring"),
  body: z.string().max(65000).optional().describe("Top-level review body"),
  comments: z
    .array(
      z.object({
        path: z.string().min(1),
        line: z.number().int().positive(),
        side: z.enum(["LEFT", "RIGHT"]).default("RIGHT"),
        body: z.string().min(1).max(16000),
      })
    )
    .max(25),
  token: optionalTokenSchema,
});

// Qdrant MCP Tool Schemas
export const retrieveSimilarSchema = z.object({
  repo: repoSchema,
  text: z.string().min(1).describe("Diff chunk text to search similar past reviews for"),
  topK: z.number().int().min(1).max(20).optional().describe("Maximum similar matches to return"),
  excludePrNumber: z.number().int().positive().optional().describe("Exclude chunks from this PR number"),
});

export const storeChunkSchema = z.object({
  repo: repoSchema,
  prNumber: prNumberSchema,
  chunkIndex: z.number().int().min(0).describe("Positional chunk index in the PR"),
  filePath: z.string().nullable().optional().describe("Repository-relative file path"),
  findingsSummary: z.string().max(2500).optional().describe("Summary of findings/decisions for this chunk"),
  text: z.string().min(1).describe("Code diff chunk text"),
  kind: z.string().max(40).optional().describe("Record kind (e.g. 'review')"),
});

export const searchByRepoSchema = z.object({
  repo: repoSchema,
  limit: z.number().int().min(1).max(50).optional().describe("Number of results to return"),
});

/**
 * Converts a Zod v4 schema into standard JSON Schema for MCP ListTools.
 */
export function zodSchemaToJsonSchema(zodSchema) {
  if (!zodSchema) return { type: "object", properties: {} };
  if (typeof z.toJSONSchema === "function") {
    const schema = z.toJSONSchema(zodSchema);
    delete schema.$schema;
    return schema;
  }
  return { type: "object", properties: {} };
}
