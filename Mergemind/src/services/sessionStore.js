import crypto from "crypto";
import fs from "fs";
import path from "path";
import { env } from "../config/env.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("SessionStore");

// Derive an AES-256-GCM key from JWT_SECRET for encrypting GitHub OAuth tokens at rest.
function getEncryptionKey() {
  return crypto.createHash("sha256").update(`mergemind-session-key:${env.jwtSecret}`).digest();
}

function hashSessionId(sid) {
  return crypto.createHash("sha256").update(String(sid)).digest("hex");
}

function encryptToken(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptToken(ciphertext) {
  const parts = String(ciphertext).split(":");
  if (parts.length !== 3) throw new Error("Malformed encrypted token");
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

const sessions = new Map(); // hashedSid -> { userId, username, avatar_url, githubTokenEnc, expiresAt, repoCache }
const oauthStates = new Map(); // state -> { expiresAt }
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
let loaded = false;

function getSessionFilePath() {
  return path.join(env.dataDir, "sessions.json");
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  if (env.isTest) return;
  try {
    const file = getSessionFilePath();
    if (!fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const now = Date.now();
    for (const [k, v] of Object.entries(raw || {})) {
      if (v && v.expiresAt > now) {
        sessions.set(k, { ...v, repoCache: null });
      }
    }
  } catch (err) {
    log.warn("Could not load persisted sessions; starting fresh", { error: err.message });
  }
}

function persistSessions() {
  if (env.isTest) return;
  try {
    fs.mkdirSync(env.dataDir, { recursive: true });
    const file = getSessionFilePath();
    const tmp = `${file}.tmp`;
    const serializable = {};
    const now = Date.now();
    for (const [k, v] of sessions.entries()) {
      if (v.expiresAt > now) {
        const { repoCache: _repoCache, ...rest } = v;
        serializable[k] = rest;
      }
    }
    fs.writeFileSync(tmp, JSON.stringify(serializable), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (err) {
    log.warn("Failed to persist sessions", { error: err.message });
  }
}

function pruneExpired() {
  const now = Date.now();
  let changed = false;
  for (const [k, v] of sessions.entries()) {
    if (v.expiresAt <= now) {
      sessions.delete(k);
      changed = true;
    }
  }
  for (const [state, meta] of oauthStates.entries()) {
    if (meta.expiresAt <= now) oauthStates.delete(state);
  }
  if (changed) persistSessions();
}

export function createOAuthState() {
  pruneExpired();
  const state = crypto.randomBytes(24).toString("base64url");
  oauthStates.set(state, { expiresAt: Date.now() + OAUTH_STATE_TTL_MS });
  return state;
}

export function consumeOAuthState(state) {
  pruneExpired();
  if (typeof state !== "string" || !state) return false;
  const entry = oauthStates.get(state);
  if (!entry) return false;
  oauthStates.delete(state);
  return entry.expiresAt > Date.now();
}

export function createSession({ userId, username, avatar_url, githubToken }) {
  ensureLoaded();
  pruneExpired();
  const sid = crypto.randomBytes(32).toString("base64url");
  const hashed = hashSessionId(sid);
  const expiresAt = Date.now() + env.sessionTtlMs;

  sessions.set(hashed, {
    userId: Number(userId),
    username,
    avatar_url,
    githubTokenEnc: encryptToken(githubToken),
    expiresAt,
    repoCache: null,
  });
  persistSessions();
  return { sid, expiresAt };
}

export function getSession(sid) {
  ensureLoaded();
  if (typeof sid !== "string" || !sid) return null;
  const hashed = hashSessionId(sid);
  const record = sessions.get(hashed);
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(hashed);
    persistSessions();
    return null;
  }

  try {
    const githubToken = decryptToken(record.githubTokenEnc);
    return {
      sid,
      hashedSid: hashed,
      id: record.userId,
      username: record.username,
      avatar_url: record.avatar_url,
      githubToken,
      expiresAt: record.expiresAt,
    };
  } catch (err) {
    // Secret rotated or corrupted entry — revoke safely.
    log.warn("Failed to decrypt session token; revoking session", { error: err.message });
    sessions.delete(hashed);
    persistSessions();
    return null;
  }
}

export function deleteSession(sid) {
  ensureLoaded();
  if (typeof sid !== "string" || !sid) return false;
  const deleted = sessions.delete(hashSessionId(sid));
  if (deleted) persistSessions();
  return deleted;
}

export function setSessionRepoCache(sid, repoNames, ttlMs = 5 * 60 * 1000) {
  ensureLoaded();
  const record = sessions.get(hashSessionId(sid));
  if (!record) return;
  record.repoCache = {
    repos: new Set(repoNames.map((r) => String(r).toLowerCase())),
    expiresAt: Date.now() + ttlMs,
  };
}

export function getSessionRepoCache(sid) {
  ensureLoaded();
  const record = sessions.get(hashSessionId(sid));
  if (!record || !record.repoCache) return null;
  if (record.repoCache.expiresAt <= Date.now()) {
    record.repoCache = null;
    return null;
  }
  return record.repoCache.repos;
}

export function clearAllSessionsForTest() {
  sessions.clear();
  oauthStates.clear();
}
