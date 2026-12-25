import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const TeamHealth = lazy(() => import('./pages/TeamHealth'));
const ReviewHistory = lazy(() => import('./pages/ReviewHistory'));
const NotFound = lazy(() => import('./pages/NotFound'));

function RouteLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center pt-28">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <div className="min-h-screen flex flex-col relative">
          <div className="min-h-screen bg-background text-foreground bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/10 via-background to-background relative z-10 w-full flex flex-col">
            <Navbar />
            <main className="flex-1 flex flex-col">
              <Suspense fallback={<RouteLoader />}>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/team" element={<TeamHealth />} />
                  <Route path="/history" element={<ReviewHistory />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </main>
          </div>

          {/* Ambient background */}
          <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-background">
            <div className="absolute -top-[40%] -left-[10%] w-[70%] h-[70%] rounded-full bg-primary/20 blur-[130px] opacity-60 mix-blend-screen" />
            <div className="absolute top-[20%] -right-[20%] w-[60%] h-[60%] rounded-full bg-indigo-500/10 blur-[120px] opacity-50 mix-blend-screen" />
            <div className="absolute -bottom-[30%] left-[20%] w-[80%] h-[60%] rounded-full bg-purple-500/10 blur-[150px] opacity-40 mix-blend-screen" />
          </div>
        </div>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
