const IGNORED_FILE_PATTERNS = [
  /(^|\/)package-lock\.json$/i,
  /(^|\/)yarn\.lock$/i,
  /(^|\/)pnpm-lock\.yaml$/i,
  /(^|\/)composer\.lock$/i,
  /(^|\/)Cargo\.lock$/i,
  /(^|\/)Gemfile\.lock$/i,
  /(^|\/)poetry\.lock$/i,
  /\.min\.(js|css)$/i,
  /\.map$/i,
  /(^|\/)dist\//i,
  /(^|\/)build\//i,
  /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf|zip|tar|gz)$/i,
];

const HUNK_HEADER_REGEX = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

function shouldIgnoreFile(filePath) {
  return IGNORED_FILE_PATTERNS.some((re) => re.test(filePath));
}

function parseFilePathFromHeader(fileHeaderLines) {
  const plusLine = fileHeaderLines.find((line) => line.startsWith("+++ b/"));
  if (plusLine) return plusLine.slice(6).trim();

  const gitLine = fileHeaderLines.find((line) => line.startsWith("diff --git "));
  if (gitLine) {
    const match = gitLine.match(/^diff --git a\/.+? b\/(.+)$/);
    if (match) return match[1].trim();
  }

  return null;
}

function extractAddedLines(hunkLines) {
  const added = [];
  if (!hunkLines.length) return added;
  const headerMatch = hunkLines[0].match(HUNK_HEADER_REGEX);
  if (!headerMatch) return added;

  let newLine = Number.parseInt(headerMatch[1], 10);
  for (let i = 1; i < hunkLines.length; i++) {
    const line = hunkLines[i];
    if (line.startsWith("+") && !line.startsWith("+++")) {
      added.push(newLine);
      newLine++;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      // Deletion does not advance new-file line counter.
    } else if (line.startsWith("\\")) {
      // "\ No newline at end of file" does not advance line counter.
    } else {
      newLine++;
    }
  }
  return added;
}

function splitIntoFiles(diffText) {
  const lines = diffText.split(/\r?\n/);
  const sections = [];
  let current = [];

  for (const line of lines) {
    if (line.startsWith("diff --git ") && current.length > 0) {
      sections.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) sections.push(current);
  return sections;
}

function splitSectionIntoHeaderAndHunks(sectionLines) {
  const headerLines = [];
  const hunks = [];
  let currentHunk = null;

  for (const line of sectionLines) {
    if (line.startsWith("@@ ")) {
      if (currentHunk) hunks.push(currentHunk);
      currentHunk = [line];
    } else if (currentHunk) {
      currentHunk.push(line);
    } else {
      headerLines.push(line);
    }
  }
  if (currentHunk) hunks.push(currentHunk);
  return { headerLines, hunks };
}

function splitOversizedHunk(hunkLines, headerText, maxChars) {
  const hunkHeader = hunkLines[0];
  const prefix = `${headerText}\n${hunkHeader}`;
  const headerMatch = hunkHeader.match(HUNK_HEADER_REGEX);
  let newLine = headerMatch ? Number.parseInt(headerMatch[1], 10) : 1;

  const pieces = [];
  let buffer = [];
  let addedLines = [];
  let currentLen = prefix.length;

  const flush = () => {
    if (!buffer.length) return;
    pieces.push({
      hunkHeader,
      content: `${prefix}\n${buffer.join("\n")}`,
      addedLines: [...addedLines],
    });
    buffer = [];
    addedLines = [];
    currentLen = prefix.length;
  };

  for (let i = 1; i < hunkLines.length; i++) {
    const line = hunkLines[i];
    const lineCost = line.length + 1;

    if (buffer.length > 0 && currentLen + lineCost > maxChars) {
      flush();
    }

    buffer.push(line);
    currentLen += lineCost;

    if (line.startsWith("+") && !line.startsWith("+++")) {
      addedLines.push(newLine);
      newLine++;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      // Deletion does not advance new-file line counter.
    } else if (!line.startsWith("\\")) {
      newLine++;
    }
  }

  flush();
  return pieces;
}

/**
 * Splits a unified git diff cleanly along file and @@ hunk boundaries while
 * preserving file headers, hunk headers, and exact added right-side line numbers.
 */
export function chunkUnifiedDiff(diffText, options = {}) {
  const maxChars = options.maxChars || 3500;
  const maxChunks = options.maxChunks || 20;

  if (!diffText || !diffText.trim()) {
    return {
      chunks: [],
      skippedFiles: [],
      totalFiles: 0,
      totalChunks: 0,
      truncated: false,
      allAddedLinesByFile: {},
    };
  }

  const fileSections = splitIntoFiles(diffText);
  const allChunks = [];
  const skippedFiles = [];
  const allAddedLinesByFile = {};

  for (const section of fileSections) {
    const { headerLines, hunks } = splitSectionIntoHeaderAndHunks(section);
    const filePath = parseFilePathFromHeader(headerLines) || "unknown";
    const isBinary = headerLines.some(
      (l) => l.startsWith("Binary files ") || l.includes("GIT binary patch")
    );
    const isDeleted = headerLines.some((l) => l.startsWith("+++ /dev/null"));

    if (isBinary || isDeleted || shouldIgnoreFile(filePath) || hunks.length === 0) {
      skippedFiles.push({
        filePath,
        reason: isBinary ? "binary" : isDeleted ? "deleted" : shouldIgnoreFile(filePath) ? "ignored" : "no-hunks",
      });
      continue;
    }

    const headerText = headerLines.join("\n");
    const fileAddedSet = new Set();

    let pendingHunkBlocks = [];
    let pendingAdded = [];
    let pendingLen = headerText.length;

    const flushPending = () => {
      if (!pendingHunkBlocks.length) return;
      allChunks.push({
        filePath,
        hunkHeader: pendingHunkBlocks[0].split("\n")[0] || "",
        content: `${headerText}\n${pendingHunkBlocks.join("\n")}`,
        addedLines: pendingAdded,
      });
      pendingHunkBlocks = [];
      pendingAdded = [];
      pendingLen = headerText.length;
    };

    for (const hunk of hunks) {
      const hunkAdded = extractAddedLines(hunk);
      hunkAdded.forEach((n) => fileAddedSet.add(n));
      const hunkText = hunk.join("\n");

      if (headerText.length + hunkText.length + 1 > maxChars) {
        flushPending();
        const subChunks = splitOversizedHunk(hunk, headerText, maxChars);
        for (const sub of subChunks) {
          allChunks.push({
            filePath,
            hunkHeader: sub.hunkHeader,
            content: sub.content,
            addedLines: sub.addedLines,
          });
        }
        continue;
      }

      if (pendingHunkBlocks.length > 0 && pendingLen + hunkText.length + 1 > maxChars) {
        flushPending();
      }

      pendingHunkBlocks.push(hunkText);
      pendingAdded.push(...hunkAdded);
      pendingLen += hunkText.length + 1;
    }

    flushPending();
    if (fileAddedSet.size > 0) {
      allAddedLinesByFile[filePath] = Array.from(fileAddedSet).sort((a, b) => a - b);
    }
  }

  const truncated = allChunks.length > maxChunks;
  const chunks = allChunks.slice(0, maxChunks).map((chunk, index) => ({
    ...chunk,
    index,
  }));

  return {
    chunks,
    skippedFiles,
    totalFiles: fileSections.length,
    totalChunks: allChunks.length,
    truncated,
    allAddedLinesByFile,
  };
}
