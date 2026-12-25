import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { BrainCircuit, Github, CodeSquare, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GITHUB_REPO_URL } from '../config/env';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { token, user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = (path) =>
    `text-sm font-medium transition-colors hover:text-primary-hover ${
      location.pathname === path ? 'text-primary-hover' : 'text-text/80'
    }`;

  return (
    <nav className="fixed w-full z-50 top-0 pt-4 px-4 md:px-10 pointer-events-none">
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-7xl mx-auto pointer-events-auto"
      >
        <div className="glass-panel rounded-full px-5 py-2.5 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 group" onClick={() => setMobileOpen(false)}>
            <div className="p-2 rounded-xl bg-white/5 border border-white/10 group-hover:bg-primary/20 group-hover:border-primary/50 transition-all duration-300">
              <BrainCircuit className="w-5 h-5 text-primary" />
            </div>
            <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white to-white/70 bg-clip-text text-transparent">
              MergeMind
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-5">
            <Link to="/team" className={navLinkClass('/team')}>
              Team Health
            </Link>
            <Link to="/history" className={navLinkClass('/history')}>
              Review History
            </Link>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="text-text-muted hover:text-white transition-colors"
              aria-label="MergeMind on GitHub"
            >
              <Github className="w-5 h-5" />
            </a>
            <Link to="/dashboard">
              <button className="flex items-center gap-2 bg-text text-background hover:bg-white px-4 py-2 rounded-full text-sm font-semibold transition-all hover:scale-105 active:scale-95">
                <CodeSquare className="w-4 h-4" />
                {token ? 'Console' : 'Launch App'}
              </button>
            </Link>
            {token && (
              <div className="flex items-center gap-2.5 pl-1 border-l border-white/10">
                {user?.avatar_url && (
                  <img
                    src={user.avatar_url}
                    alt={user.username || 'User'}
                    className="w-7 h-7 rounded-full border border-white/20"
                  />
                )}
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-full bg-white/5 border border-white/10 text-text/70 hover:bg-danger/15 hover:border-danger/50 hover:text-danger transition-all"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="md:hidden p-2 rounded-full bg-white/5 border border-white/10 text-text"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="md:hidden mt-2 glass-panel rounded-2xl p-4 flex flex-col gap-3"
            >
              <Link to="/dashboard" className={navLinkClass('/dashboard')} onClick={() => setMobileOpen(false)}>
                Review Console
              </Link>
              <Link to="/team" className={navLinkClass('/team')} onClick={() => setMobileOpen(false)}>
                Team Health
              </Link>
              <Link to="/history" className={navLinkClass('/history')} onClick={() => setMobileOpen(false)}>
                Review History
              </Link>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-text-muted hover:text-white flex items-center gap-2"
              >
                <Github className="w-4 h-4" />
                GitHub
              </a>
              {token && (
                <button
                  onClick={handleLogout}
                  className="text-sm text-danger hover:text-red-300 flex items-center gap-2 pt-2 border-t border-white/10 text-left"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out {user?.username ? `(${user.username})` : ''}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </nav>
  );
}
