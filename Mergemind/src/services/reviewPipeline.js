import { env } from "../config/env.js";
import { callMcpTool } from "../mcp/client/mcpClient.js";
import {
  addPRReaction,
  findMergeMindComment,
  postPRComment,
  updatePRComment,
} from "./githubService.js";
import { generatePRSummary, reviewDiffChunk } from "./llmService.js";
import {
  MERGEMIND_COMMENT_MARKER,
  formatInProgressComment,
  formatErrorComment,
  formatReviewComment,
  buildInlineReviewComments,
} from "./reviewFormatter.js";
import { chunkUnifiedDiff } from "../utils/diffChunker.js";
import { parseReviewOutput, deduplicateIssues, computeHealthScore } from "../utils/reviewParser.js";
import { createTokenTracker } from "../utils/tokenTracker.js";
import { createLogger } from "../utils/logger.js";
import { redactSecretsPreview } from "../utils/validators.js";

const log = createLogger("ReviewPipeline");

function buildFindingsSummary(issues) {
  if (!issues.length) return "Clean chunk — no issues raised.";
  return issues
    .map(
      (i) =>
        `[${i.severity.toUpperCase()}/${i.category}] ${i.title}${i.line ? ` (line ${i.line})` : ""}: ${i.suggestion || i.description}`.slice(
          0,
          300
        )
    )
    .join("\n");
}

export async function runReviewPipeline({
  repo,
  prNumber,
  githubToken = undefined,
  onProgress = () => {},
}) {
  const tokens = createTokenTracker(env.llm.model);
  const authArg = githubToken ? { token: githubToken } : {};

  // Instant CodeRabbit-style acknowledgement: react with eyes + post/update live status comment.
  let liveCommentId = null;
  let liveCommentUrl = null;
  await Promise.allSettled([
    addPRReaction(repo, prNumber, "eyes", githubToken),
    (async () => {
      try {
        const existing = await findMergeMindComment(repo, prNumber, MERGEMIND_COMMENT_MARKER, githubToken);
        const placeholderBody = formatInProgressComment(repo, prNumber);
        if (existing?.id) {
          try {
            const updated = await updatePRComment(repo, existing.id, placeholderBody, githubToken);
            liveCommentId = updated.id;
            liveCommentUrl = updated.html_url;
            return;
          } catch {
            // Fall through to creating a new comment if previous comment isn't editable by this token.
          }
        }
        const created = await postPRComment(repo, prNumber, placeholderBody, githubToken);
        liveCommentId = created.id;
        liveCommentUrl = created.html_url;
      } catch (err) {
        log.debug("Could not post placeholder PR comment", { repo, prNumber, error: err.message });
      }
    })(),
  ]);

  onProgress({
    status: "Fetching pull request metadata & diff...",
    progress: 10,
    log: `Starting review for ${repo}#${prNumber}`,
    ...(liveCommentUrl ? { commentUrl: liveCommentUrl } : {}),
  });

  try {
    // Fetch metadata and diff via github-mcp in parallel
    const [metaRes, diffRes] = await Promise.all([
      callMcpTool("getPrMetadata", { repo, prNumber, ...authArg }),
      callMcpTool("getPrDiff", { repo, prNumber, ...authArg }),
    ]);

  let metadata = null;
  try {
    metadata = JSON.parse(metaRes.content?.[0]?.text || "null");
  } catch {
    metadata = null;
  }

  const diffText = diffRes.content?.[0]?.text || "";
  if (!diffText.trim()) {
    onProgress({
      status: "Empty diff — nothing to review",
      progress: 100,
      log: "PR has no text diff changes.",
    });
    return {
      issues: [],
      diffText: "",
      prSummary: [],
      tokenReport: tokens.getReport(),
      healthScore: 100,
      parseWarnings: [],
      truncated: false,
      skippedFiles: [],
      inlinePostedCount: 0,
    };
  }

  const { chunks, skippedFiles, totalChunks, truncated, allAddedLinesByFile } =
    chunkUnifiedDiff(diffText, {
      maxChars: env.chunkMaxChars,
      maxChunks: env.maxDiffChunks,
    });

  onProgress({
    status: `Prepared ${chunks.length} review chunk(s)`,
    progress: 20,
    log: `Parsed diff into ${chunks.length}/${totalChunks} chunks (${skippedFiles.length} file(s) skipped).${truncated ? " Truncated to cap." : ""}`,
  });

  // Generate PR summary
  let prSummary = [];
  try {
    onProgress({
      status: "Generating PR summary...",
      progress: 25,
      log: `Summarizing PR with ${env.llm.model}...`,
    });
    const summaryResult = await generatePRSummary(diffText, metadata);
    prSummary = summaryResult.summary;
    tokens.trackSummary({
      apiUsage: summaryResult.usage,
      promptText: summaryResult.promptText,
      outputText: summaryResult.outputText,
    });
  } catch (err) {
    log.warn("PR summary generation failed; continuing review", {
      repo,
      prNumber,
      error: err.message,
    });
    onProgress({
      log: `Summary skipped (${err.message}). Continuing chunk analysis...`,
    });
  }

  const allIssues = [];
  const parseWarnings = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const progressPct = 30 + Math.round(((i + 0.2) / Math.max(chunks.length, 1)) * 55);

    onProgress({
      status: `Analyzing chunk ${i + 1}/${chunks.length} (${chunk.filePath})`,
      progress: progressPct,
      log: `Analyzing ${chunk.filePath} (${chunk.hunkHeader || "diff"})...`,
      chunkDiff: redactSecretsPreview(chunk.content),
    });

    // 1. Retrieve repo-isolated historical context (excludes current PR)
    let ragContext = "";
    try {
      const similarRes = await callMcpTool("retrieveSimilar", {
        repo,
        text: chunk.content,
        topK: 3,
        excludePrNumber: prNumber,
      });
      ragContext = similarRes.content?.[0]?.text || "";
    } catch (err) {
      log.warn("RAG lookup failed via MCP; proceeding without history", {
        repo,
        prNumber,
        chunk: i,
        error: err.message,
      });
    }

    // 2. Analyze chunk with LLM
    const llmResult = await reviewDiffChunk({ chunk, ragContext });
    tokens.trackChunk({
      index: i,
      filePath: chunk.filePath,
      apiUsage: llmResult.usage,
      promptText: llmResult.promptText,
      outputText: llmResult.rawContent,
    });

    const parsed = parseReviewOutput(llmResult.rawContent, {
      filePath: chunk.filePath,
    });

    if (parsed.parseError) {
      parseWarnings.push({ chunk: i + 1, filePath: chunk.filePath, error: parsed.parseError });
      log.warn("Unparseable LLM output for chunk", {
        repo,
        prNumber,
        chunk: i + 1,
        filePath: chunk.filePath,
      });
      onProgress({
        log: `⚠️ Chunk ${i + 1} (${chunk.filePath}) returned invalid JSON.`,
      });
    } else {
      allIssues.push(...parsed.issues);
      onProgress({
        progress: 30 + Math.round(((i + 1) / Math.max(chunks.length, 1)) * 55),
        log: `Found ${parsed.issues.length} issue(s) in ${chunk.filePath}.`,
        newReviews: parsed.issues,
      });
    }

    // 3. Index structured findings + diff excerpt into Qdrant asynchronously
    const findingsSummary = buildFindingsSummary(parsed.issues);
    callMcpTool("storeChunk", {
      repo,
      prNumber,
      chunkIndex: i,
      filePath: chunk.filePath,
      findingsSummary,
      text: redactSecretsPreview(chunk.content).slice(0, 3000),
      kind: "review",
    }).catch((err) => {
      log.warn("Async RAG indexing failed", { repo, prNumber, chunk: i, error: err.message });
    });
  }

  const dedupedIssues = deduplicateIssues(allIssues);
  const healthScore = computeHealthScore(dedupedIssues);
  const tokenReport = tokens.getReport();

  // 4. Attempt inline PR review comments for exact added lines (native GitHub Apply buttons)
  let inlinePostedCount = 0;
  const inlineComments = buildInlineReviewComments(dedupedIssues, allAddedLinesByFile);
  if (inlineComments.length > 0 && metadata?.headSha) {
    try {
      onProgress({
        status: "Posting inline GitHub suggestions...",
        progress: 90,
        log: `Posting ${inlineComments.length} inline comment(s)...`,
      });
      const inlineRes = await callMcpTool("postInlineReview", {
        repo,
        prNumber,
        commitId: metadata.headSha,
        body: `🧠 **MergeMind** added ${inlineComments.length} inline suggestion(s) on changed lines.`,
        comments: inlineComments,
        ...authArg,
      });
      const parsedInline = JSON.parse(inlineRes.content?.[0]?.text || "{}");
      inlinePostedCount = parsedInline.posted || 0;
    } catch (err) {
      log.warn("Inline PR review skipped", { repo, prNumber, error: err.message });
    }
  }

  // 5. Post full markdown review summary comment
  const commentBody = formatReviewComment(dedupedIssues, {
    repo,
    prNumber,
    reviewedAt: new Date().toISOString(),
    prSummary,
    tokenReport,
    chunkCount: chunks.length,
    truncated,
    skippedFiles,
    parseWarnings,
    model: env.llm.model,
    inlinePostedCount,
  });

  onProgress({
    status: "Posting final report to GitHub...",
    progress: 95,
    log: "Publishing full review summary comment...",
  });

  let commentUrl = liveCommentUrl;
  try {
    if (liveCommentId) {
      try {
        const updated = await updatePRComment(repo, liveCommentId, commentBody, githubToken);
        commentUrl = updated.html_url || liveCommentUrl;
      } catch {
        const commentRes = await callMcpTool("postReviewComment", {
          repo,
          prNumber,
          body: commentBody,
          ...authArg,
        });
        const parsedComment = JSON.parse(commentRes.content?.[0]?.text || "{}");
        commentUrl = parsedComment.html_url || liveCommentUrl;
      }
    } else {
      const commentRes = await callMcpTool("postReviewComment", {
        repo,
        prNumber,
        body: commentBody,
        ...authArg,
      });
      const parsedComment = JSON.parse(commentRes.content?.[0]?.text || "{}");
      commentUrl = parsedComment.html_url || null;
    }
  } catch (err) {
    log.error("Failed to post final GitHub summary comment", {
      repo,
      prNumber,
      error: err.message,
    });
    onProgress({
      log: `⚠️ Could not post comment to GitHub: ${err.message}`,
    });
  }

  return {
    issues: dedupedIssues,
    diffText: redactSecretsPreview(diffText),
    prSummary,
    tokenReport,
    healthScore,
    parseWarnings,
    truncated,
    skippedFiles,
    inlinePostedCount,
    commentUrl,
  };
  } catch (err) {
    if (liveCommentId) {
      await updatePRComment(
        repo,
        liveCommentId,
        formatErrorComment(repo, prNumber, err.message),
        githubToken
      ).catch(() => {});
    }
    throw err;
  }
}
