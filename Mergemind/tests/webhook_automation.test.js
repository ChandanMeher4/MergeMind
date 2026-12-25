import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long!";

const { classifyWebhookEvent } = await import("../src/controllers/reviewController.js");
const {
  MERGEMIND_COMMENT_MARKER,
  formatInProgressComment,
  formatErrorComment,
  formatReviewComment,
} = await import("../src/services/reviewFormatter.js");

test("classifyWebhookEvent triggers on PR opened/synchronize/ready_for_review and skips drafts", () => {
  const baseBody = {
    repository: { full_name: "ChandanMeher4/MergeMind" },
    pull_request: { number: 12, draft: false },
  };

  const opened = classifyWebhookEvent({ "x-github-event": "pull_request" }, { ...baseBody, action: "opened" });
  assert.equal(opened.shouldReview, true);
  assert.equal(opened.trigger, "pr:opened");

  const draft = classifyWebhookEvent(
    { "x-github-event": "pull_request" },
    { ...baseBody, action: "opened", pull_request: { number: 12, draft: true } }
  );
  assert.equal(draft.shouldReview, false);
  assert.equal(draft.reason, "draft");

  const ready = classifyWebhookEvent(
    { "x-github-event": "pull_request" },
    { ...baseBody, action: "ready_for_review", pull_request: { number: 12, draft: false } }
  );
  assert.equal(ready.shouldReview, true);
  assert.equal(ready.trigger, "pr:ready_for_review");

  const closed = classifyWebhookEvent({ "x-github-event": "pull_request" }, { ...baseBody, action: "closed" });
  assert.equal(closed.shouldReview, false);
});

test("classifyWebhookEvent handles @mergemind review safely and blocks bots/outsiders/non-PRs", () => {
  const base = {
    action: "created",
    repository: { full_name: "ChandanMeher4/MergeMind" },
    issue: { number: 5, pull_request: { url: "https://api.github.com/..." } },
    sender: { type: "User" },
    comment: { body: "@mergemind review please", author_association: "OWNER" },
  };

  const ok = classifyWebhookEvent({ "x-github-event": "issue_comment" }, base);
  assert.equal(ok.shouldReview, true);
  assert.equal(ok.prNumber, 5);
  assert.equal(ok.trigger, "comment:@mergemind");

  const bot = classifyWebhookEvent(
    { "x-github-event": "issue_comment" },
    { ...base, sender: { type: "Bot" } }
  );
  assert.equal(bot.shouldReview, false);
  assert.equal(bot.reason, "bot-sender");

  const outsider = classifyWebhookEvent(
    { "x-github-event": "issue_comment" },
    { ...base, comment: { body: "@mergemind review", author_association: "NONE" } }
  );
  assert.equal(outsider.shouldReview, false);

  const plainIssue = classifyWebhookEvent(
    { "x-github-event": "issue_comment" },
    { ...base, issue: { number: 5 } }
  );
  assert.equal(plainIssue.shouldReview, false);
});

test("placeholder, error, and final comments include MergeMind marker for in-place updates", () => {
  assert.ok(formatInProgressComment("o/r", 1).includes(MERGEMIND_COMMENT_MARKER));
  assert.ok(formatErrorComment("o/r", 1, "boom").includes(MERGEMIND_COMMENT_MARKER));
  assert.ok(formatReviewComment([], { repo: "o/r", prNumber: 1 }).includes(MERGEMIND_COMMENT_MARKER));
});
