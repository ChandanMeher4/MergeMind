const OWNER_OR_REPO_REGEX = /^(?!\.{1,2}$)[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;

export function isValidSegment(value) {
  if (typeof value !== "string") return false;
  if (value.includes("..") || value.includes("/") || value.includes("\\")) return false;
  return OWNER_OR_REPO_REGEX.test(value);
}

export function parseRepoFullName(fullName) {
  if (typeof fullName !== "string") return null;
  const trimmed = fullName.trim();
  const parts = trimmed.split("/");
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!isValidSegment(owner) || !isValidSegment(repo)) return null;
  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    normalized: `${owner}/${repo}`.toLowerCase(),
  };
}

export function isValidRepoFullName(fullName) {
  return parseRepoFullName(fullName) !== null;
}

export function encodeRepoPath(fullName) {
  const parsed = parseRepoFullName(fullName);
  if (!parsed) {
    throw new Error(`Invalid repository name: ${String(fullName)}`);
  }
  return `${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
}

export function normalizeRepo(fullName) {
  const parsed = parseRepoFullName(fullName);
  return parsed ? parsed.normalized : "";
}

export function parsePositiveInt(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const num = Number.parseInt(value.trim(), 10);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
  }
  return null;
}

/**
 * Returns a markdown fence (at least minLen backticks) that is guaranteed
 * not to collide with any backtick sequence inside content.
 */
export function buildSafeFence(content = "", minLen = 3) {
  const str = String(content);
  const matches = str.match(/`+/g);
  const maxRun = matches ? Math.max(...matches.map((m) => m.length)) : 0;
  return "`".repeat(Math.max(minLen, maxRun + 1));
}

export function neutralizeHtml(text = "") {
  return String(text)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "[script removed]")
    .replace(/<(\/?)(iframe|object|embed|style|link|meta|form)\b/gi, "&lt;$1$2");
}

export function truncateText(text = "", maxChars = 4000) {
  const str = String(text);
  if (str.length <= maxChars) return str;
  return `${str.slice(0, maxChars)}\n... [truncated ${str.length - maxChars} chars]`;
}

export function redactSecretsPreview(text = "") {
  return String(text)
    .replace(/(gh[pousr]_[A-Za-z0-9]{20,})/g, "[REDACTED_GITHUB_TOKEN]")
    .replace(/(github_pat_[A-Za-z0-9_]{20,})/g, "[REDACTED_GITHUB_PAT]")
    .replace(/(sk-or-v1-[A-Za-z0-9]{20,})/g, "[REDACTED_OPENROUTER_KEY]")
    .replace(/(sk-[A-Za-z0-9]{20,})/g, "[REDACTED_API_KEY]")
    .replace(/(gsk_[A-Za-z0-9]{20,})/g, "[REDACTED_GROQ_KEY]");
}
