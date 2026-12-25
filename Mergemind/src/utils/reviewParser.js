const SEVERITY_ORDER = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  suggestion: 4,
};

const SEVERITY_ALIASES = {
  critical: "critical",
  blocker: "critical",
  severe: "critical",
  high: "high",
  major: "high",
  error: "high",
  medium: "medium",
  moderate: "medium",
  warning: "medium",
  warn: "medium",
  low: "low",
  minor: "low",
  info: "low",
  note: "suggestion",
  suggestion: "suggestion",
  style: "suggestion",
};

const CATEGORY_ALIASES = {
  bug: "bug",
  bugs: "bug",
  logic: "bug",
  security: "security",
  vulnerability: "security",
  performance: "performance",
  perf: "performance",
  architecture: "architecture",
  design: "architecture",
  testing: "testing",
  test: "testing",
  testability: "testing",
  quality: "quality",
  maintainability: "quality",
  "best-practice": "best-practice",
  "best practice": "best-practice",
  best_practice: "best-practice",
};

/**
 * Extracts the first top-level balanced JSON array from raw LLM text, avoiding
 * greedy regex matches that break when prose follows the JSON output.
 */
export function extractJsonArray(rawText) {
  if (typeof rawText !== "string") return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Fast path: whole text is valid JSON
  if (cleaned.startsWith("[")) {
    try {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through to balanced scanner
    }
  }

  let start = -1;
  while ((start = cleaned.indexOf("[", start + 1)) !== -1) {
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === "[") {
        depth++;
      } else if (ch === "]") {
        depth--;
        if (depth === 0) {
          const candidate = cleaned.slice(start, i + 1);
          try {
            const parsed = JSON.parse(candidate);
            if (Array.isArray(parsed)) return parsed;
          } catch {
            break;
          }
        }
      }
    }
  }

  return null;
}

function clampScore(value, fallback = null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(100, Math.max(0, num)));
}

function normalizeScore(score) {
  if (!score || typeof score !== "object") return null;
  const overall = clampScore(score.overall);
  if (overall === null) return null;
  const rawBreakdown = score.breakdown && typeof score.breakdown === "object" ? score.breakdown : {};
  return {
    overall,
    breakdown: {
      security: clampScore(rawBreakdown.security, overall),
      bugs: clampScore(rawBreakdown.bugs, overall),
      performance: clampScore(rawBreakdown.performance, overall),
      architecture: clampScore(rawBreakdown.architecture, overall),
      testability: clampScore(rawBreakdown.testability, overall),
      quality: clampScore(rawBreakdown.quality, overall),
    },
    rationale: typeof score.rationale === "string" ? score.rationale.trim().slice(0, 500) : "",
  };
}

export function normalizeIssue(item, defaultFile = null) {
  if (!item || typeof item !== "object") return null;

  const title = typeof item.title === "string" ? item.title.trim() : "";
  const description = typeof item.description === "string" ? item.description.trim() : "";
  if (!title && !description) return null;

  const rawSeverity = String(item.severity || "suggestion").trim().toLowerCase();
  const severity = SEVERITY_ALIASES[rawSeverity] || "suggestion";

  const rawCategory = String(item.category || "quality").trim().toLowerCase();
  const category = CATEGORY_ALIASES[rawCategory] || "quality";

  const parsedLine = Number.parseInt(item.line, 10);
  const line = Number.isSafeInteger(parsedLine) && parsedLine > 0 ? parsedLine : null;

  const rawConfidence = Number(item.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.min(1, Math.max(0, rawConfidence > 1 ? rawConfidence / 100 : rawConfidence))
    : 0.7;

  const file =
    typeof item.file === "string" && item.file.trim()
      ? item.file.trim()
      : defaultFile;

  return {
    severity,
    category,
    file: file || null,
    line,
    title: (title || description.slice(0, 60)).slice(0, 120),
    description: description.slice(0, 2000),
    suggestion: typeof item.suggestion === "string" ? item.suggestion.trim().slice(0, 2000) : "",
    fix: typeof item.fix === "string" ? item.fix.trimEnd().slice(0, 4000) : "",
    confidence: Number(confidence.toFixed(2)),
    regression: Boolean(item.regression),
    score: normalizeScore(item.score),
  };
}

/**
 * Parses raw LLM chunk output into validated, normalized issue objects.
 * Surfaces parse failures explicitly so they are never mistaken for a clean diff.
 */
export function parseReviewOutput(rawOutput, options = {}) {
  const defaultFile = options.filePath || null;

  if (Array.isArray(rawOutput)) {
    const normalized = [];
    let droppedCount = 0;
    for (const item of rawOutput) {
      const issue = normalizeIssue(item, defaultFile);
      if (issue) normalized.push(issue);
      else droppedCount++;
    }
    return { issues: normalized, parseError: null, droppedCount };
  }

  const arr = extractJsonArray(String(rawOutput ?? ""));
  if (!arr) {
    return {
      issues: [],
      parseError: "Model output did not contain a valid JSON array",
      droppedCount: 0,
    };
  }

  const issues = [];
  let droppedCount = 0;
  for (const item of arr) {
    const normalized = normalizeIssue(item, defaultFile);
    if (normalized) issues.push(normalized);
    else droppedCount++;
  }

  issues.sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9));
  return { issues, parseError: null, droppedCount };
}

export function deduplicateIssues(issues) {
  const seen = new Set();
  const result = [];
  for (const issue of issues) {
    const key = [
      (issue.file || "").toLowerCase(),
      issue.line ?? "none",
      issue.category,
      issue.title.toLowerCase().replace(/\s+/g, " ").trim(),
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(issue);
  }
  return result.sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9));
}

export function computeHealthScore(issues) {
  if (!issues.length) return 100;
  const penalties = { critical: 25, high: 15, medium: 8, low: 3, suggestion: 1 };
  const totalPenalty = issues.reduce((sum, i) => sum + (penalties[i.severity] ?? 1), 0);
  return Math.max(0, Math.round(100 - totalPenalty));
}
