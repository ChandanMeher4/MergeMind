import { Component } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import Button from './shared/Button';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="bg-panel border border-hairline rounded-panel p-6 max-w-md w-full space-y-4">
          <div className="flex items-center gap-2.5 text-critical">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h1 className="text-[16px] font-semibold text-ink">Interface error</h1>
          </div>
          <p className="text-[13px] text-ink-muted leading-relaxed">
            {this.state.errorMessage}
          </p>
          <Button variant="primary" onClick={() => window.location.reload()}>
            <RefreshCw className="w-3.5 h-3.5" />
            Reload workspace
          </Button>
        </div>
      </div>
    );
  }
}
