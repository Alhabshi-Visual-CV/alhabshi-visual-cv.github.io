// Headless Google Chrome over its DevTools protocol, shared by npm run pdf (the PDFs) and the share cards (og.mjs).
// No Playwright or Puppeteer: Node's own WebSocket talks to Chrome.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

/** Chrome: CHROME_PATH, else the usual install on macOS, Linux or Windows; null when there is none. */
export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean)
  for (const c of candidates) if (existsSync(c)) return c
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const found = spawnSync('which', [name], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim()) return found.stdout.trim()
  }
  return null
}

/** Starts headless Chrome and returns a small DevTools protocol client. */
export async function openChrome(executable, profile) {
  // On CI runners (Ubuntu 24.04) Chrome's sandbox cannot start; it only ever loads this site's own pages there
  const sandbox = process.env.CI ? ['--no-sandbox'] : []
  const proc = spawn(executable, ['--headless', '--disable-gpu', ...sandbox, '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const endpoint = await new Promise((done, fail) => {
    let log = ''
    const timer = setTimeout(() => fail(new Error(`Chrome did not start:\n${log}`)), 20_000)
    proc.stderr.on('data', (chunk) => {
      log += chunk
      const match = log.match(/DevTools listening on (ws:\/\/\S+)/)
      if (match) {
        clearTimeout(timer)
        done(match[1])
      }
    })
    proc.on('exit', (code) => fail(new Error(`Chrome exited (${code}):\n${log}`)))
  })
  const socket = new WebSocket(endpoint)
  await new Promise((done, fail) => {
    socket.onopen = done
    socket.onerror = fail
  })
  let next = 0
  const pending = new Map()
  const listeners = new Set()
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) fail(new Error(message.error.message))
      else done(message.result)
    } else listeners.forEach((listen) => listen(message))
  }
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      next += 1
      pending.set(next, { done, fail })
      socket.send(JSON.stringify({ id: next, method, params, sessionId }))
    })
  const once = (method, sessionId) =>
    new Promise((done) => {
      const listen = (message) => {
        if (message.method === method && message.sessionId === sessionId) {
          listeners.delete(listen)
          done(message.params)
        }
      }
      listeners.add(listen)
    })
  /** Closes Chrome and waits until it has gone, so its profile folder can be removed. */
  const close = () =>
    new Promise((done) => {
      proc.once('exit', done)
      socket.close()
      proc.kill()
      setTimeout(done, 5000)
    })
  /** Calls listen for every event of this method (any session); returns a function that stops listening. */
  const on = (method, listen) => {
    const wrapped = (message) => message.method === method && listen(message.params)
    listeners.add(wrapped)
    return () => listeners.delete(wrapped)
  }
  return { send, once, on, close }
}
