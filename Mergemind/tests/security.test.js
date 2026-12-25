import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long!";

const { computeGitHubSignature, isValidGitHubSignature } = await import("../src/middleware/webhookSignature.js");
const { parseRepoFullName, encodeRepoPath, parsePositiveInt } = await import("../src/utils/validators.js");
const {
  createSession,
  getSession,
  deleteSession,
  createOAuthState,
  consumeOAuthState,
  clearAllSessionsForTest,
} = await import("../src/services/sessionStore.js");
const { signSessionJwt, verifySessionToken } = await import("../src/middleware/auth.js");
const { zodSchemaToJsonSchema, retrieveSimilarSchema, getPrDiffSchema } = await import("../src/mcp/shared/toolSchema.js");

test("GitHub HMAC webhook signature verifies valid payloads and rejects tampered ones", () => {
  const secret = "super-webhook-secret";
  const body = Buffer.from(JSON.stringify({ action: "opened", pull_request: { number: 1 } }));
  const validSig = computeGitHubSignature(body, secret);

  assert.equal(isValidGitHubSignature(body, validSig, secret), true);
  assert.equal(isValidGitHubSignature(body, validSig, "wrong-secret"), false);
  assert.equal(isValidGitHubSignature(Buffer.from("{}"), validSig, secret), false);
  assert.equal(isValidGitHubSignature(body, "", secret), false);
});

test("repo and PR validators block traversal and malformed paths", () => {
  assert.equal(parseRepoFullName("ChandanMeher4/MergeMind")?.normalized, "chandanmeher4/mergemind");
  assert.equal(encodeRepoPath("ChandanMeher4/MergeMind"), "ChandanMeher4/MergeMind");
  assert.equal(parseRepoFullName("../../user"), null);
  assert.equal(parseRepoFullName("owner/repo/extra"), null);
  assert.equal(parseRepoFullName("../repo"), null);
  assert.equal(parsePositiveInt(42), 42);
  assert.equal(parsePositiveInt("0"), null);
  assert.equal(parsePositiveInt("-5"), null);
  assert.equal(parsePositiveInt("12/../../user"), null);
});

test("session JWT never contains githubToken and logout immediately revokes access", () => {
  clearAllSessionsForTest();
  const { sid } = createSession({
    userId: 12345,
    username: "octocat",
    avatar_url: "https://avatars.githubusercontent.com/u/1",
    githubToken: "gho_secret_token_never_expose",
  });

  const jwt = signSessionJwt({
    userId: 12345,
    username: "octocat",
    avatar_url: "https://avatars.githubusercontent.com/u/1",
    sid,
  });

  // Decode payload without verification to prove secret token isn't embedded
  const payloadJson = Buffer.from(jwt.split(".")[1], "base64url").toString("utf8");
  assert.ok(!payloadJson.includes("gho_secret_token_never_expose"));
  assert.ok(!payloadJson.includes("githubToken"));

  const verified = verifySessionToken(jwt);
  assert.equal(verified?.id, 12345);
  assert.equal(verified?.githubToken, "gho_secret_token_never_expose");

  deleteSession(sid);
  assert.equal(getSession(sid), null);
  assert.equal(verifySessionToken(jwt), null);
});

test("OAuth state nonces are single-use CSRF tokens", () => {
  const state = createOAuthState();
  assert.equal(consumeOAuthState(state), true);
  assert.equal(consumeOAuthState(state), false);
  assert.equal(consumeOAuthState("forged"), false);
});

test("Zod v4 MCP schemas emit accurate JSON Schema numeric types", () => {
  const diffJson = zodSchemaToJsonSchema(getPrDiffSchema);
  assert.equal(diffJson.properties.prNumber.type, "integer");
  assert.ok(diffJson.required.includes("repo"));
  assert.ok(diffJson.required.includes("prNumber"));

  const ragJson = zodSchemaToJsonSchema(retrieveSimilarSchema);
  assert.equal(ragJson.properties.topK.type, "integer");
  assert.equal(ragJson.properties.excludePrNumber.type, "integer");
  assert.ok(!ragJson.required.includes("topK"));
});
