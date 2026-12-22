// Share cards (C10): Open Graph and Twitter images, one per page and language, 1200 x 630.
// The picture is v17 (its left side is empty sky, kept for a title); the words are drawn in code with the site's
// own fonts by headless Chrome, so no text is baked into the generated art. Words come from /content:
// the page's eyebrow and title, then the badge lines. Runs at the end of npm run build (after the PDFs) and writes
// public/og/<lang>-<page>.jpg and the same files into dist/og/.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { findChrome, openChrome } from './chrome.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const W = 1200
const H = 630
const read = (file) => JSON.parse(readFileSync(resolve(root, file), 'utf8'))
const i18n = read('content/i18n.json')
const profile = read('content/profile.json')
const PICTURE = resolve(root, 'assets/processed/web/v17_og_image-1734.webp')

/** The brief's subtitle: the first plain line after "# BRIEF.md". */
const briefSubtitle = (lang) =>
  readFileSync(resolve(root, `content/brief.${lang}.md`), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith('#'))

/** What each card says: eyebrow, title, then two lines. */
function card(lang, page) {
  const t = i18n[lang]
  const name = profile.name[lang]
  const { role, focus } = profile.badge
  if (page === 'route') return { eyebrow: t.runOfShow, title: name, lines: [role[lang], focus[lang]] }
  if (page === 'brief') return { eyebrow: '# BRIEF.md', title: t.brief.title, lines: [name, briefSubtitle(lang)] }
  return { eyebrow: t.pages.record.cue, title: t.pages.record.title.split(' · ')[0], lines: [name, role[lang]] }
}

const font = (family, file, weight, style = 'normal') =>
  `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};src:url('${pathToFileURL(resolve(root, 'node_modules', file)).href}') format('woff2')}`

const FONTS = [
  font('Fraunces', '@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2', '100 900'),
  font('IBM Plex Sans', '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2', 400),
  font('IBM Plex Mono', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', 500),
  font('IBM Plex Sans Arabic', '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2', 400),
  font('IBM Plex Sans Arabic', '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-500-normal.woff2', 500),
  font('Reem Kufi', '@fontsource-variable/reem-kufi/files/reem-kufi-arabic-wght-normal.woff2', '400 700'),
  font('Reem Kufi', '@fontsource-variable/reem-kufi/files/reem-kufi-latin-wght-normal.woff2', '400 700'),
].join('\n')

const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function html(lang, page) {
  const { eyebrow, title, lines } = card(lang, page)
  const ar = lang === 'ar'
  return `<!doctype html><html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}"><meta charset="utf-8"><style>
${FONTS}
*{margin:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#14213D}
img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:70% 50%}
.veil{position:absolute;inset:0;background:linear-gradient(to right,rgb(20 33 61/.5),rgb(20 33 61/.15) 55%,transparent 70%)}
.text{position:absolute;left:76px;top:0;bottom:0;width:590px;display:flex;flex-direction:column;justify-content:center;gap:18px;color:#FFF4D6;
  font-family:${ar ? "'IBM Plex Sans Arabic','IBM Plex Sans'" : "'IBM Plex Sans'"},sans-serif}
.eyebrow{font-family:'IBM Plex Mono',monospace;font-weight:500;font-size:22px;letter-spacing:.12em;color:#F4A28C}
${ar ? '.eyebrow{letter-spacing:0;font-family:\'IBM Plex Sans Arabic\',\'IBM Plex Mono\',sans-serif;font-size:26px}' : ''}
h1{font-family:${ar ? "'Reem Kufi'" : "'Fraunces'"},serif;font-weight:600;font-size:${ar ? 76 : 80}px;line-height:1.08;font-variation-settings:'SOFT' 50;text-wrap:balance}
.rule{width:72px;height:4px;border-radius:2px;background:#C9A227}
p.line{font-size:${ar ? 28 : 27}px;line-height:1.4;text-wrap:balance;opacity:.95}
p.line + p.line{font-size:${ar ? 24 : 23}px;opacity:.82}
</style><body><img src="${pathToFileURL(PICTURE).href}" alt=""><div class="veil"></div>
<div class="text"><p class="eyebrow">${eyebrow.startsWith('#') ? `<bdi dir="ltr">${esc(eyebrow)}</bdi>` : esc(eyebrow)}</p><h1>${esc(title)}</h1><div class="rule"></div>${lines
    .filter(Boolean)
    .map((line) => `<p class="line">${esc(line)}</p>`)
    .join('')}</div></body></html>`
}

const chrome = findChrome()
if (!chrome) {
  const message = 'og: Google Chrome not found (set CHROME_PATH). The share cards already in public/og are kept.'
  if (process.env.PDF_REQUIRED === '1') throw new Error(message)
  console.warn(message)
  process.exit(0)
}
const out = resolve(root, 'public/og')
mkdirSync(out, { recursive: true })
const work = mkdtempSync(join(tmpdir(), 'ros-og-'))
const cdp = await openChrome(chrome, join(work, 'profile'))
try {
  for (const lang of ['en', 'ar']) {
    for (const page of ['route', 'brief', 'record']) {
      const file = join(work, `${lang}-${page}.html`)
      writeFileSync(file, html(lang, page))
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
      const send = (method, params) => cdp.send(method, params, sessionId)
      await send('Page.enable')
      await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
      const loaded = cdp.once('Page.loadEventFired', sessionId)
      await send('Page.navigate', { url: pathToFileURL(file).href })
      await loaded
      await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))', awaitPromise: true })
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } })
      await cdp.send('Target.closeTarget', { targetId })
      const name = `${lang}-${page}.jpg`
      writeFileSync(join(out, name), Buffer.from(data, 'base64'))
      if (existsSync(resolve(root, 'dist'))) {
        mkdirSync(resolve(root, 'dist/og'), { recursive: true })
        copyFileSync(join(out, name), resolve(root, 'dist/og', name))
      }
      console.log(`og: public/og/${name} (${Math.round(Buffer.from(data, 'base64').length / 1024)} KB)`)
    }
  }
} finally {
  await cdp.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
