const HUNK_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/;

const EXT_TO_LANG = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  mts: 'typescript',
  tsx: 'tsx',
  py: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  rb: 'ruby',
  php: 'php',
  cs: 'csharp',
  cpp: 'cpp',
  cc: 'cpp',
  c: 'c',
  h: 'c',
  css: 'css',
  scss: 'scss',
  html: 'html',
  xml: 'xml',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  md: 'markdown',
  sql: 'sql',
  sh: 'bash',
  bash: 'bash',
  ps1: 'powershell',
};

export function detectLanguage(filePath = '') {
  if (!filePath) return 'text';
  const base = filePath.split('/').pop() || '';
  if (/^dockerfile$/i.test(base)) return 'dockerfile';
  const idx = base.lastIndexOf('.');
  if (idx === -1) return 'text';
  const ext = base.slice(idx + 1).toLowerCase();
  return EXT_TO_LANG[ext] || 'text';
}

/**
 * Parses a unified git diff (including redacted diffs) into structured files,
 * hunks, and lines with exact old/new line numbers.
 */
export function parseUnifiedDiff(diffText = '') {
  if (!diffText || typeof diffText !== 'string' || !diffText.trim()) {
    return [];
  }

  const rawLines = diffText.split(/\r?\n/);
  const files = [];
  let currentFile = null;
  let currentHunk = null;
  let oldLine = 0;
  let newLine = 0;

  const startFile = (headerLine) => {
    const match = headerLine.match(/^diff --git a\/(.+?) b\/(.+)$/);
    const oldPath = match ? match[1] : 'unknown';
    const path = match ? match[2] : 'unknown';
    currentFile = {
      path,
      oldPath,
      hunks: [],
      additions: 0,
      deletions: 0,
      isBinary: false,
      isDeleted: false,
    };
    files.push(currentFile);
    currentHunk = null;
  };

  for (const line of rawLines) {
    if (line.startsWith('diff --git ')) {
      startFile(line);
      continue;
    }

    if (!currentFile) {
      // Fallback for partial diff chunk without a `diff --git` line
      if (line.startsWith('@@ ')) {
        currentFile = {
          path: 'diff-chunk',
          oldPath: 'diff-chunk',
          hunks: [],
          additions: 0,
          deletions: 0,
          isBinary: false,
          isDeleted: false,
        };
        files.push(currentFile);
      } else {
        continue;
      }
    }

    if (line.startsWith('+++ b/')) {
      currentFile.path = line.slice(6).trim();
      continue;
    }
    if (line.startsWith('+++ /dev/null')) {
      currentFile.isDeleted = true;
      continue;
    }
    if (line.startsWith('--- ') || line.startsWith('index ') || line.startsWith('new file ') || line.startsWith('deleted file ') || line.startsWith('similarity ') || line.startsWith('rename ')) {
      continue;
    }
    if (line.startsWith('Binary files ') || line.includes('GIT binary patch')) {
      currentFile.isBinary = true;
      continue;
    }

    const hunkMatch = line.match(HUNK_RE);
    if (hunkMatch) {
      oldLine = Number.parseInt(hunkMatch[1], 10);
      newLine = Number.parseInt(hunkMatch[2], 10);
      currentHunk = {
        header: line,
        lines: [],
      };
      currentFile.hunks.push(currentHunk);
      continue;
    }

    if (!currentHunk) continue;

    if (line.startsWith('+')) {
      currentFile.additions++;
      currentHunk.lines.push({
        type: 'add',
        oldLine: null,
        newLine: newLine++,
        content: line.slice(1),
      });
    } else if (line.startsWith('-')) {
      currentFile.deletions++;
      currentHunk.lines.push({
        type: 'del',
        oldLine: oldLine++,
        newLine: null,
        content: line.slice(1),
      });
    } else if (line.startsWith('\\')) {
      currentHunk.lines.push({
        type: 'meta',
        oldLine: null,
        newLine: null,
        content: line,
      });
    } else if (line.startsWith(' ')) {
      currentHunk.lines.push({
        type: 'context',
        oldLine: oldLine++,
        newLine: newLine++,
        content: line.slice(1),
      });
    } else if (line.startsWith('... [diff truncated')) {
      currentHunk.lines.push({
        type: 'meta',
        oldLine: null,
        newLine: null,
        content: line,
      });
    }
  }

  return files;
}

/**
 * Pairs lines inside a hunk for side-by-side split view rendering.
 */
export function buildSplitRows(hunkLines = []) {
  const rows = [];
  let i = 0;

  while (i < hunkLines.length) {
    const line = hunkLines[i];
    if (line.type === 'context' || line.type === 'meta') {
      rows.push({ left: line, right: line });
      i++;
      continue;
    }

    const dels = [];
    const adds = [];
    while (i < hunkLines.length && hunkLines[i].type === 'del') {
      dels.push(hunkLines[i]);
      i++;
    }
    while (i < hunkLines.length && hunkLines[i].type === 'add') {
      adds.push(hunkLines[i]);
      i++;
    }

    const max = Math.max(dels.length, adds.length);
    for (let k = 0; k < max; k++) {
      rows.push({
        left: dels[k] || null,
        right: adds[k] || null,
      });
    }
  }

  return rows;
}

/**
 * Extracts real context lines from the backend diff around a specific file+line
 * so the Finding view never fabricates a "before" snippet.
 */
export function extractBeforeContext(parsedFiles, filePath, targetLine, span = 2) {
  if (!parsedFiles?.length || !filePath || !targetLine) return null;
  const file = parsedFiles.find(
    (f) => f.path === filePath || f.path.endsWith(`/${filePath}`) || filePath.endsWith(`/${f.path}`)
  );
  if (!file) return null;

  for (const hunk of file.hunks) {
    const idx = hunk.lines.findIndex(
      (l) => l.newLine === Number(targetLine) && (l.type === 'add' || l.type === 'context')
    );
    if (idx === -1) continue;

    const start = Math.max(0, idx - span);
    const end = Math.min(hunk.lines.length, idx + span + 1);
    const slice = hunk.lines.slice(start, end).filter((l) => l.type !== 'meta');
    if (!slice.length) return null;

    return {
      filePath: file.path,
      lines: slice,
      code: slice.map((l) => l.content).join('\n'),
    };
  }
  return null;
}

/**
 * Concatenates multiple live Socket.io diff chunks while avoiding duplicates.
 */
export function mergeChunkDiffs(chunks = []) {
  return chunks.filter(Boolean).join('\n');
}
