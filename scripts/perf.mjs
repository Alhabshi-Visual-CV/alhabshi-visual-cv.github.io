// Smoothness on an older office PC (C11, Salem: professors may open the site on old Windows computers).
// npm run perf [-- <cpu slowdown, default 4>]: serves the last build, opens it in headless Chrome at 1366 x 768 with
// Windows-style 125% scaling, no GPU (software drawing, a pessimistic stand-in for an old integrated GPU) and the CPU
// slowed down, then scrolls with mouse-wheel notches (100 px, three at a time, like a hand on a wheel) through the
// walk and through the Brief, and reports frame times: median, 95th percentile, share of frames slower than 50 ms
// (a visible stutter) and the longest blocking script task. It measures the page's own work (scripts, style, layout);
// drawing on the graphics card is not in these numbers, which is what lite mode (lite.ts) is for.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { findChrome, openChrome } from './chrome.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const RATE = Number(process.argv[2] ?? 4)
const chrome = findChrome()
if (!chrome) throw new Error('npm run perf: Google Chrome not found (set CHROME_PATH)')

const server = await preview({ root, logLevel: 'silent', preview: { port: 4183, strictPort: false, open: false } })
const base = server.resolvedUrls?.local[0] ?? 'http://localhost:4183/'
const profile = mkdtempSync(join(tmpdir(), 'ros-perf-'))
const cdp = await openChrome(chrome, profile)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const RECORDER = `(() => {
  const frames = []; let last = performance.now(); let longest = 0; let blocked = 0
  new PerformanceObserver((list) => { for (const e of list.getEntries()) { longest = Math.max(longest, e.duration); blocked += e.duration - 50 } }).observe({ type: 'longtask' })
  const loop = (t) => { frames.push(t - last); last = t; requestAnimationFrame(loop) }
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(loop) })
  window.__perf = () => { const f = frames.slice(2).sort((a, b) => a - b); const at = (q) => f[Math.min(f.length - 1, Math.floor(q * f.length))] || 0
    return { frames: f.length, median: at(0.5), p95: at(0.95), slow: f.filter((x) => x > 50).length / Math.max(1, f.length), longestTask: longest, blocked,
      y: Math.round(scrollY), walk: !!document.querySelector('.route.is-walk'), images: document.querySelectorAll('.route__world img').length } }
})()`

async function run(path, notches) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => cdp.send(method, params, sessionId)
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1.25, mobile: false })
  await send('Emulation.setCPUThrottlingRate', { rate: RATE })
  const loaded = cdp.once('Page.loadEventFired', sessionId)
  await send('Page.navigate', { url: new URL(path, base).href })
  await loaded
  await sleep(1500)
  await send('Runtime.evaluate', { expression: RECORDER })
  for (let i = 0; i < notches; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 683, y: 500, deltaX: 0, deltaY: 100 })
    await sleep(i % 3 === 2 ? 450 : 70)
  }
  await sleep(1500)
  const { result } = await send('Runtime.evaluate', { expression: 'window.__perf()', returnByValue: true })
  await cdp.send('Target.closeTarget', { targetId })
  return result.value
}

const fmt = (r) =>
  `median ${r.median.toFixed(1)} ms · p95 ${r.p95.toFixed(1)} ms · stutters ${(r.slow * 100).toFixed(1)}% · longest task ${Math.round(r.longestTask)} ms · ${r.frames} frames · scrolled to ${r.y}${r.walk ? `, walk on, ${r.images} images` : ''}`
try {
  console.log(`npm run perf: CPU ${RATE}x slower, 1366x768 at 125%, no GPU`)
  console.log(`  walk:  ${fmt(await run('./', 66))}`)
  console.log(`  brief: ${fmt(await run('brief/', 60))}`)
} finally {
  await cdp.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
// Closing the server can wait forever on a connection Chrome left open; ending the script closes it at once
process.exit(0)
