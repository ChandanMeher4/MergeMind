import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Button from '../components/shared/Button';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center px-6">
      <div className="bg-panel border border-hairline rounded-panel p-8 max-w-sm w-full space-y-4 text-center">
        <p className="font-mono text-[32px] font-semibold text-ink-muted tabular-nums">404</p>
        <h1 className="text-[18px] font-semibold text-ink">Page not found</h1>
        <p className="text-[13px] text-ink-muted">
          The requested route does not exist in MergeMind.
        </p>
        <div className="pt-1">
          <Link to="/">
            <Button variant="secondary">
              <ArrowLeft className="w-3.5 h-3.5" />
              Back home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
