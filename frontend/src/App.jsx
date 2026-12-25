import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import LandingPage from './pages/LandingPage';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const TeamHealth = lazy(() => import('./pages/TeamHealth'));
const ReviewHistory = lazy(() => import('./pages/ReviewHistory'));
const Repositories = lazy(() => import('./pages/Repositories'));
const NotFound = lazy(() => import('./pages/NotFound'));

function RouteLoader() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center">
      <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme}
      position="bottom-right"
      toastOptions={{
        style: {
          background: 'var(--mm-panel)',
          color: 'var(--mm-text)',
          border: '1px solid var(--mm-border-strong)',
          borderRadius: '6px',
          fontSize: '12px',
          fontFamily: '"Geist Variable", Geist, system-ui, sans-serif',
        },
      }}
    />
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <Suspense fallback={<RouteLoader />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/history" element={<ReviewHistory />} />
              <Route path="/team" element={<TeamHealth />} />
              <Route path="/repos" element={<Repositories />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          <ThemedToaster />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
