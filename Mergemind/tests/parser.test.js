import test from "node:test";
import assert from "node:assert/strict";
import { extractJsonArray, parseReviewOutput, deduplicateIssues, computeHealthScore } from "../src/utils/reviewParser.js";
import { formatReviewComment, buildInlineReviewComments } from "../src/services/reviewFormatter.js";

test("extractJsonArray ignores trailing prose with brackets", () => {
  const raw = 'Here is the review:\n[{"severity":"high","title":"SQLi"}]\nNote: see docs [section 2].';
  const arr = extractJsonArray(raw);
  assert.ok(Array.isArray(arr));
  assert.equal(arr.length, 1);
  assert.equal(arr[0].title, "SQLi");
});

test("parseReviewOutput surfaces malformed LLM output explicitly instead of silent clean", () => {
  const res = parseReviewOutput("Sorry, I cannot review this right now.");
  assert.equal(res.issues.length, 0);
  assert.ok(res.parseError);
});

test("parseReviewOutput normalizes severity aliases and preserves valid fields", () => {
  const res = parseReviewOutput(
    JSON.stringify([
      {
        severity: "warning",
        category: "security",
        line: "42",
        title: "Weak hash",
        description: "MD5 is broken",
        suggestion: "Use Argon2",
        fix: "await argon2.hash(pw)",
        confidence: 92,
        regression: true,
        score: { overall: 40, breakdown: { security: 10 }, rationale: "Weak crypto" },
      },
    ]),
    { filePath: "src/auth.js" }
  );

  assert.equal(res.parseError, null);
  assert.equal(res.issues[0].severity, "medium");
  assert.equal(res.issues[0].file, "src/auth.js");
  assert.equal(res.issues[0].line, 42);
  assert.equal(res.issues[0].confidence, 0.92);
  assert.equal(res.issues[0].regression, true);
  assert.equal(res.issues[0].score.overall, 40);
});

test("deduplicateIssues and computeHealthScore work deterministically", () => {
  const deduped = deduplicateIssues([
    { file: "a.js", line: 10, category: "security", severity: "low", title: "Minor" },
    { file: "a.js", line: 3, category: "security", severity: "critical", title: "Secret" },
    { file: "a.js", line: 3, category: "security", severity: "critical", title: "Secret" },
  ]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].severity, "critical");
  assert.equal(computeHealthScore(deduped), 72);
});

test("formatReviewComment escapes embedded backticks and inline comments anchor only on valid added lines", () => {
  const issues = [
    {
      severity: "critical",
      category: "security",
      file: "a.js",
      line: 5,
      title: "Injection",
      description: "Bad <script>alert(1)</script>",
      suggestion: "Parameterize",
      fix: "const s = ```ok```;",
      confidence: 0.9,
      regression: false,
    },
    {
      severity: "low",
      category: "quality",
      file: "a.js",
      line: 99,
      title: "Not in diff",
      description: "Unchanged line",
      suggestion: "",
      fix: "x = 1",
      confidence: 0.5,
      regression: false,
    },
  ];
  const md = formatReviewComment(issues, { repo: "o/r", prNumber: 1, chunkCount: 1 });
  assert.ok(!md.includes("<script>"));
  assert.ok(md.includes("````"));

  const inline = buildInlineReviewComments(issues, { "a.js": [5, 6] });
  assert.equal(inline.length, 1);
  assert.equal(inline[0].line, 5);
});
