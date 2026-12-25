let highlighterPromise = null;
const loadedLangs = new Set();

const LANG_IMPORTERS = {
  javascript: () => import('shiki/langs/javascript.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  bash: () => import('shiki/langs/bash.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
};

async function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [
        { createHighlighterCore },
        { createJavaScriptRegexEngine },
        darkTheme,
        lightTheme,
      ] = await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
        import('shiki/themes/github-dark-default.mjs'),
        import('shiki/themes/github-light-default.mjs'),
      ]);

      return createHighlighterCore({
        themes: [darkTheme.default, lightTheme.default],
        langs: [],
        engine: createJavaScriptRegexEngine(),
      });
    })();
  }
  return highlighterPromise;
}

/**
 * Lazily highlights an array of code lines using Shiki's pure-JS engine
 * (no WASM required — preserves strict script-src 'self' CSP).
 * Returns an array of token lists per line: Array<Array<{ content, color }>>.
 */
export async function tokenizeLines(lines = [], lang = 'text', resolvedTheme = 'dark') {
  if (!lines.length || !LANG_IMPORTERS[lang]) {
    return null;
  }

  try {
    const highlighter = await getHighlighter();
    if (!loadedLangs.has(lang)) {
      const mod = await LANG_IMPORTERS[lang]();
      await highlighter.loadLanguage(mod.default);
      loadedLangs.add(lang);
    }

    const theme = resolvedTheme === 'light' ? 'github-light-default' : 'github-dark-default';
    const result = highlighter.codeToTokens(lines.join('\n'), {
      lang,
      theme,
    });
    return result.tokens || null;
  } catch {
    return null;
  }
}
