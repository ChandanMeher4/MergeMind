import { useEffect, useRef } from 'react';

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function useKeyboardShortcuts({ onOpenPalette, onNavigate, onEscape }) {
  const chordRef = useRef({ key: null, ts: 0 });

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenPalette?.();
        return;
      }

      if (e.key === 'Escape') {
        onEscape?.();
        return;
      }

      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      const key = e.key.toLowerCase();
      const now = Date.now();

      if (chordRef.current.key === 'g' && now - chordRef.current.ts < 1200) {
        chordRef.current = { key: null, ts: 0 };
        if (key === 'd') { e.preventDefault(); onNavigate?.('/dashboard'); }
        if (key === 'h') { e.preventDefault(); onNavigate?.('/history'); }
        if (key === 't') { e.preventDefault(); onNavigate?.('/team'); }
        if (key === 'r') { e.preventDefault(); onNavigate?.('/repos'); }
        return;
      }

      if (key === 'g') {
        chordRef.current = { key: 'g', ts: now };
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onOpenPalette, onNavigate, onEscape]);
}
