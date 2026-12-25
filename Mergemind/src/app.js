import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { createLogger } from "./utils/logger.js";
import healthRouter from "./routes/healthRoutes.js";
import authRouter from "./routes/authRoutes.js";
import apiRouter from "./routes/apiRoutes.js";
import webhookRouter from "./routes/webhookRoutes.js";

const log = createLogger("App");
const app = express();

// Trust first reverse proxy (Render / Vercel / Nginx) so req.ip & rate limiting work accurately.
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser callers (GitHub webhooks, curl, health checks) with no Origin header.
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/+$/, "");
      if (env.corsOrigins.includes(clean)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Capture raw body for GitHub HMAC-SHA256 webhook verification with a safe size cap.
app.use(
  express.json({
    limit: "5mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use("/", healthRouter);
app.use("/auth/github", authRouter);
app.use("/api", apiRouter);
app.use("/webhook", webhookRouter);
app.use("/webhooks/github", webhookRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Centralized error handler (never leaks stack traces in production)
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }
  if (err?.message?.startsWith("Origin not allowed by CORS")) {
    return res.status(403).json({ error: "CORS policy violation" });
  }
  log.error("Unhandled Express error", { error: err?.message });
  return res.status(err?.status || 500).json({
    error: env.isProd ? "Internal server error" : err?.message || "Internal server error",
  });
});

export default app;
