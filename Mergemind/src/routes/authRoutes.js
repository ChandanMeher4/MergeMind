import express from "express";
import axios from "axios";
import { env } from "../config/env.js";
import { requireAuth, signSessionJwt } from "../middleware/auth.js";
import {
  createOAuthState,
  consumeOAuthState,
  createSession,
  deleteSession,
} from "../services/sessionStore.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("AuthRoutes");
const router = express.Router();

router.get("/login", (_req, res) => {
  if (!env.githubClientId || !env.githubClientSecret) {
    return res.status(503).send("GitHub OAuth is not configured on the server.");
  }

  const state = createOAuthState();
  const redirectUri = `${env.backendUrl}/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: env.githubClientId,
    redirect_uri: redirectUri,
    scope: "repo",
    state,
  });

  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

router.get("/callback", async (req, res) => {
  const { code, state, error: oauthError } = req.query;

  if (oauthError) {
    return res.redirect(`${env.frontendUrl}/dashboard?authError=${encodeURIComponent(String(oauthError))}`);
  }

  if (!code || typeof code !== "string") {
    return res.status(400).send("Missing OAuth authorization code.");
  }

  if (!consumeOAuthState(typeof state === "string" ? state : "")) {
    log.warn("Rejected OAuth callback with invalid or expired state parameter");
    return res.status(403).send("Invalid or expired OAuth state. Please try signing in again.");
  }

  try {
    const tokenRes = await axios.post(
      "https://github.com/login/oauth/access_token",
      {
        client_id: env.githubClientId,
        client_secret: env.githubClientSecret,
        code,
        redirect_uri: `${env.backendUrl}/auth/github/callback`,
      },
      {
        headers: { Accept: "application/json" },
        timeout: 15_000,
      }
    );

    const accessToken = tokenRes.data?.access_token;
    if (!accessToken) {
      return res.status(400).send("Failed to obtain GitHub access token.");
    }

    const userRes = await axios.get("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "MergeMind-Reviewer/2.0",
      },
      timeout: 15_000,
    });

    const user = userRes.data;
    const { sid } = createSession({
      userId: user.id,
      username: user.login,
      avatar_url: user.avatar_url,
      githubToken: accessToken,
    });

    const jwtToken = signSessionJwt({
      userId: user.id,
      username: user.login,
      avatar_url: user.avatar_url,
      sid,
    });

    return res.redirect(`${env.frontendUrl}/dashboard#token=${encodeURIComponent(jwtToken)}`);
  } catch (err) {
    log.error("GitHub OAuth callback error", { error: err.message });
    return res.status(500).send("Authentication failed. Please try again.");
  }
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({
    id: req.user.id,
    username: req.user.username,
    avatar_url: req.user.avatar_url,
  });
});

router.post("/logout", requireAuth, (req, res) => {
  deleteSession(req.user.sid);
  return res.json({ ok: true });
});

export default router;
