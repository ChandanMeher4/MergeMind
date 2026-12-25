import path from "path";
import { fileURLToPath } from "url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { toolServerMap } from "./toolRegistry.js";
import { McpError } from "../shared/mcpError.js";
import { createLogger } from "../../utils/logger.js";

const log = createLogger("McpClient");
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_SCRIPTS = {
  "github-mcp": path.join(__dirname, "../servers/github-mcp/index.js"),
  "qdrant-mcp": path.join(__dirname, "../servers/qdrant-mcp/index.js"),
};

const clients = new Map();
const transports = new Map();
const initPromises = new Map();

async function connectServer(serverName) {
  if (clients.has(serverName)) return clients.get(serverName);
  if (initPromises.has(serverName)) return initPromises.get(serverName);

  const scriptPath = SERVER_SCRIPTS[serverName];
  if (!scriptPath) {
    throw new McpError(`Unknown MCP server: ${serverName}`, "UNKNOWN_SERVER");
  }

  const promise = (async () => {
    log.info(`Starting ${serverName}...`);
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [scriptPath],
      env: {
        ...process.env,
        MCP_STDIO: "1",
      },
    });

    const client = new Client(
      { name: "mergemind-orchestrator", version: "2.0.0" },
      { capabilities: {} }
    );

    client.onclose = () => {
      log.warn(`${serverName} disconnected; will respawn on next tool call`);
      clients.delete(serverName);
      transports.delete(serverName);
    };

    client.onerror = (err) => {
      log.error(`${serverName} transport error`, { error: err?.message || String(err) });
    };

    await client.connect(transport);
    clients.set(serverName, client);
    transports.set(serverName, transport);
    log.info(`Connected to ${serverName}`);
    return client;
  })().finally(() => {
    initPromises.delete(serverName);
  });

  initPromises.set(serverName, promise);
  return promise;
}

export async function initMcpClients() {
  await Promise.all(Object.keys(SERVER_SCRIPTS).map((name) => connectServer(name)));
}

export async function callMcpTool(toolName, args, { timeoutMs = 30_000 } = {}) {
  const serverName = toolServerMap[toolName];
  if (!serverName) {
    throw new McpError(`Unknown tool: ${toolName}`, "UNKNOWN_TOOL");
  }

  const client = await connectServer(serverName);

  try {
    const response = await client.callTool(
      { name: toolName, arguments: args },
      undefined,
      { timeout: timeoutMs }
    );

    if (response.isError) {
      const msg = response.content?.[0]?.text || `Tool ${toolName} failed`;
      throw new McpError(msg, "TOOL_ERROR", response.content);
    }

    return response;
  } catch (error) {
    if (error instanceof McpError) throw error;
    throw new McpError(`Failed to call tool ${toolName}: ${error.message}`, "RPC_ERROR");
  }
}

export async function shutdownMcpClients() {
  const active = Array.from(clients.entries());
  clients.clear();
  transports.clear();
  initPromises.clear();

  await Promise.allSettled(
    active.map(async ([name, client]) => {
      try {
        await client.close();
        log.info(`Closed ${name}`);
      } catch (err) {
        log.warn(`Error closing ${name}`, { error: err.message });
      }
    })
  );
}
