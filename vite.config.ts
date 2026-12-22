import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { contentPages, fontPreloads, NOT_FOUND, PAGE_FILES } from './src/render/plugin.ts'
import { colorMixFallback } from './src/render/colormix.ts'

const root = fileURLToPath(new URL('.', import.meta.url))

// Older office computers (Salem, 21 December 2026): Chrome and Edge 109 are the last on Windows 7 and 8.1,
// Firefox 115 ESR the long-term release, Safari 15 the last on macOS Catalina. Scripts and styles are written
// down to these; colour mixes get plain fallbacks (colormix.ts).
const BROWSERS = ['chrome109', 'edge109', 'firefox115', 'safari15']

// Six static pages: Gate + Route, Brief and Record, in English and Arabic.
// Their text is rendered from /content at build time by the contentPages plugin.
export default defineConfig({
  appType: 'mpa',
  // '/' at the site's address (alhabshi-visual-cv.github.io); the deploy workflow sets BASE_PATH to /<repository>/
  // only if the site is ever published from a repository that is not <owner>.github.io (C11).
  base: process.env.BASE_PATH || '/',
  plugins: [contentPages(root), fontPreloads(root)],
  css: { postcss: { plugins: [colorMixFallback(resolve(root, 'src/styles/tokens.css'))] } },
  build: {
    target: BROWSERS,
    cssTarget: BROWSERS,
    // Responsive images (srcset) stay files: inlining the small size would put it in every page's HTML.
    assetsInlineLimit: (file) => (file.includes('/assets/processed/') ? false : undefined),
    rolldownOptions: {
      input: Object.fromEntries(
        [...PAGE_FILES, NOT_FOUND].map((file) => [file.replace(/\/?index\.html$/, '').replace('/', '-') || 'home', resolve(root, file)]),
      ),
    },
  },
})
