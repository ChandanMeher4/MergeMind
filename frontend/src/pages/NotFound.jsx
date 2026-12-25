import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center px-6 pt-24">
      <div className="glass-panel rounded-3xl p-10 max-w-md w-full text-center space-y-4">
        <p className="text-6xl font-extrabold text-primary">404</p>
        <h1 className="text-2xl font-bold text-white">Page not found</h1>
        <p className="text-sm text-text-muted">
          The route you requested does not exist on MergeMind.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white font-medium transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back Home
        </Link>
      </div>
    </div>
  );
}
