import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { getSession } from "../services/sessionStore.js";

export function signSessionJwt({ userId, username, avatar_url, sid }) {
  // Never embed the raw GitHub OAuth token inside the client-side JWT.
  return jwt.sign(
    {
      sub: Number(userId),
      username,
      avatar_url,
      sid,
    },
    env.jwtSecret,
    { expiresIn: Math.floor(env.sessionTtlMs / 1000) }
  );
}

export function verifySessionToken(token) {
  if (typeof token !== "string" || !token) return null;
  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    if (!decoded || typeof decoded !== "object" || !decoded.sid) return null;
    const session = getSession(decoded.sid);
    if (!session) return null;
    if (Number(session.id) !== Number(decoded.sub)) return null;
    return session;
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized: Missing bearer token" });
  }

  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ error: "Unauthorized: Session expired or invalid" });
  }

  req.user = session;
  return next();
}
