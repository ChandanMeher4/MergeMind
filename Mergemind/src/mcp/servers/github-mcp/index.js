import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { zodSchemaToJsonSchema } from "../../shared/toolSchema.js";
import { getPrDiffTool } from "./tools/getPrDiff.js";
import { getPrMetadataTool } from "./tools/getPrMetadata.js";
import { listChangedFilesTool } from "./tools/listChangedFiles.js";
import { postReviewCommentTool } from "./tools/postReviewComment.js";
import { postInlineReviewTool } from "./tools/postInlineReview.js";

process.env.MCP_STDIO = "1";

const server = new Server(
  { name: "github-mcp", version: "2.0.0" },
  { capabilities: { tools: {} } }
);

const tools = [
  getPrDiffTool,
  getPrMetadataTool,
  listChangedFilesTool,
  postReviewCommentTool,
  postInlineReviewTool,
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: zodSchemaToJsonSchema(t.schema),
  })),
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const tool = tools.find((t) => t.name === request.params.name);
  if (!tool) {
    return {
      isError: true,
      content: [{ type: "text", text: `Tool not found: ${request.params.name}` }],
    };
  }

  const parsed = tool.schema.safeParse(request.params.arguments || {});
  if (!parsed.success) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Invalid arguments for ${tool.name}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        },
      ],
    };
  }

  return tool.handler(parsed.data);
});

async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[github-mcp] running on stdio");
}

run().catch((error) => {
  console.error("[github-mcp] fatal:", error.message);
  process.exit(1);
});
