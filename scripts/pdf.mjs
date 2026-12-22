// npm run pdf (C07): prints The Record and The Brief from the production build (dist/) to
//   public/Salem_Alhabshi_Academic_CV.pdf and public/Salem_Alhabshi_Statement_of_Purpose.pdf
// with Google Chrome in headless mode, driven through its DevTools protocol: real, selectable text, working links
// and a tagged PDF with an outline, print.css for the layout.
// It runs at the end of npm run build and copies the PDFs into dist/. Entries marked "confirm" are not in the PDFs,
// because the production pages leave them out.
// Chrome: CHROME_PATH, else the usual install on macOS, Linux or Windows. Without Chrome it keeps the PDFs already
// in public/ and says so (exit code 0), unless PDF_REQUIRED=1.
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import { findChrome, openChrome } from './chrome.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = resolve(root, 'dist')
const PDFS = [
  { path: 'record/', file: 'Salem_Alhabshi_Academic_CV.pdf' },
  { path: 'brief/', file: 'Salem_Alhabshi_Statement_of_Purpose.pdf' },
]
/** Longest wait for one page to load and print. */
const TIMEOUT = 60_000

/** Loads a page in print media with reduced motion, waits for its fonts, and returns the PDF. */
async function printPage(cdp, url) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => cdp.send(method, params, sessionId)
  await send('Page.enable')
  await send('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  const loaded = cdp.once('Page.loadEventFired', sessionId)
  await send('Page.navigate', { url })
  await loaded
  await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))', awaitPromise: true })
  const { data } = await send('Page.printToPDF', {
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: false,
    generateTaggedPDF: process.env.PDF_TAGGED === "1",
    generateDocumentOutline: true,
  })
  await cdp.send('Target.closeTarget', { targetId })
  return Buffer.from(data, 'base64')
}

/** The timer is cleared when the page is done: left running, it kept the script (and the build) waiting out the minute. */
const withTimeout = (promise, what) => {
  let timer
  const late = new Promise((_, fail) => {
    timer = setTimeout(() => fail(new Error(`${what} took longer than ${TIMEOUT / 1000} s`)), TIMEOUT)
  })
  return Promise.race([promise, late]).finally(() => clearTimeout(timer))
}

const chrome = findChrome()
if (!chrome) {
  const message = 'npm run pdf: Google Chrome not found (set CHROME_PATH). The PDFs already in public/ are kept.'
  if (process.env.PDF_REQUIRED === '1') throw new Error(message)
  console.warn(message)
  process.exit(0)
}
if (!existsSync(join(dist, 'record', 'index.html'))) {
  console.log('npm run pdf: no build yet, building first.')
  await build({ root, logLevel: 'warn' })
}

const isNew = PDFS.some(({ file }) => !existsSync(resolve(root, 'public', file)))
const server = await preview({ root, logLevel: 'silent', preview: { port: 4179, strictPort: false, open: false } })
const base = server.resolvedUrls?.local[0] ?? 'http://localhost:4179/'
const profile = mkdtempSync(join(tmpdir(), 'ros-pdf-'))
const cdp = await openChrome(chrome, profile)
try {
  for (const { path, file } of PDFS) {
    const pdf = await withTimeout(printPage(cdp, new URL(path, base).href), `Printing ${path}`)
    writeFileSync(resolve(root, 'public', file), pdf)
    console.log(`npm run pdf: public/${file} (${Math.round(pdf.length / 1024)} KB)`)
  }
} finally {
  await cdp.close()
  await server.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}

if (isNew) {
  // The pages link to a PDF only once it exists: build again so the links are in dist/.
  console.log('npm run pdf: first PDFs, building again so the pages link to them.')
  await build({ root, logLevel: 'warn' })
} else {
  for (const { file } of PDFS) copyFileSync(resolve(root, 'public', file), join(dist, file))
}
