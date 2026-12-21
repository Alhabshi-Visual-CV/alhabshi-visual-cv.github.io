// Content gate for the deploy (C11). Items marked "confirm": true wait for Salem and are left out of production
// pages and PDFs. This fails the build when such an item is forced visible ("visible": true), and, given a built
// folder (node scripts/check_confirm.mjs dist), when a dev-only confirm marker leaked into a production page.
// It lists what is still waiting either way, so the hidden items are never forgotten.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const ci = process.env.GITHUB_ACTIONS === 'true'
const errors = []
const waiting = []

function walk(value, path) {
  if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`))
  else if (value && typeof value === 'object') {
    if (value.confirm === true) {
      const what = `${path}${value._check ? `: ${value._check}` : ''}`
      if (value.visible === true) errors.push(`${what} is marked "confirm" and "visible"`)
      else waiting.push(what)
    }
    for (const [key, child] of Object.entries(value)) if (!key.startsWith('_')) walk(child, `${path}.${key}`)
  }
}
const contentDir = resolve(root, 'content')
for (const file of readdirSync(contentDir).filter((f) => f.endsWith('.json'))) {
  walk(JSON.parse(readFileSync(join(contentDir, file), 'utf8')), file.replace(/\.json$/, ''))
}

const built = process.argv[2] && resolve(root, process.argv[2])
if (built) {
  const pages = (dir) => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? pages(full) : name.endsWith('.html') ? [full] : []
  })
  for (const page of pages(built)) {
    if (/\sdata-confirm[\s=>]/.test(readFileSync(page, 'utf8'))) errors.push(`${relative(root, page)} shows an unconfirmed item (data-confirm)`)
  }
}

if (waiting.length) {
  const line = `${waiting.length} item(s) wait for Salem's confirmation and are hidden in production:`
  console.log(ci ? `::notice title=Waiting for confirmation::${line} ${waiting.join(' · ')}` : `${line}\n  ${waiting.join('\n  ')}`)
}
if (errors.length) {
  for (const error of errors) console.error(ci ? `::error::${error}` : `error: ${error}`)
  process.exit(1)
}
console.log(built ? `check_confirm: content and ${relative(root, built)}/ are clean` : 'check_confirm: content is clean')
