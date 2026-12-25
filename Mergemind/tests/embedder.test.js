import test from "node:test";
import assert from "node:assert/strict";
import { embedTextLocal } from "../src/rag/embedder.js";
import { buildDeterministicPointId } from "../src/rag/indexer.js";

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

test("local embedder is shift-invariant and separates similar vs unrelated code", () => {
  const sqlA = `async function getUser(email) { return db.execute("SELECT * FROM users WHERE email = '" + email + "'"); }`;
  const sqlB = `   \n\n  async function findUser(email) { return db.execute("SELECT * FROM users WHERE email = '" + email + "'"); }`;
  const css = `.navbar { display: flex; justify-content: space-between; border-radius: 9999px; background: rgba(255,255,255,0.05); }`;

  const va = embedTextLocal(sqlA);
  const vb = embedTextLocal(sqlB);
  const vc = embedTextLocal(css);

  assert.equal(va.length, 384);
  const simSame = cosine(va, vb);
  const simUnrelated = cosine(va, vc);

  assert.ok(simSame > 0.7, `Expected shift-invariant similarity > 0.7, got ${simSame}`);
  assert.ok(simUnrelated < 0.35, `Expected unrelated similarity < 0.35, got ${simUnrelated}`);
  assert.ok(simSame > simUnrelated + 0.4);
});

test("local embedder vectors are zero-centered (not stuck in positive orthant)", () => {
  const vec = embedTextLocal("const query = `SELECT * FROM orders WHERE user_id = '${id}'`;");
  const hasNeg = vec.some((v) => v < 0);
  const hasPos = vec.some((v) => v > 0);
  assert.ok(hasNeg && hasPos, "Expected both positive and negative components in signed feature-hash vector");
});

test("buildDeterministicPointId produces valid, collision-free UUIDs", () => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/;
  const id1 = buildDeterministicPointId("Owner/Repo", 10, 0);
  const id1Same = buildDeterministicPointId("owner/repo", 10, 0);
  const id2 = buildDeterministicPointId("owner/repo", 10, 1);
  assert.match(id1, uuidRegex);
  assert.equal(id1, id1Same);
  assert.notEqual(id1, id2);
});
