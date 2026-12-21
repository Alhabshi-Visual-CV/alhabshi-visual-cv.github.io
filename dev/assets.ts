// Dev-only QA page for the asset pipeline (build prompt C01). Not part of the site build.
import cuesFile from '../content/cues.json'

interface WebFile {
  w: number
  h: number
  src: string
  bytes: number
}

interface AssetEntry {
  name: string
  kind: string
  source: string
  chroma: string | null
  width: number
  height: number
  baseline: number | null
  anchor: { x: number; y: number }
  displayWidth: number
  master: string | null
  files: { webp: WebFile[]; avif: WebFile[] }
  removedPct: number
  flagged: boolean
  notes: string[]
}

type Manifest = { generated: string; assets: Record<string, AssetEntry> }

const skies = Object.entries(cuesFile.skyPresets).map(([time, sky]) => ({
  label: `${time} ${sky.name}`,
  background: `linear-gradient(${sky.top}, ${sky.mid}, ${sky.horizon})`,
}))
const backgrounds = [{ label: 'checker', background: '' }, ...skies, { label: 'cream', background: '#FFF4D6' }]

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

function pick(files: WebFile[], minWidth: number): WebFile {
  return files.find((f) => f.w >= minWidth) ?? files[files.length - 1]
}

function img(src: string, alt: string): HTMLImageElement {
  const el = document.createElement('img')
  el.src = src
  el.alt = alt
  el.loading = 'lazy'
  el.decoding = 'async'
  return el
}

async function main() {
  const response = await fetch('/assets/processed/manifest.json', { cache: 'no-store' })
  if (!response.ok) {
    $('summary').textContent = 'No manifest yet. Run npm run assets.'
    return
  }
  const manifest = (await response.json()) as Manifest
  const entries = Object.entries(manifest.assets)

  const kinds = [...new Set(entries.map(([, a]) => a.kind))]
  for (const kind of kinds) $('kind').append(new Option(kind, kind))

  renderAlignment(entries.filter(([, a]) => a.kind === 'character'))

  const render = () => {
    const kind = $<HTMLSelectElement>('kind').value
    const flaggedOnly = $<HTMLInputElement>('flagged').checked
    const shown = entries.filter(([, a]) => (!kind || a.kind === kind) && (!flaggedOnly || a.flagged))
    const flagged = entries.filter(([, a]) => a.flagged).length
    $('summary').textContent = `${shown.length} of ${entries.length} assets · ${flagged} flagged · generated ${manifest.generated}`
    $('grid').replaceChildren(...shown.map(([id, a]) => card(id, a)))
  }
  $('kind').addEventListener('change', render)
  $('flagged').addEventListener('change', render)
  render()
}

function card(id: string, a: AssetEntry): HTMLElement {
  const el = document.createElement('article')
  el.className = `qa-card${a.flagged ? ' is-flagged' : ''}`
  const kb = Math.round(a.files.webp.reduce((sum, f) => sum + f.bytes, 0) / 1024)
  const widths = a.files.webp.map((f) => f.w).join(', ')
  el.innerHTML = `
    <h3>${a.name}</h3>
    <p class="qa-meta mono">${id} · ${a.kind} · ${a.chroma ?? 'scene'} · ${a.width}×${a.height}<br />
      removed ${a.removedPct}% · widths ${widths} · webp ${kb} KB${a.baseline !== null ? ` · baseline ${a.baseline}` : ''}<br />
      ${a.notes.join('; ')}</p>`

  const main = document.createElement('div')
  const big = pick(a.files.webp, 480)
  if (a.kind === 'ground') {
    // Three tiles side by side to show the seam
    main.className = 'qa-main qa-main--tile checker'
    main.style.backgroundImage = `url(${big.src})`
    main.style.backgroundColor = '#fff'
    main.setAttribute('role', 'img')
    main.setAttribute('aria-label', `${a.name}, tiled`)
  } else {
    main.className = `qa-main${a.kind === 'scene' ? '' : ' checker'}`
    main.append(img(big.src, a.name))
  }
  main.addEventListener('click', () => openZoom(id, a))
  el.append(main)

  if (a.kind !== 'scene') {
    const row = document.createElement('div')
    row.className = 'qa-skies'
    const small = pick(a.files.webp, 160)
    for (const sky of skies) {
      const tile = document.createElement('div')
      tile.className = 'qa-sky'
      tile.style.background = sky.background
      tile.title = sky.label
      tile.append(img(small.src, ''))
      row.append(tile)
    }
    el.append(row)
  }
  return el
}

function openZoom(id: string, a: AssetEntry) {
  const dialog = $<HTMLDialogElement>('zoom')
  const body = $('zoom-body')
  const image = $<HTMLImageElement>('zoom-img')
  $('zoom-title').textContent = `${a.name} (${id}) · full resolution`
  image.src = a.master ?? a.files.webp[a.files.webp.length - 1].src
  image.alt = a.name
  const setBg = (background: string) => {
    body.className = `qa-zoom-body${background ? '' : ' checker'}`
    body.style.background = background
  }
  $('zoom-bgs').replaceChildren(
    ...backgrounds.map((b) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = b.label
      button.addEventListener('click', () => setBg(b.background))
      return button
    }),
  )
  setBg('')
  dialog.showModal()
}

function renderAlignment(characters: [string, AssetEntry][]) {
  if (!characters.length) return
  const [, first] = characters[0]
  const headNote = first.notes.find((n) => n.startsWith('head '))
  const head = headNote ? Number(headNote.split(' ')[1]) : 0
  const ratio = first.width / first.height

  const lines = () => {
    const base = document.createElement('div')
    base.className = 'qa-line qa-line--base'
    base.style.top = `${(first.baseline ?? 1) * 100}%`
    const top = document.createElement('div')
    top.className = 'qa-line qa-line--head'
    top.style.top = `${head * 100}%`
    const axis = document.createElement('div')
    axis.className = 'qa-line qa-line--axis'
    return [base, top, axis]
  }

  for (const stageId of ['stage', 'overlay']) {
    $(stageId).style.width = `${520 * ratio}px`
  }

  const images = characters.map(([, a]) => img(pick(a.files.webp, 400).src, a.name))
  images.forEach((el, i) => (el.style.opacity = i === 0 ? '1' : '0'))
  $('stage').append(...images, ...lines())

  const overlay = characters.map(([, a]) => {
    const el = img(pick(a.files.webp, 400).src, '')
    el.style.opacity = String(1 / Math.min(characters.length, 4))
    return el
  })
  $('overlay').append(...overlay, ...lines())

  let index = 0
  let timer = 0
  const show = (i: number) => {
    images.forEach((el, j) => (el.style.opacity = j === i ? '1' : '0'))
    $('pose-name').textContent = `${characters[i][1].name} (${characters[i][0]})`
  }
  show(0)
  $('play').addEventListener('click', () => {
    if (timer) {
      clearInterval(timer)
      timer = 0
      $('play').textContent = 'Play'
      return
    }
    $('play').textContent = 'Pause'
    timer = window.setInterval(() => show((index = (index + 1) % images.length)), 700)
  })
}

main()
