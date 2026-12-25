import { useState, useRef, useEffect } from 'react';
import { Settings2, Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import Badge from '../shared/Badge';
import { WEBHOOK_URL } from '../../config/env';
import { copyToClipboard } from '../../utils/formatters';

export default function WebhookPopover({ autoReview, repoFullName }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleCopy = async () => {
    await copyToClipboard(autoReview.url || WEBHOOK_URL);
    setCopied(true);
    toast.success('Webhook URL copied');
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center justify-center w-8 h-8 rounded-control bg-elevated border border-hairline text-ink-muted hover:text-ink hover:border-strong transition-colors cursor-pointer"
        title="Webhook details & instructions"
        aria-label="Webhook details"
      >
        <Settings2 className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-30 w-80 rounded-panel bg-panel border border-strong shadow-2xl p-4 space-y-3 text-[12px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ink">Webhook setup</span>
            <Badge tone={autoReview.enabled ? 'accent' : 'neutral'}>
              {autoReview.enabled ? 'Active' : 'Inactive'}
            </Badge>
          </div>

          {repoFullName && (
            <div className="font-mono text-[11px] text-ink-muted truncate">{repoFullName}</div>
          )}

          <div className="space-y-1">
            <div className="text-[11px] text-ink-muted">Endpoint URL</div>
            <div className="flex items-center gap-1.5 bg-elevated border border-hairline rounded-control px-2.5 py-1.5">
              <span className="font-mono text-[11px] text-ink truncate flex-1">
                {autoReview.url || WEBHOOK_URL}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-ink-muted hover:text-ink cursor-pointer shrink-0"
                aria-label="Copy webhook URL"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] text-ink-muted">Subscribed events</div>
            <div className="flex gap-1.5 flex-wrap">
              <Badge>pull_request</Badge>
              <Badge>issue_comment</Badge>
            </div>
          </div>

          <div className="text-[11px] text-ink-muted space-y-1 pt-2 border-t border-hairline leading-relaxed">
            <p>
              Server secret:{' '}
              <span className={autoReview.serverSecretReady ? 'text-accent' : 'text-medium'}>
                {autoReview.serverSecretReady === false ? 'Not configured' : 'Configured'}
              </span>
            </p>
            <p>Draft PRs are skipped automatically until marked ready for review.</p>
            <p>
              Comment <code className="font-mono text-ink">@mergemind review</code> on any PR to re-run (collaborators/owners only).
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
