const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel = LEVELS[(process.env.LOG_LEVEL || "info").toLowerCase()] ?? LEVELS.info;

function write(level, scope, message, meta) {
  if ((LEVELS[level] ?? 20) < minLevel) return;
  const ts = new Date().toISOString();
  const suffix = meta !== undefined ? ` ${safeSerialize(meta)}` : "";
  const line = `[${ts}] [${level.toUpperCase()}] [${scope}] ${message}${suffix}`;

  // Always write to stderr inside MCP stdio child processes so stdout stays strictly JSON-RPC.
  if (process.env.MCP_STDIO === "1" || level === "error" || level === "warn") {
    console.error(line);
  } else {
    console.log(line);
  }
}

function safeSerialize(meta) {
  if (meta instanceof Error) {
    return JSON.stringify({ error: meta.message, code: meta.code });
  }
  try {
    return JSON.stringify(meta);
  } catch {
    return String(meta);
  }
}

export function createLogger(scope) {
  return {
    debug: (msg, meta) => write("debug", scope, msg, meta),
    info: (msg, meta) => write("info", scope, msg, meta),
    warn: (msg, meta) => write("warn", scope, msg, meta),
    error: (msg, meta) => write("error", scope, msg, meta),
  };
}
