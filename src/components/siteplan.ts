// Site Plan (build prompt C05): the painted map in the top bar's dialog, on every page.
//
// The markup (templates.ts renderSitePlan) is a map image with one link per cue on its clearing, plus the Brief and
// the Record on the map edge. This module adds:
//   - "You are here" on the current cue (the walk reports it with route:here; the Brief and Record pages mark their own
//     entry), and a gold stamp on every cue visited (route:cue, kept in localStorage for C09's badge stamps),
//   - pan and zoom: drag, pinch, the wheel, the + and - buttons, and focus (Tab) brings a landmark into view,
//   - on phones the map opens zoomed to the screen's height and centred on where the visitor is.
// Opening, closing, Escape and the focus trap come from the native modal dialog (topbar.ts opens it).
// Motion is transform and opacity only; with reduced motion the map moves without easing.

import { WALK_MEDIA } from '../render/media.ts'
import { markVisited, visitedCues } from './visited.ts'

const MIN_COMFORT = 720 // below this width the whole map is too small to read, so it opens zoomed in
const MAX_WIDTH = 1800 // zooming stops when the map is this wide (px), about where the painting stays sharp

export function initSitePlan(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-siteplan]')
  const viewport = dialog?.querySelector<HTMLElement>('[data-viewport]')
  const map = dialog?.querySelector<HTMLElement>('[data-map]')
  const here = dialog?.querySelector<HTMLElement>('[data-here]')
  if (!dialog || !viewport || !map || !here) return

  const spots = new Map([...map.querySelectorAll<HTMLElement>('[data-spot]')].map((el) => [el.dataset.spot!, el]))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  // ---------- where the visitor is, and where they have been
  const visited = visitedCues()
  let current: string | null = null

  const showVisited = () => {
    for (const [id, el] of spots) {
      const stamp = el.querySelector<HTMLElement>('[data-visited]')
      if (stamp) stamp.hidden = !visited.has(id)
    }
  }
  const setHere = (id: string | null) => {
    current = id
    const spot = id ? spots.get(id) : undefined
    for (const [key, el] of spots) {
      const link = el.querySelector('a')
      if (key === id) link?.setAttribute('aria-current', 'location')
      else link?.removeAttribute('aria-current')
    }
    here.hidden = !spot
    if (!spot) return
    // The pin goes under a landmark; for the two edge entries it sits beside them
    const page = !spot.classList.contains('siteplan__spot')
    here.style.setProperty('--x', spot.style.getPropertyValue('--x'))
    here.style.setProperty('--y', page ? String(Number(spot.style.getPropertyValue('--y')) + 5) : spot.style.getPropertyValue('--y'))
    here.style.setProperty('--d', page ? '0' : spot.style.getPropertyValue('--d'))
    here.classList.toggle('siteplan__here--page', page)
  }
  const visit = (id: string) => {
    if (visited.has(id)) return
    visited.add(id)
    markVisited(id)
    showVisited()
  }

  const page = document.body.dataset.page
  if (page === 'brief' || page === 'record') setHere(page)
  else {
    setHere('00')
    visit('00')
  }
  showVisited()

  // The walk reports where the visitor is (route.ts); without the walk (reduced motion, short screens) the cue stack
  // is a plain page, so the cue most in view counts.
  document.addEventListener('route:here', (event) => setHere((event as CustomEvent<{ id: string }>).detail.id))
  document.addEventListener('route:cue', (event) => visit((event as CustomEvent<{ id: string }>).detail.id))
  const route = document.querySelector('.route')
  const walk = matchMedia(WALK_MEDIA)
  if (route) {
    const watched = [...document.querySelectorAll<HTMLElement>('[data-gate], .cues > .cue')]
    // The top bar's cue label follows too (the walk sets it itself); labels come from the walk's data
    const cueLabel = document.getElementById('cue-label')
    let labels: { id: string; label: string }[] = []
    try {
      labels = (JSON.parse(document.getElementById('route-data')?.textContent ?? '{}') as { cues?: typeof labels }).cues ?? []
    } catch {
      /* no data: the label keeps the Gate */
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (walk.matches || route.classList.contains('is-walk')) return
        for (const entry of entries) {
          const id = entry.target.id.replace('cue-', '')
          if (!entry.isIntersecting || !id) continue
          setHere(id)
          visit(id)
          const label = labels.find((cue) => cue.id === id)?.label
          if (cueLabel && label && cueLabel.innerHTML !== label) cueLabel.innerHTML = label
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )
    watched.forEach((el) => io.observe(el))
  }

  // ---------- pan and zoom
  let base = 1 // map width in px at zoom 1
  let minS = 1
  let maxS = 2
  let s = 1
  let tx = 0
  let ty = 0
  let vw = 1
  let vh = 1

  const zoomButtons = {
    in: dialog.querySelector<HTMLButtonElement>('[data-zoom="in"]'),
    out: dialog.querySelector<HTMLButtonElement>('[data-zoom="out"]'),
    fit: dialog.querySelector<HTMLButtonElement>('[data-zoom="fit"]'),
  }

  const clampView = () => {
    s = Math.min(maxS, Math.max(minS, s))
    const w = base * s
    const h = (base / 1.5) * s
    tx = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, tx))
    ty = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, ty))
  }
  const apply = (ease = false) => {
    clampView()
    map.classList.toggle('is-easing', ease && !reduced.matches)
    map.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`
    if (zoomButtons.in) zoomButtons.in.disabled = s >= maxS - 0.001
    if (zoomButtons.out) zoomButtons.out.disabled = s <= minS + 0.001
    if (zoomButtons.fit) zoomButtons.fit.disabled = s <= minS + 0.001
  }
  /** Zoom to scale `next`, keeping the point (px, py) of the viewport still. */
  const zoomAt = (next: number, px: number, py: number, ease = false) => {
    const mx = (px - tx) / s
    const my = (py - ty) / s
    s = Math.min(maxS, Math.max(minS, next))
    tx = px - mx * s
    ty = py - my * s
    apply(ease)
  }
  /** Centre the view on a spot (in map percent). */
  const centreOn = (id: string | null) => {
    const spot = id ? spots.get(id) : undefined
    if (!spot) return
    const x = (Number(spot.style.getPropertyValue('--x')) / 100) * base * s
    const y = (Number(spot.style.getPropertyValue('--y')) / 100) * (base / 1.5) * s
    tx = vw / 2 - x
    ty = vh / 2 - y
  }

  const layout = () => {
    vw = viewport.clientWidth || 1
    vh = viewport.clientHeight || 1
    const contain = Math.min(vw, vh * 1.5)
    // Large screens: the whole map at zoom 1. Small ones: the map at the screen's height (or wider), and "fit" zooms out.
    base = contain >= MIN_COMFORT ? contain : Math.min(Math.max(vh * 1.5, vw), 1400)
    minS = contain / base
    maxS = Math.max(1.5, MAX_WIDTH / base)
    map.style.inlineSize = `${base}px`
  }

  const open = () => {
    layout()
    s = 1
    tx = (vw - base) / 2
    ty = (vh - base / 1.5) / 2
    if (minS < 1) centreOn(current)
    apply()
  }
  dialog.addEventListener('siteplan:open', open)
  new ResizeObserver(() => {
    if (!dialog.open) return
    const wasFit = s <= minS + 0.001
    layout()
    if (wasFit) s = minS
    apply()
  }).observe(viewport)

  // Buttons
  const centre = () => [vw / 2, vh / 2] as const
  zoomButtons.in?.addEventListener('click', () => zoomAt(s * 1.5, ...centre(), true))
  zoomButtons.out?.addEventListener('click', () => zoomAt(s / 1.5, ...centre(), true))
  zoomButtons.fit?.addEventListener('click', () => {
    s = minS
    apply(true)
  })

  // Wheel and trackpad pinch (ctrlKey) zoom around the pointer
  viewport.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const r = viewport.getBoundingClientRect()
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015))
      zoomAt(s * factor, event.clientX - r.left, event.clientY - r.top)
    },
    { passive: false },
  )

  // Drag to pan, two fingers to pinch. A drag of more than a few pixels is not a click on a landmark.
  const pointers = new Map<number, { x: number; y: number }>()
  let start: { tx: number; ty: number; s: number; x: number; y: number; dist: number } | null = null
  let dragged = false

  const gesture = () => {
    const pts = [...pointers.values()]
    const x = pts.reduce((sum, p) => sum + p.x, 0) / pts.length
    const y = pts.reduce((sum, p) => sum + p.y, 0) / pts.length
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0
    return { x, y, dist }
  }
  const begin = () => {
    const g = gesture()
    start = { tx, ty, s, ...g }
  }

  viewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    const r = viewport.getBoundingClientRect()
    pointers.set(event.pointerId, { x: event.clientX - r.left, y: event.clientY - r.top })
    if (pointers.size === 1) dragged = false
    begin()
  })
  viewport.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId) || !start) return
    const r = viewport.getBoundingClientRect()
    pointers.set(event.pointerId, { x: event.clientX - r.left, y: event.clientY - r.top })
    const g = gesture()
    if (!dragged && Math.hypot(g.x - start.x, g.y - start.y) < 6 && pointers.size < 2) return
    if (!dragged) {
      dragged = true
      viewport.classList.add('is-dragging')
      viewport.setPointerCapture(event.pointerId)
    }
    if (pointers.size > 1 && start.dist > 0) {
      // Pinch: the map point under the fingers' midpoint stays under it
      const next = Math.min(maxS, Math.max(minS, (start.s * g.dist) / start.dist))
      const mx = (start.x - start.tx) / start.s
      const my = (start.y - start.ty) / start.s
      s = next
      tx = g.x - mx * s
      ty = g.y - my * s
    } else {
      tx = start.tx + g.x - start.x
      ty = start.ty + g.y - start.y
    }
    apply()
  })
  const end = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return
    if (pointers.size) begin()
    else {
      start = null
      viewport.classList.remove('is-dragging')
    }
  }
  viewport.addEventListener('pointerup', end)
  viewport.addEventListener('pointercancel', end)
  viewport.addEventListener(
    'click',
    (event) => {
      if (!dragged) return
      dragged = false
      event.preventDefault()
      event.stopPropagation()
    },
    true,
  )
  viewport.addEventListener('dragstart', (event) => event.preventDefault())

  // Tab: bring the focused landmark into view
  map.addEventListener('focusin', (event) => {
    const el = (event.target as Element).closest<HTMLElement>('[data-spot]')
    if (!el) return
    const r = el.getBoundingClientRect()
    const v = viewport.getBoundingClientRect()
    const margin = 48
    let dx = 0
    let dy = 0
    if (r.left < v.left + margin) dx = v.left + margin - r.left
    else if (r.right > v.right - margin) dx = v.right - margin - r.right
    if (r.top < v.top + margin * 1.5) dy = v.top + margin * 1.5 - r.top
    else if (r.bottom > v.bottom - margin) dy = v.bottom - margin - r.bottom
    if (!dx && !dy) return
    viewport.scrollTop = 0 // the browser may have scrolled the clipped viewport to the focus; the transform does it
    viewport.scrollLeft = 0
    tx += dx
    ty += dy
    apply(true)
  })
}
