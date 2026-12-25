/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--mm-canvas)",
        panel: "var(--mm-panel)",
        elevated: "var(--mm-elevated)",
        hover: "var(--mm-hover)",
        subtle: "var(--mm-subtle)",
        hairline: "var(--mm-border)",
        strong: "var(--mm-border-strong)",
        ink: "var(--mm-text)",
        "ink-secondary": "var(--mm-text-secondary)",
        "ink-muted": "var(--mm-text-muted)",
        "ink-disabled": "var(--mm-text-disabled)",
        accent: "var(--mm-accent)",
        "accent-hover": "var(--mm-accent-hover)",
        "accent-fg": "var(--mm-accent-fg)",
        "accent-soft": "var(--mm-accent-soft)",
        critical: "var(--mm-critical)",
        high: "var(--mm-high)",
        medium: "var(--mm-medium)",
        low: "var(--mm-low)",
        suggestion: "var(--mm-suggestion)",
      },
      fontFamily: {
        sans: ['"Geist Variable"', 'Geist', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        sm: "4px",
        control: "6px",
        panel: "8px",
      },
    },
  },
  plugins: [],
};
