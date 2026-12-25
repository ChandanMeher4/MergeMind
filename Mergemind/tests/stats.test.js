import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
const {
  formatLocalDateKey,
  saveReview,
  getReviewsForUser,
  getStatsForUser,
  clearReviewsForTest,
} = await import("../src/services/persistenceStore.js");

test("formatLocalDateKey buckets IST timestamps onto the right local calendar date", () => {
  // 2026-12-25T20:00:00Z is 2026-12-26 01:30 AM in IST (UTC+5:30 => getTimezoneOffset = -330)
  const utcDate = new Date("2026-12-25T20:00:00Z");
  assert.equal(formatLocalDateKey(utcDate, 0), "2026-12-25");
  assert.equal(formatLocalDateKey(utcDate, -330), "2026-12-26");
});

test("webhook reviews are visible only to users with repo access, never leaked across tenants", () => {
  clearReviewsForTest();
  saveReview({
    repo: "Alice/PrivateApp",
    prNumber: 7,
    issues: [{ severity: "critical", category: "security", title: "SQLi" }],
    healthScore: 75,
    source: "webhook",
    userId: null,
    reviewedAt: "2026-12-25T10:00:00Z",
    tokenReport: { total: { input: 500, output: 200, grand: 700, cost: "$0.000195" } },
  });

  // Alice has repo access
  const aliceRepos = new Set(["alice/privateapp"]);
  assert.equal(getReviewsForUser(1, aliceRepos).length, 1);

  // Bob does NOT have repo access
  const bobRepos = new Set(["bob/otherrepo"]);
  assert.equal(getReviewsForUser(2, bobRepos).length, 0);

  const stats = getStatsForUser(1, aliceRepos, -330, new Date("2026-12-25T12:00:00Z"));
  assert.equal(stats.totalPRs, 1);
  assert.equal(stats.today.prs, 1);
  assert.equal(stats.topVulnerability.title, "SQLi");
  assert.equal(stats.tokenUsage.totalGrand, 700);
});
