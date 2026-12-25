import test from "node:test";
import assert from "node:assert/strict";
import { chunkUnifiedDiff } from "../src/utils/diffChunker.js";

const SAMPLE_DIFF = `diff --git a/src/auth.js b/src/auth.js
index 1111111..2222222 100644
--- a/src/auth.js
+++ b/src/auth.js
@@ -1,4 +1,6 @@
 import crypto from "crypto";
 function hash(pw) {
-  return pw;
+  const salt = "static";
+  return crypto.createHash("md5").update(pw + salt).digest("hex");
 }
+export { hash };
diff --git a/package-lock.json b/package-lock.json
index 3333333..4444444 100644
--- a/package-lock.json
+++ b/package-lock.json
@@ -1 +1 @@
-{"a":1}
+{"a":2}
diff --git a/src/deleted.js b/src/deleted.js
deleted file mode 100644
index 5555555..0000000
--- a/src/deleted.js
+++ /dev/null
@@ -1,2 +0,0 @@
-const x = 1;
-export default x;
`;

test("chunkUnifiedDiff preserves file headers, hunk headers, and exact added line numbers", () => {
  const result = chunkUnifiedDiff(SAMPLE_DIFF, { maxChars: 4000, maxChunks: 10 });
  assert.equal(result.chunks.length, 1);
  assert.equal(result.truncated, false);

  const chunk = result.chunks[0];
  assert.equal(chunk.filePath, "src/auth.js");
  assert.match(chunk.content, /^diff --git a\/src\/auth\.js/);
  assert.match(chunk.content, /@@ -1,4 \+1,6 @@/);
  assert.deepEqual(chunk.addedLines, [3, 4, 6]);
  assert.deepEqual(result.allAddedLinesByFile["src/auth.js"], [3, 4, 6]);
});

test("chunkUnifiedDiff skips lockfiles and deleted files", () => {
  const result = chunkUnifiedDiff(SAMPLE_DIFF);
  const skipped = result.skippedFiles.map((s) => `${s.filePath}:${s.reason}`);
  assert.ok(skipped.includes("package-lock.json:ignored"));
  assert.ok(skipped.includes("src/deleted.js:deleted"));
});

test("chunkUnifiedDiff splits oversized hunks on line boundaries while keeping headers", () => {
  const added = Array.from({ length: 40 }, (_, i) => `+const line${i + 1} = "${"x".repeat(30)}";`).join("\n");
  const bigDiff = `diff --git a/src/big.js b/src/big.js
--- a/src/big.js
+++ b/src/big.js
@@ -0,0 +1,40 @@
${added}
`;
  const result = chunkUnifiedDiff(bigDiff, { maxChars: 600, maxChunks: 10 });
  assert.ok(result.chunks.length >= 3);
  for (const ch of result.chunks) {
    assert.ok(ch.content.startsWith("diff --git a/src/big.js"));
    assert.ok(ch.content.includes("@@ -0,0 +1,40 @@"));
    assert.ok(ch.addedLines.length > 0);
  }
});

test("chunkUnifiedDiff respects maxChunks cap", () => {
  const files = Array.from({ length: 5 }, (_, i) =>
    `diff --git a/f${i}.js b/f${i}.js\n--- a/f${i}.js\n+++ b/f${i}.js\n@@ -0,0 +1,1 @@\n+const v${i} = ${i};`
  ).join("\n");
  const result = chunkUnifiedDiff(files, { maxChars: 2000, maxChunks: 3 });
  assert.equal(result.chunks.length, 3);
  assert.equal(result.totalChunks, 5);
  assert.equal(result.truncated, true);
});
