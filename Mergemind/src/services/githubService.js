import axios from "axios";
import { env } from "../config/env.js";
import { encodeRepoPath, parsePositiveInt } from "../utils/validators.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("GitHubService");

const githubHttp = axios.create({
  baseURL: "https://api.github.com",
  timeout: 20_000,
  headers: {
    "User-Agent": "MergeMind-Reviewer/2.0",
    "X-GitHub-Api-Version": "2022-11-28",
  },
});

function authHeaders(token, accept = "application/vnd.github.v3+json") {
  const effectiveToken = token || env.githubToken;
  if (!effectiveToken) {
    throw new Error("No GitHub token available for this request");
  }
  return {
    Authorization: `Bearer ${effectiveToken}`,
    Accept: accept,
  };
}

function assertValidPr(repo, prNumber) {
  const repoPath = encodeRepoPath(repo);
  const pr = parsePositiveInt(prNumber);
  if (!pr) throw new Error(`Invalid pull request number: ${String(prNumber)}`);
  return { repoPath, pr };
}

export async function verifyUserRepoAccess(token, repoFullName) {
  const repoPath = encodeRepoPath(repoFullName);
  const res = await githubHttp.get(`/repos/${repoPath}`, {
    headers: authHeaders(token),
  });
  return {
    id: res.data.id,
    full_name: res.data.full_name,
    private: Boolean(res.data.private),
    permissions: res.data.permissions || {},
  };
}

export async function getUserRepos(token, { perPage = 100 } = {}) {
  const res = await githubHttp.get("/user/repos", {
    headers: authHeaders(token),
    params: {
      sort: "updated",
      affiliation: "owner,collaborator,organization_member",
      per_page: Math.min(100, Math.max(1, perPage)),
    },
  });

  return (res.data || []).map((repo) => ({
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    private: Boolean(repo.private),
    owner: {
      login: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
    },
  }));
}

export async function getRepoPulls(token, repoFullName) {
  const repoPath = encodeRepoPath(repoFullName);
  const res = await githubHttp.get(`/repos/${repoPath}/pulls`, {
    headers: authHeaders(token),
    params: {
      state: "open",
      sort: "updated",
      direction: "desc",
      per_page: 50,
    },
  });

  return (res.data || []).map((pr) => ({
    id: pr.id,
    number: pr.number,
    title: pr.title,
    state: pr.state,
    head_sha: pr.head?.sha || null,
    user: {
      login: pr.user?.login || "unknown",
      avatar_url: pr.user?.avatar_url || "",
    },
    created_at: pr.created_at,
  }));
}

export async function getPRMetadata(repo, prNumber, token) {
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  const res = await githubHttp.get(`/repos/${repoPath}/pulls/${pr}`, {
    headers: authHeaders(token),
  });
  return {
    title: res.data.title || "",
    body: res.data.body || "",
    state: res.data.state,
    author: res.data.user?.login || "unknown",
    baseBranch: res.data.base?.ref || "main",
    headBranch: res.data.head?.ref || "",
    headSha: res.data.head?.sha || "",
    changedFiles: res.data.changed_files || 0,
    additions: res.data.additions || 0,
    deletions: res.data.deletions || 0,
  };
}

export async function getPRDiff(repo, prNumber, token) {
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  const res = await githubHttp.get(`/repos/${repoPath}/pulls/${pr}`, {
    headers: authHeaders(token, "application/vnd.github.v3.diff"),
    responseType: "text",
    maxContentLength: 5 * 1024 * 1024,
  });
  return typeof res.data === "string" ? res.data : String(res.data || "");
}

export async function listPRChangedFiles(repo, prNumber, token) {
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  const res = await githubHttp.get(`/repos/${repoPath}/pulls/${pr}/files`, {
    headers: authHeaders(token),
    params: { per_page: 100 },
  });
  return (res.data || []).map((file) => ({
    filename: file.filename,
    status: file.status,
    changes: file.changes,
    additions: file.additions,
    deletions: file.deletions,
  }));
}

export async function postPRComment(repo, prNumber, body, token) {
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  try {
    const res = await githubHttp.post(
      `/repos/${repoPath}/issues/${pr}/comments`,
      { body },
      { headers: authHeaders(token) }
    );
    return { id: res.data?.id, html_url: res.data?.html_url };
  } catch (error) {
    log.error("Failed to post GitHub PR comment", {
      repo,
      prNumber: pr,
      status: error.response?.status,
      error: error.response?.data?.message || error.message,
    });
    throw error;
  }
}

export async function updatePRComment(repo, commentId, body, token) {
  const repoPath = encodeRepoPath(repo);
  const id = parsePositiveInt(commentId);
  if (!id) throw new Error(`Invalid comment id: ${String(commentId)}`);
  const res = await githubHttp.patch(
    `/repos/${repoPath}/issues/comments/${id}`,
    { body },
    { headers: authHeaders(token) }
  );
  return { id: res.data?.id, html_url: res.data?.html_url };
}

export async function findMergeMindComment(repo, prNumber, marker, token) {
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  try {
    const res = await githubHttp.get(`/repos/${repoPath}/issues/${pr}/comments`, {
      headers: authHeaders(token),
      params: { per_page: 100 },
    });
    const list = Array.isArray(res.data) ? res.data : [];
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (typeof c?.body === "string" && c.body.includes(marker)) {
        return { id: c.id, html_url: c.html_url };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function addPRReaction(repo, prNumber, content = "eyes", token) {
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  try {
    await githubHttp.post(
      `/repos/${repoPath}/issues/${pr}/reactions`,
      { content },
      { headers: authHeaders(token) }
    );
    return true;
  } catch (error) {
    log.debug("Could not add PR reaction", {
      repo,
      prNumber: pr,
      status: error.response?.status,
    });
    return false;
  }
}

export async function getRepoWebhookStatus(token, repoFullName, targetUrl) {
  const repoPath = encodeRepoPath(repoFullName);
  const res = await githubHttp.get(`/repos/${repoPath}/hooks`, {
    headers: authHeaders(token),
    params: { per_page: 100 },
  });
  const hooks = Array.isArray(res.data) ? res.data : [];
  const normalizedTarget = String(targetUrl).replace(/\/+$/, "").toLowerCase();
  const match = hooks.find(
    (h) => String(h?.config?.url || "").replace(/\/+$/, "").toLowerCase() === normalizedTarget
  );
  if (!match) {
    return { enabled: false, hookId: null, active: false, events: [] };
  }
  return {
    enabled: Boolean(match.active),
    hookId: match.id,
    active: Boolean(match.active),
    events: Array.isArray(match.events) ? match.events : [],
  };
}

export async function upsertRepoWebhook(token, repoFullName, targetUrl, secret) {
  const repoPath = encodeRepoPath(repoFullName);
  const existing = await getRepoWebhookStatus(token, repoFullName, targetUrl);
  const desiredEvents = ["pull_request", "issue_comment"];

  if (existing.hookId) {
    const res = await githubHttp.patch(
      `/repos/${repoPath}/hooks/${existing.hookId}`,
      {
        active: true,
        events: desiredEvents,
        config: {
          url: targetUrl,
          content_type: "json",
          secret,
          insecure_ssl: "0",
        },
      },
      { headers: authHeaders(token) }
    );
    return { enabled: true, hookId: res.data?.id || existing.hookId, created: false };
  }

  const res = await githubHttp.post(
    `/repos/${repoPath}/hooks`,
    {
      name: "web",
      active: true,
      events: desiredEvents,
      config: {
        url: targetUrl,
        content_type: "json",
        secret,
        insecure_ssl: "0",
      },
    },
    { headers: authHeaders(token) }
  );
  return { enabled: true, hookId: res.data?.id, created: true };
}

export async function removeRepoWebhook(token, repoFullName, targetUrl) {
  const repoPath = encodeRepoPath(repoFullName);
  const existing = await getRepoWebhookStatus(token, repoFullName, targetUrl);
  if (!existing.hookId) return { removed: false };
  await githubHttp.delete(`/repos/${repoPath}/hooks/${existing.hookId}`, {
    headers: authHeaders(token),
  });
  return { removed: true, hookId: existing.hookId };
}

/**
 * Posts inline PR review comments attached to exact right-side added lines so
 * GitHub renders native one-click "Commit suggestion" blocks.
 */
export async function postInlinePRReview(repo, prNumber, { commitId, comments, body }, token) {
  if (!comments || comments.length === 0) return { posted: 0 };
  const { repoPath, pr } = assertValidPr(repo, prNumber);
  try {
    const res = await githubHttp.post(
      `/repos/${repoPath}/pulls/${pr}/reviews`,
      {
        ...(commitId ? { commit_id: commitId } : {}),
        event: "COMMENT",
        body: body || "MergeMind inline code suggestions",
        comments,
      },
      { headers: authHeaders(token) }
    );
    return { posted: comments.length, reviewId: res.data?.id };
  } catch (error) {
    log.warn("Inline PR review rejected by GitHub; main summary comment remains posted", {
      repo,
      prNumber: pr,
      status: error.response?.status,
      error: error.response?.data?.message || error.message,
    });
    return { posted: 0, error: error.response?.data?.message || error.message };
  }
}
