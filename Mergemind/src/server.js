import http from "http";
import { Server } from "socket.io";
import app from "./app.js";
import { env, getStartupWarnings } from "./config/env.js";
import { verifySessionToken } from "./middleware/auth.js";
import { verifyUserRepoAccess } from "./services/githubService.js";
import { shutdownMcpClients } from "./mcp/client/mcpClient.js";
import { parseRepoFullName } from "./utils/validators.js";
import { createLogger } from "./utils/logger.js";

const log = createLogger("Server");

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: env.corsOrigins,
    credentials: true,
    methods: ["GET", "POST"],
  },
  maxHttpBufferSize: 1e6,
});

// Authenticate every WebSocket connection — zero anonymous global broadcasts.
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const session = verifySessionToken(token);
  if (!session) {
    return next(new Error("Unauthorized"));
  }
  socket.data.user = session;
  return next();
});

io.on("connection", (socket) => {
  const user = socket.data.user;
  socket.join(`user:${user.id}`);
  log.debug("Authenticated dashboard connected", { userId: user.id });

  // Allow users to watch webhook reviews only for repos their GitHub token can access.
  socket.on("subscribe-repo", async (repoName) => {
    const parsed = parseRepoFullName(repoName);
    if (!parsed) return;
    try {
      await verifyUserRepoAccess(user.githubToken, parsed.fullName);
      socket.join(`repo:${parsed.normalized}`);
    } catch {
      socket.emit("subscription-error", { repo: repoName, error: "Access denied" });
    }
  });

  socket.on("unsubscribe-repo", (repoName) => {
    const parsed = parseRepoFullName(repoName);
    if (parsed) socket.leave(`repo:${parsed.normalized}`);
  });
});

app.set("io", io);

for (const warning of getStartupWarnings()) {
  log.warn(warning);
}

server.listen(env.port, () => {
  log.info(`MergeMind backend v2.0.0 listening on port ${env.port}`, {
    env: env.nodeEnv,
    llm: `${env.llm.provider}:${env.llm.model}`,
    embeddings: env.embeddings.provider,
    corsOrigins: env.corsOrigins,
  });
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info(`Received ${signal}; shutting down gracefully...`);

  io.close();
  server.close(async () => {
    await shutdownMcpClients();
    process.exit(0);
  });

  // Force exit if cleanup stalls
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
