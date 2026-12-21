import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { contentPages, fontPreloads, PAGE_FILES } from './src/render/plugin.ts'

const root = fileURLToPath(new URL('.', import.meta.url))

// Six static pages: Gate + Route, Brief and Record, in English and Arabic.
// Their text is rendered from /content at build time by the contentPages plugin.
export default defineConfig({
  appType: 'mpa',
  // '/' on the site's own domain; the deploy workflow sets BASE_PATH=/run-of-show/ for the GitHub Pages address
  // (alhabshi-portfolio.github.io/run-of-show/) until the domain is connected (C11).
  base: process.env.BASE_PATH || '/',
  plugins: [contentPages(root), fontPreloads(root)],
  build: {
    // Responsive images (srcset) stay files: inlining the small size would put it in every page's HTML.
    assetsInlineLimit: (file) => (file.includes('/assets/processed/') ? false : undefined),
    rolldownOptions: {
      input: Object.fromEntries(
        PAGE_FILES.map((file) => [file.replace(/\/?index\.html$/, '').replace('/', '-') || 'home', resolve(root, file)]),
      ),
    },
  },
})
