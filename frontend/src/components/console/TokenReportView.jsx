import { Coins } from 'lucide-react';
import Badge from '../shared/Badge';
import { EmptyState } from '../shared/Controls';

export default function TokenReportView({ tokenReport }) {
  if (!tokenReport) {
    return (
      <EmptyState
        icon={Coins}
        title="Token details unavailable"
        description="Token consumption and cost breakdowns are attached once a review completes."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="border border-hairline rounded-panel bg-panel p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-ink-muted">Execution cost</span>
            <Badge tone={tokenReport.estimated ? 'medium' : 'accent'}>
              {tokenReport.estimated ? 'Estimated' : 'API-reported'}
            </Badge>
          </div>
          <div className="text-[24px] font-semibold font-mono tabular-nums text-ink mt-1">
            {tokenReport.total?.cost || '$0.000000'}
          </div>
          <div className="text-[11px] font-mono text-ink-muted mt-0.5">
            Model: {tokenReport.model || 'unknown'}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6 text-right">
          <div>
            <div className="text-[11px] text-ink-muted">Input</div>
            <div className="text-[15px] font-mono tabular-nums text-ink">
              {(tokenReport.total?.input || 0).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-ink-muted">Output</div>
            <div className="text-[15px] font-mono tabular-nums text-ink">
              {(tokenReport.total?.output || 0).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-ink-muted">Total</div>
            <div className="text-[15px] font-mono tabular-nums text-ink">
              {(tokenReport.total?.grand || 0).toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {Array.isArray(tokenReport.chunks) && tokenReport.chunks.length > 0 && (
        <div className="border border-hairline rounded-panel overflow-hidden bg-panel">
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border-collapse">
              <thead>
                <tr className="bg-elevated border-b border-hairline text-[11px] text-ink-muted uppercase tracking-wider">
                  <th className="text-left px-3 py-2 font-medium">Chunk</th>
                  <th className="text-left px-3 py-2 font-medium">File</th>
                  <th className="text-right px-3 py-2 font-medium">Input</th>
                  <th className="text-right px-3 py-2 font-medium">Output</th>
                  <th className="text-right px-3 py-2 font-medium">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline font-mono tabular-nums">
                {tokenReport.summary && (tokenReport.summary.input > 0 || tokenReport.summary.output > 0) && (
                  <tr className="hover:bg-hover/40">
                    <td className="px-3 py-2 text-ink-muted">Summary</td>
                    <td className="px-3 py-2 text-ink-secondary">PR overview</td>
                    <td className="px-3 py-2 text-right text-ink">{tokenReport.summary.input.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-ink">{tokenReport.summary.output.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-ink">{tokenReport.summary.cost}</td>
                  </tr>
                )}
                {tokenReport.chunks.map((c) => (
                  <tr key={c.chunk} className="hover:bg-hover/40">
                    <td className="px-3 py-2 text-ink-muted">#{c.chunk}</td>
                    <td className="px-3 py-2 text-ink-secondary truncate max-w-[260px]">
                      {c.filePath || '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-ink">{(c.input || 0).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-ink">{(c.output || 0).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-ink">{c.cost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
