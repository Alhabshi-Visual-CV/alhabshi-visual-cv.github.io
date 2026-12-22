// Lighthouse for every page in both languages (C10): `npm run lighthouse -- <label>`.
// Serves dist/ with vite preview, scores each page as a mid range phone (Lighthouse's default mobile run: Moto G
// class device, slow 4G) and writes reports/lighthouse-<label>.md (a table) and .json (the numbers).
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import lighthouse from 'lighthouse'
import * as chromeLauncher from 'chrome-launcher'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const label = process.argv[2] ?? 'latest'
const PORT = 4181
const PAGES = ['/', '/brief/', '/record/', '/ar/', '/ar/brief/', '/ar/record/']

// LIGHTHOUSE_URL=https://…/ scores the live site instead of the last build (C12)
const live = process.env.LIGHTHOUSE_URL?.replace(/\/$/, '')
const base = live ?? `http://localhost:${PORT}`
let stop = () => {}
if (!live) {
  if (!existsSync(join(root, 'dist/index.html'))) {
    console.error('npm run lighthouse: build first (npm run build)')
    process.exit(1)
  }
  const server = spawn(join(root, 'node_modules/.bin/vite'), ['preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' })
  stop = () => server.kill()
  process.on('exit', stop)
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/`)).ok) break
    } catch {
      await new Promise((r) => setTimeout(r, 200))
    }
  }
}

const chrome = await chromeLauncher.launch({
  chromePath: process.env.CHROME_PATH || (existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined),
  chromeFlags: ['--headless=new', '--no-first-run'],
})
const rows = []
try {
  for (const page of PAGES) {
    const result = await lighthouse(`${base}${page}`, { port: chrome.port, output: 'json', logLevel: 'error' })
    // A page that did not load scores 0 everywhere: say why instead of writing it down as a result
    const failed = result.lhr.runtimeError
    if (failed) throw new Error(`${page}: ${failed.code} ${failed.message}`)
    const { categories, audits } = result.lhr
    const score = (id) => Math.round((categories[id]?.score ?? 0) * 100)
    const row = {
      page,
      performance: score('performance'),
      accessibility: score('accessibility'),
      bestPractices: score('best-practices'),
      seo: score('seo'),
      lcp: audits['largest-contentful-paint'].displayValue,
      cls: audits['cumulative-layout-shift'].displayValue,
      tbt: audits['total-blocking-time'].displayValue,
      bytes: Math.round((audits['total-byte-weight'].numericValue ?? 0) / 1024),
      failing: Object.values(result.lhr.audits)
        .filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'notApplicable' && a.scoreDisplayMode !== 'manual')
        .map((a) => a.id),
    }
    rows.push(row)
    console.log(`${page}: P ${row.performance} · A ${row.accessibility} · BP ${row.bestPractices} · SEO ${row.seo} · LCP ${row.lcp} · CLS ${row.cls} · ${row.bytes} KB`)
  }
} finally {
  await chrome.kill()
  stop()
}

mkdirSync(join(root, 'reports'), { recursive: true })
writeFileSync(join(root, `reports/lighthouse-${label}.json`), JSON.stringify(rows, null, 2) + '\n')
const table = [
  `# Lighthouse, ${label} (${new Date().toISOString().slice(0, 10)}, ${live ?? 'local build'}, mobile: simulated mid range phone on slow 4G)`,
  '',
  '| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | Transfer |',
  '|---|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.page} | ${r.performance} | ${r.accessibility} | ${r.bestPractices} | ${r.seo} | ${r.lcp} | ${r.cls} | ${r.bytes} KB |`),
  '',
  '## Audits under 90',
  '',
  ...rows.map((r) => `- ${r.page}: ${r.failing.join(', ') || 'none'}`),
  '',
]
writeFileSync(join(root, `reports/lighthouse-${label}.md`), table.join('\n'))
console.log(`npm run lighthouse: reports/lighthouse-${label}.md`)
process.exit(0)
