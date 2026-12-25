import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { zodSchemaToJsonSchema } from "../../shared/toolSchema.js";
import { retrieveSimilarTool } from "./tools/retrieveSimilar.js";
import { storeChunkTool } from "./tools/storeChunk.js";
import { searchByRepoTool } from "./tools/searchByRepo.js";

process.env.MCP_STDIO = "1";

const server = new Server(
  { name: "qdrant-mcp", version: "2.0.0" },
  { capabilities: { tools: {} } }
);

const tools = [retrieveSimilarTool, storeChunkTool, searchByRepoTool];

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
  console.error("[qdrant-mcp] running on stdio");
}

run().catch((error) => {
  console.error("[qdrant-mcp] fatal:", error.message);
  process.exit(1);
});
