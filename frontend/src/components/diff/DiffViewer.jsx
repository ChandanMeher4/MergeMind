import { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileCode2,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle,
  Columns2,
  Rows3,
  FileX2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../../context/ThemeContext';
import { parseUnifiedDiff, buildSplitRows, detectLanguage } from '../../utils/diffParser';
import { tokenizeLines } from '../../utils/highlighter';
import { copyToClipboard, buildGitHubFileUrl } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { EmptyState } from '../shared/Controls';

function TokenizedText({ tokens, fallback }) {
  if (!tokens || !tokens.length) return fallback;
  return tokens.map((tok, i) => (
    <span key={i} style={tok.color ? { color: tok.color } : undefined}>
      {tok.content}
    </span>
  ));
}

function FileDiffContent({ file, mode, highlightLine, repo, prNumber }) {
  const { resolvedTheme } = useTheme();
  const [tokenMap, setTokenMap] = useState(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const highlightRef = useRef(null);

  const lang = detectLanguage(file.path);

  const allCodeLines = useMemo(() => {
    const arr = [];
    for (const h of file.hunks) {
      for (const l of h.lines) {
        arr.push(l.type === 'meta' ? '' : l.content);
      }
    }
    return arr;
  }, [file]);

  // Lazy-load Shiki highlighting only when code view mounts; cap at 600 lines for instant responsiveness.
  useEffect(() => {
    if (lang === 'text' || !allCodeLines.length || allCodeLines.length > 600) {
      return;
    }
    let cancelled = false;
    tokenizeLines(allCodeLines, lang, resolvedTheme).then((tokens) => {
      if (!cancelled) setTokenMap(tokens);
    });
    return () => {
      cancelled = true;
    };
  }, [allCodeLines, lang, resolvedTheme]);

  useEffect(() => {
    if (highlightLine && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightLine, file.path]);

  const handleCopyPath = async () => {
    await copyToClipboard(file.path);
    setCopiedPath(true);
    toast.success('File path copied');
    setTimeout(() => setCopiedPath(false), 1500);
  };

  let runningIdx = 0;

  return (
    <div className="border border-hairline rounded-panel overflow-hidden bg-panel">
      {/* File Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-elevated border-b border-hairline">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          <span className="font-mono text-[12px] text-ink truncate">{file.path}</span>
          <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: 'var(--mm-diff-add-text)' }}>
            +{file.additions}
          </span>
          <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: 'var(--mm-diff-del-text)' }}>
            −{file.deletions}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopyPath}
            className="inline-flex items-center gap-1 px-2 h-6 rounded-sm text-[11px] text-ink-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
            title="Copy file path"
          >
            {copiedPath ? <Check className="w-3 h-3 text-accent" /> : <Copy className="w-3 h-3" />}
            <span className="hidden sm:inline">Copy path</span>
          </button>
          {repo && prNumber && (
            <a
              href={buildGitHubFileUrl(repo, prNumber, file.path)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2 h-6 rounded-sm text-[11px] text-ink-muted hover:text-ink hover:bg-hover transition-colors"
            >
              <span className="hidden sm:inline">GitHub</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>

      {/* Diff Table (internal horizontal scroll so page never overflows) */}
      <div className="overflow-x-auto">
        {file.isBinary ? (
          <p className="p-4 text-[12px] text-ink-muted font-mono">Binary file changed — diff omitted.</p>
        ) : file.hunks.length === 0 ? (
          <p className="p-4 text-[12px] text-ink-muted font-mono">No text hunks available for this file.</p>
        ) : (
          <table className="w-full border-collapse font-mono text-[12px] leading-[1.6]">
            <tbody>
              {file.hunks.map((hunk, hIdx) => {
                if (mode === 'split') {
                  const baseIdx = runningIdx;
                  const lineTokenLookup = new Map();
                  hunk.lines.forEach((l, li) => {
                    lineTokenLookup.set(l, tokenMap?.[baseIdx + li] || null);
                  });
                  runningIdx += hunk.lines.length;
                  const splitRows = buildSplitRows(hunk.lines);

                  return (
                    <FragmentHunk key={hIdx} header={hunk.header} colSpan={4}>
                      {splitRows.map((row, rIdx) => {
                        const isTarget =
                          highlightLine &&
                          row.right?.newLine === Number(highlightLine);
                        return (
                          <tr
                            key={rIdx}
                            ref={isTarget ? highlightRef : null}
                            className={cn(isTarget && 'diff-line-highlight')}
                          >
                            {/* Left side */}
                            <td
                              className={cn(
                                'w-11 px-2 text-right select-none tabular-nums text-[11px] border-r border-hairline text-ink-disabled align-top',
                                row.left?.type === 'del' && 'diff-gutter-del'
                              )}
                            >
                              {row.left?.oldLine ?? ''}
                            </td>
                            <td
                              className={cn(
                                'w-1/2 px-2.5 whitespace-pre border-r border-hairline align-top',
                                row.left?.type === 'del' && 'diff-line-del',
                                !row.left && 'bg-subtle'
                              )}
                            >
                              {row.left ? (
                                <>
                                  <span
                                    className="inline-block w-3 select-none opacity-75"
                                    style={row.left.type === 'del' ? { color: 'var(--mm-diff-del-text)' } : undefined}
                                  >
                                    {row.left.type === 'del' ? '−' : ' '}
                                  </span>
                                  <TokenizedText tokens={lineTokenLookup.get(row.left)} fallback={row.left.content} />
                                </>
                              ) : null}
                            </td>

                            {/* Right side */}
                            <td
                              className={cn(
                                'w-11 px-2 text-right select-none tabular-nums text-[11px] border-r border-hairline text-ink-disabled align-top',
                                row.right?.type === 'add' && 'diff-gutter-add'
                              )}
                            >
                              {row.right?.newLine ?? ''}
                            </td>
                            <td
                              className={cn(
                                'w-1/2 px-2.5 whitespace-pre align-top',
                                row.right?.type === 'add' && 'diff-line-add',
                                !row.right && 'bg-subtle'
                              )}
                            >
                              {row.right ? (
                                <>
                                  <span
                                    className="inline-block w-3 select-none opacity-75"
                                    style={row.right.type === 'add' ? { color: 'var(--mm-diff-add-text)' } : undefined}
                                  >
                                    {row.right.type === 'add' ? '+' : ' '}
                                  </span>
                                  <TokenizedText tokens={lineTokenLookup.get(row.right)} fallback={row.right.content} />
                                </>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </FragmentHunk>
                  );
                }

                // Unified mode
                return (
                  <FragmentHunk key={hIdx} header={hunk.header} colSpan={3}>
                    {hunk.lines.map((line, lIdx) => {
                      const t = tokenMap?.[runningIdx++] || null;
                      const isTarget =
                        highlightLine &&
                        line.newLine === Number(highlightLine) &&
                        (line.type === 'add' || line.type === 'context');
                      return (
                        <tr
                          key={lIdx}
                          ref={isTarget ? highlightRef : null}
                          className={cn(
                            line.type === 'add' && 'diff-line-add',
                            line.type === 'del' && 'diff-line-del',
                            line.type === 'meta' && 'diff-line-hunk',
                            isTarget && 'diff-line-highlight'
                          )}
                        >
                          <td
                            className={cn(
                              'w-11 px-2 text-right select-none tabular-nums text-[11px] text-ink-disabled align-top',
                              line.type === 'del' && 'diff-gutter-del',
                              line.type === 'add' && 'diff-gutter-add'
                            )}
                          >
                            {line.oldLine ?? ''}
                          </td>
                          <td
                            className={cn(
                              'w-11 px-2 text-right select-none tabular-nums text-[11px] text-ink-disabled border-r border-hairline align-top',
                              line.type === 'del' && 'diff-gutter-del',
                              line.type === 'add' && 'diff-gutter-add'
                            )}
                          >
                            {line.newLine ?? ''}
                          </td>
                          <td className="px-3 whitespace-pre align-top">
                            <span
                              className="inline-block w-4 select-none"
                              style={
                                line.type === 'add'
                                  ? { color: 'var(--mm-diff-add-text)' }
                                  : line.type === 'del'
                                    ? { color: 'var(--mm-diff-del-text)' }
                                    : undefined
                              }
                            >
                              {line.type === 'add' ? '+' : line.type === 'del' ? '−' : ' '}
                            </span>
                            <TokenizedText tokens={t} fallback={line.content} />
                          </td>
                        </tr>
                      );
                    })}
                  </FragmentHunk>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function FragmentHunk({ header, colSpan, children }) {
  return (
    <>
      <tr className="diff-line-hunk border-y border-hairline">
        <td colSpan={colSpan} className="px-3 py-1 text-[11px] text-ink-muted whitespace-pre">
          {header}
        </td>
      </tr>
      {children}
    </>
  );
}

export default function DiffViewer({
  diffText = '',
  issues = [],
  skippedFiles = [],
  truncated = false,
  repo,
  prNumber,
  focusTarget,
}) {
  const files = useMemo(() => parseUnifiedDiff(diffText), [diffText]);
  const [selectedPath, setSelectedPath] = useState('');
  const [mode, setMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1100 ? 'unified' : 'unified'
  );

  const issueCountByFile = useMemo(() => {
    const map = {};
    for (const issue of issues) {
      if (!issue.file) continue;
      map[issue.file] = (map[issue.file] || 0) + 1;
    }
    return map;
  }, [issues]);

  const activeFilePath = focusTarget?.file
    ? files.find(
        (f) =>
          f.path === focusTarget.file ||
          f.path.endsWith(`/${focusTarget.file}`) ||
          focusTarget.file.endsWith(`/${f.path}`)
      )?.path || selectedPath || files[0]?.path
    : selectedPath && files.some((f) => f.path === selectedPath)
      ? selectedPath
      : files[0]?.path || '';

  const activeFile = files.find((f) => f.path === activeFilePath) || null;

  if (!files.length) {
    return (
      <EmptyState
        icon={FileCode2}
        title="No diff content available"
        description={
          skippedFiles.length
            ? 'All files in this pull request were skipped (binary, deleted, or generated).'
            : 'Diff hunks appear here as soon as a review starts or when viewing a saved review.'
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {truncated && (
        <div
          className="flex items-start gap-2 px-3 py-2 rounded-control border text-[12px]"
          style={{
            backgroundColor: 'var(--mm-medium-soft)',
            borderColor: 'var(--mm-medium-border)',
            color: 'var(--mm-medium)',
          }}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            This diff was truncated to fit review limits. Additional lines or chunks were not analyzed.
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12px] text-ink-muted font-mono tabular-nums">
          {files.length} changed file{files.length !== 1 ? 's' : ''}
          {skippedFiles.length > 0 && ` · ${skippedFiles.length} skipped`}
        </div>
        <div
          className="inline-flex items-center p-0.5 rounded-control bg-elevated border border-hairline"
          role="group"
          aria-label="Diff layout mode"
        >
          <button
            type="button"
            onClick={() => setMode('unified')}
            className={cn(
              'inline-flex items-center gap-1 px-2 h-6 text-[11px] rounded-sm transition-colors cursor-pointer',
              mode === 'unified' ? 'bg-panel text-ink font-medium border border-hairline' : 'text-ink-muted hover:text-ink'
            )}
          >
            <Rows3 className="w-3 h-3" />
            Unified
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={cn(
              'hidden md:inline-flex items-center gap-1 px-2 h-6 text-[11px] rounded-sm transition-colors cursor-pointer',
              mode === 'split' ? 'bg-panel text-ink font-medium border border-hairline' : 'text-ink-muted hover:text-ink'
            )}
          >
            <Columns2 className="w-3 h-3" />
            Split
          </button>
        </div>
      </div>

      {/* File Rail + Active File Diff */}
      <div className="grid grid-cols-1 xl:grid-cols-[220px_minmax(0,1fr)] gap-3 items-start">
        <div className="border border-hairline rounded-panel bg-panel overflow-hidden">
          <div className="px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-ink-muted border-b border-hairline bg-elevated">
            Files
          </div>
          <ul className="max-h-56 xl:max-h-[520px] overflow-y-auto divide-y divide-hairline">
            {files.map((f) => {
              const active = f.path === activeFilePath;
              const fCount = issueCountByFile[f.path] || 0;
              return (
                <li key={f.path}>
                  <button
                    type="button"
                    onClick={() => setSelectedPath(f.path)}
                    className={cn(
                      'w-full px-3 py-2 text-left transition-colors cursor-pointer',
                      active ? 'bg-elevated text-ink' : 'text-ink-secondary hover:bg-hover'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] truncate">{f.path.split('/').pop()}</span>
                      {fCount > 0 && (
                        <span
                          className="px-1.5 py-px rounded-sm text-[10px] font-mono tabular-nums shrink-0 border"
                          style={{
                            color: 'var(--mm-high)',
                            backgroundColor: 'var(--mm-high-soft)',
                            borderColor: 'var(--mm-high-border)',
                          }}
                        >
                          {fCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5 text-[10px] font-mono text-ink-muted tabular-nums">
                      <span className="truncate">{f.path}</span>
                      <span className="shrink-0">
                        <span style={{ color: 'var(--mm-diff-add-text)' }}>+{f.additions}</span>{' '}
                        <span style={{ color: 'var(--mm-diff-del-text)' }}>−{f.deletions}</span>
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}

            {skippedFiles.map((sf, i) => (
              <li key={`skip-${sf.filePath}-${i}`} className="px-3 py-2 bg-subtle text-ink-disabled">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] truncate">
                    <FileX2 className="w-3 h-3 shrink-0" />
                    {sf.filePath.split('/').pop()}
                  </span>
                  <span className="text-[10px] uppercase font-mono shrink-0">{sf.reason}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0">
          {activeFile && (
            <FileDiffContent
              file={activeFile}
              mode={mode}
              highlightLine={focusTarget?.file && activeFile.path.endsWith(focusTarget.file.split('/').pop()) ? focusTarget.line : null}
              repo={repo}
              prNumber={prNumber}
            />
          )}
        </div>
      </div>
    </div>
  );
}
