// CUE 01 to CUE 08, The Route (build prompt C03): the horizontal walk.
//
// The page ships the cue stack, which is the layout without JavaScript, with reduced motion and in print.
// When motion is allowed and the screen is tall enough, this module pins a stage over the Route and turns
// vertical scroll (also drag, swipe and the arrow keys) into a walk through one painted world, back to front:
//   sky (crossfaded presets, sun, moon, stars, clouds) · far props · landmarks · full scene panels ·
//   ground strips · the character · foreground props
// The cue cards become the captions. Everything moves by transform or opacity only.
// Arabic mirrors the whole world with one scaleX(-1) (route.css): the images flip and the walk runs right to left,
// while the captions, which live outside the world, are not mirrored.
//
// Position is counted in cue units: c = 0 stands at CUE 01, c = 7 at CUE 08.
// Events: "route:cue" (detail.id) when the walk stops at a cue (visited stamps), "route:here" (detail.id, the Gate
// included) whenever the cue in the top bar changes (the Site Plan's "You are here").
// The small interaction at each cue (C04) lives in extras.ts, which gets a view of the walk from here.

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { WALK_MEDIA } from '../render/media.ts'
import { createExtras } from './extras.ts'

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin)
ScrollTrigger.config({ ignoreMobileResize: true })

type Files = [number, string][]
interface Asset {
  w: number
  h: number
  base: number | null
  webp: Files
  avif: Files
}
interface CueData {
  id: string
  time: string
  sky: string
  scene: string | null
  ground: string | null
  pose: string
  outfit: string | null
  label: string
  /** The cue's interaction (C04), and the poses CUE 08 moves through. */
  extra: string | null
  poses?: string[]
}
interface Sky {
  top: string
  mid: string
  horizon: string
  glow?: string
  sun?: number
  moon?: number
  stars?: number
}
interface RouteData {
  cues: CueData[]
  sky: Record<string, Sky>
  assets: Record<string, Asset>
}

// Built URLs of the processed images the walk may load (hashed in production, plain paths in dev).
const URLS = import.meta.glob(['/assets/processed/web/v0[2-9]_*', '/assets/processed/web/v1[0-3]_*'], {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const url = (src: string) => URLS[src] ?? src

// ---- tuning (layout shares are of the stage width W or height H)
const SEGMENT = 0.85 // scroll per cue, in viewport heights
const CHAR_X = 0.3 // the character stands here (0.7 in Arabic, through the mirror)
const GROUND_Y = 0.88 // ground line of the landmark cues: the far edge of the grass, sand or paving
const STAND = 0.04 // the character stands this far onto that ground, in front of it, and not on its edge
const SINK = 0.012 // buildings and trees stand behind that edge, their bases a little below it, so no sky shows under them
const SPEED = { clouds: 0.06, far: 0.55, fore: 1.45 }
const IDLE = 'v02_pose_idle'
const WALK = ['v02_pose_walk_a', 'v02_pose_walk_b']

/** Where each painting meets the floor, and which part of a wide panel faces the visitor at its stop. */
/** glow: where a scene's lights sit, each as [centre x, centre y, width, height] of the painting; the "2034" easter
 *  egg (egg.ts) fades them in. */
type Rect = [number, number, number, number]
const SCENES: Record<string, { foot?: number; floor?: number; focus?: number; focusTall?: number; glow?: Rect[] }> = {
  v04_jeddah_house: { foot: 0.76 },
  v07_conference_stage: { floor: 0.77, focus: 0.52 },
  v08_stadium_night: { floor: 0.9, focus: 0.55, focusTall: 0.8 }, // upright phones look at the gates (CUE 05 crowd)
  v09_research_desk: { floor: 0.9, focus: 0.42 },
  v10_gainesville_oak: { floor: 0.9, focus: 0.58 },
  // The stadium on the horizon, and its light on the water (which shows below the caption on wide screens)
  v11_redsea_horizon: { floor: 0.92, focus: 0.55, glow: [[0.757, 0.535, 0.34, 0.3], [0.757, 0.71, 0.13, 0.3]] },
}

/** Far props: [asset, cue position, height, the cue they belong to]. They drift slower, smaller and softer. */
const FAR: [string, number, number, number][] = [
  ['v12_01', -0.2, 0.36, 0],
  ['v12_06', 0.3, 0.15, 0],
  ['v12_02', 0.62, 0.22, 0],
  ['v12_03', 1.05, 0.3, 1],
  ['v12_03', 1.42, 0.22, 1],
  ['v12_04', 1.82, 0.4, 2],
  ['v12_07', 2.15, 0.15, 2],
  ['v12_04', 2.42, 0.32, 2],
]

/** Foreground props: [asset, cue position, height]. They pass in front of the character between stops. */
const FORE: [string, number, number][] = [
  ['v12_08', 0.5, 0.52],
  ['v12_06', 1.52, 0.2],
  ['v12_07', 2.5, 0.24],
  ['v12_10', 3.5, 0.36],
  ['v12_09', 4.48, 0.2],
]

/** Captions sit at the top of the stage, or at the bottom where the top of the painting matters (the poster screen). */
const CAPTION_LOW = new Set(['04'])
/** On wide screens this caption is a low, wide card in the sky, so that the stadium on the horizon stays in view. */
const CAPTION_WIDE = new Set(['08'])

export function initRoute(route: HTMLElement): void {
  const source = document.getElementById('route-data')
  if (!source?.textContent) return
  const data = JSON.parse(source.textContent) as RouteData
  const query = matchMedia(WALK_MEDIA)
  let walk: { destroy(): void } | null = null
  let printing = false
  const sync = () => {
    const want = query.matches && !printing
    if (want && !walk) walk = createWalk(route, data)
    else if (!want && walk) {
      walk.destroy()
      walk = null
    }
  }
  query.addEventListener('change', sync)
  addEventListener('beforeprint', () => {
    printing = true
    sync()
  })
  addEventListener('afterprint', () => {
    printing = false
    sync()
  })
  sync()
}

function createWalk(route: HTMLElement, data: RouteData): { destroy(): void } {
  const ac = new AbortController()
  const on = { signal: ac.signal }
  const rtl = document.documentElement.dir === 'rtl'
  const gateCue = data.cues[0]
  const stops = data.cues.slice(1)
  const last = stops.length - 1
  const list = route.querySelector<HTMLElement>('.cues')!
  const cards = [...list.querySelectorAll<HTMLElement>(':scope > .cue')]
  const timeline = route.querySelector<HTMLElement>('[data-timeline]')!
  const fill = timeline.querySelector<HTMLElement>('[data-timeline-fill]')!
  const ticks = [...timeline.querySelectorAll<HTMLAnchorElement>('[data-go]')]
  const hint = route.querySelector<HTMLElement>('[data-route-hint]')!
  const drawer = route.querySelector<HTMLDialogElement>('[data-drawer]')!
  const cueLabel = document.getElementById('cue-label')
  const asset = (id: string | null | undefined) => (id ? data.assets[id] : undefined)

  // ---------- stage and world
  const el = (cls: string, tag = 'div') => {
    const node = document.createElement(tag)
    node.className = cls
    return node
  }
  const stage = el('route__stage')
  const world = el('route__world')
  world.setAttribute('aria-hidden', 'true')
  const sky = el('sky')
  const clouds = el('layer layer--clouds')
  const far = el('layer layer--far')
  const near = el('layer layer--near')
  const panels = el('panels')
  const character = el('character')
  const body = el('character__body')
  const shadow = el('character__shadow') // on the ground of CUE 01 to 03; the painted scenes have their own light
  character.append(shadow, body)
  const ground = el('layer layer--ground')
  const fore = el('layer layer--fore')
  world.append(sky, clouds, far, near, panels, ground, character, fore)

  // The timeline, captions and hint move into the stage; comments keep their places for destroy().
  const moved = [timeline, list, hint].map((node) => {
    const mark = document.createComment('route')
    node.replaceWith(mark)
    return { node, mark }
  })
  stage.append(world, timeline, list, hint)
  // After the Route's heading (hidden but read), so the cue headings follow it in order
  const head = route.querySelector('.route__head')
  if (head) head.after(stage)
  else route.prepend(stage)
  route.classList.add('is-walk')
  timeline.hidden = false
  hint.hidden = false
  cards.forEach((card, k) => {
    card.classList.toggle('cue--low', CAPTION_LOW.has(stops[k].id))
    card.classList.toggle('cue--wide', CAPTION_WIDE.has(stops[k].id))
  })

  // ---------- sky: one gradient per time of day, crossfaded; 18:00 sits between the afternoon and the floodlights
  const hours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60
  const keys = stops.map((cue, k) => ({ c: k, sky: data.sky[cue.sky], t: hours(cue.time) }))
  const golden = data.sky['18:00']
  const after = keys.findIndex((key) => key.t > 18)
  if (golden && after > 0) keys.splice(after, 0, { c: (keys[after - 1].c + keys[after].c) / 2, sky: golden, t: 18 })
  const skyLayers = keys.map((key) => {
    const layer = el('sky__layer')
    layer.style.background = `linear-gradient(to bottom, ${key.sky.top}, ${key.sky.mid} 58%, ${key.sky.horizon})`
    return layer
  })
  const glow = el('sky__glow')
  const stars = el('sky__stars')
  stars.innerHTML = starField()
  const sun = el('sky__sun')
  const moon = el('sky__moon')
  sky.append(...skyLayers, glow, stars, sun, moon)
  for (let i = 0; i < 7; i++) {
    const cloud = el('cloud')
    cloud.innerHTML = CLOUD_SVG
    clouds.append(cloud)
  }

  // ---------- pictures: built on demand, removed again when far away
  const sizes = (px: number) => `${Math.max(1, Math.round(px))}px`
  const makePicture = (a: Asset, displayWidth: number) => {
    const picture = document.createElement('picture')
    const avif = document.createElement('source')
    avif.type = 'image/avif'
    avif.srcset = a.avif.map(([w, src]) => `${url(src)} ${w}w`).join(', ')
    avif.sizes = sizes(displayWidth)
    const img = document.createElement('img')
    img.srcset = a.webp.map(([w, src]) => `${url(src)} ${w}w`).join(', ')
    img.sizes = sizes(displayWidth)
    img.src = url(a.webp[a.webp.length - 1][1])
    img.alt = ''
    // Intrinsic size, so the browser knows the shape before the file arrives (CSS sets the real size)
    img.width = a.w
    img.height = a.h
    img.decoding = 'async'
    img.draggable = false
    img.addEventListener('load', () => picture.classList.add('is-loaded'), { once: true })
    picture.append(avif, img)
    return picture
  }

  interface Item {
    k: number // nearest cue, for loading
    scene: boolean // scenes keep only three loaded at once
    box: HTMLElement
    a: Asset
    width: number
    load(): void
    unload(): void
    place(): void
  }
  const items: Item[] = []
  const addItem = (parent: HTMLElement, cls: string, a: Asset, k: number, scene: boolean, place: (item: Item) => void) => {
    const box = el(cls)
    parent.append(box)
    const item: Item = {
      k,
      scene,
      box,
      a,
      width: 0,
      load() {
        if (!box.querySelector('picture, img')) box.prepend(makePicture(a, item.width))
      },
      unload() {
        box.querySelector('picture, img')?.remove()
      },
      place: () => place(item),
    }
    items.push(item)
    return item
  }
  const setBox = (box: HTMLElement, left: number, top: number, width: number, height: number) => {
    box.style.left = `${left}px`
    box.style.top = `${top}px`
    box.style.width = `${width}px`
    box.style.height = `${height}px`
  }

  let W = 1
  let H = 1
  let charH = 1
  let charW = 1
  // Where the feet stand at each cue, and how large the character is there: on upright phones both make room for the
  // caption above (measure()), elsewhere the feet follow the painted floor at full size
  let feet = stops.map(() => 0)
  let scale = stops.map(() => 1)
  let present = stops.map(() => 1) // 0 where the smallest phones leave no room for him
  let portrait = false
  let extras: ReturnType<typeof createExtras> | null = null
  const poseOverride = new Map<number, string>()

  // Props on the far and fore layers, positioned so they line up with the character at cue position `at`
  const prop = (layer: HTMLElement, cls: string, speed: number, baseY: () => number) => ([id, at, height, cue]: [string, number, number, number?]) => {
    const a = asset(id)
    if (!a) return
    addItem(layer, cls, a, cue ?? Math.max(0, Math.min(last, Math.round(at))), false, (item) => {
      const h = height * H
      item.width = (h * a.w) / a.h
      setBox(item.box, (at * speed + CHAR_X) * W - item.width / 2, baseY() - (a.base ?? 1) * h, item.width, h)
    })
  }
  const farStart = items.length
  FAR.forEach(prop(far, 'prop prop--far', SPEED.far, () => (GROUND_Y + SINK) * H))
  const farItems = items.slice(farStart)
  FORE.forEach(prop(fore, 'prop prop--fore', SPEED.fore, () => H * 1.02))

  // Landmarks stand just ahead of the character; full panels cover the stage and crossfade at their cue
  const panelList: { k: number; item: Item; tune: (typeof SCENES)[string]; height: number; shift: number }[] = []
  stops.forEach((cue, k) => {
    const a = asset(cue.scene)
    if (!a || !cue.scene) return
    const tune = SCENES[cue.scene] ?? {}
    if (a.base !== null) {
      addItem(near, 'landmark', a, k, true, (item) => {
        let h = Math.min(0.62 * H, (1.1 * W * a.h) / a.w)
        if (tune.foot) h /= tune.foot / (a.base ?? 1) // the painted footing sinks below the ground line
        item.width = (h * a.w) / a.h
        const foot = tune.foot ?? a.base ?? 1
        setBox(item.box, (k + CHAR_X + 0.27) * W - item.width / 2, (GROUND_Y + SINK) * H - foot * h, item.width, h)
      })
    } else {
      const entry = { k, tune, height: 0, shift: 0, item: undefined as unknown as Item }
      entry.item = addItem(panels, 'panel', a, k, true, (item) => {
        item.width = Math.max(W, (H * a.w) / a.h)
        entry.height = (item.width * a.h) / a.w
        setBox(item.box, 0, (H - entry.height) / 2, item.width, entry.height)
      })
      panelList.push(entry)
    }
    tune.glow?.forEach(([x, y, w, h], n) => {
      const glow = el(`scene-glow scene-glow--${n + 1}`)
      glow.setAttribute('aria-hidden', 'true')
      Object.assign(glow.style, { left: `${(x - w / 2) * 100}%`, top: `${(y - h / 2) * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` })
      items[items.length - 1].box.append(glow)
    })
  })

  // Ground strips under the landmark cues, overlapping softly at the midpoints
  stops.forEach((cue, k) => {
    const a = asset(cue.ground)
    if (!a || !cue.ground) return
    const box = el('ground-strip')
    ground.append(box)
    const firstStrip = !ground.querySelector('.ground-strip:not(:last-child)')
    const lastStrip = !stops.slice(k + 1).some((next) => next.ground)
    if (firstStrip) box.classList.add('ground-strip--first')
    if (lastStrip) box.classList.add('ground-strip--last')
    const item: Item = {
      k,
      scene: false,
      box,
      a,
      width: 0,
      load() {
        if (box.style.backgroundImage) return
        const need = item.width * devicePixelRatio
        const file = a.webp.find(([w]) => w >= need) ?? a.webp[a.webp.length - 1]
        box.style.backgroundImage = `url("${url(file[1])}")`
      },
      unload() {},
      place() {
        const h = (H * (1 - GROUND_Y)) / (1 - (a.base ?? 0)) + 2
        item.width = (h * a.w) / a.h // one tile
        // Each region fills the whole screen at its own stop and hands over at the screen edge
        const overlap = 0.06 * W
        const from = firstStrip ? -2 * W : k * W - overlap
        const to = lastStrip ? (k + 3) * W : (k + 1) * W + overlap
        setBox(box, from, GROUND_Y * H - (a.base ?? 0) * h, to - from, h)
        box.style.setProperty('--fade', `${overlap}px`)
      },
    }
    items.push(item)
  })

  // ---------- the character: every frame shares one canvas and baseline, so swapping never jumps
  const frames = new Map<string, HTMLPictureElement>()
  const ref = asset(IDLE)
  const frame = (id: string) => {
    let picture = frames.get(id)
    const a = asset(id)
    if (!picture && a) {
      picture = makePicture(a, charW)
      picture.querySelector('img')?.addEventListener('load', () => (shownFrame = ''), { once: true })
      body.append(picture)
      frames.set(id, picture)
    }
    return picture
  }
  // An outfit wins over the cue's pose: in Saudi Arabia (CUE 01 and 08) Salem wears the thobe, which has only a standing
  // and a walking frame, so the camera and horizon poses give way to it (Salem, 21 December 2026).
  const outfitAt = (k: number) => {
    const cue = stops[k]
    return cue?.outfit && asset(`v03_${cue.outfit}_01`) ? cue.outfit : null
  }
  const framesFor = (k: number) => {
    const outfit = outfitAt(k)
    return outfit ? [`v03_${outfit}_01`, `v03_${outfit}_02`] : [stops[k].pose]
  }

  // Feet follow each scene's floor: the conference stage is higher than the street
  const floorOf = (k: number) => {
    const panel = panelList.find((p) => p.k === k)
    if (!panel?.tune.floor) return (GROUND_Y + STAND) * H
    return (H - panel.height) / 2 + panel.tune.floor * panel.height
  }

  /** Upright phones: the caption, and the interaction under it, fill the upper part of the stage. The character stands
   *  whole below them: a little lower on the floor first, then smaller where that is not enough. */
  const measure = () => {
    stops.forEach((_, k) => {
      feet[k] = floorOf(k)
      scale[k] = present[k] = 1
      if (!portrait) return
      let bottom = 0
      cards[k].querySelectorAll<HTMLElement>('.cue__card, .cue__extra').forEach((node) => {
        if (node.offsetHeight) bottom = Math.max(bottom, node.offsetTop + node.offsetHeight)
      })
      bottom += 0.012 * H
      feet[k] = Math.max(feet[k], Math.min(0.975 * H, bottom + charH))
      const room = (feet[k] - bottom) / charH
      scale[k] = clamp(room, 0.4, 1)
      present[k] = room < 0.36 ? 0 : 1
    })
  }
  /** The character's box at rest at cue k, before the Arabic mirror. */
  const characterAt = (k: number) => {
    const w = charW * scale[k]
    const h = charH * scale[k]
    return { x: CHAR_X * W - w / 2, y: feet[k] - (ref?.base ?? 1) * h, w, h }
  }

  // ---------- layout (on every ScrollTrigger refresh)
  const layout = () => {
    W = stage.clientWidth || innerWidth
    H = stage.clientHeight || innerHeight
    portrait = matchMedia('(max-aspect-ratio: 4 / 5)').matches // as in route.css
    charH = Math.round(H * (portrait ? 0.32 : 0.42))
    charW = ref ? (charH * ref.w) / ref.h : charH * 0.62
    setBox(character, CHAR_X * W - charW / 2, GROUND_Y * H - (ref?.base ?? 1) * charH, charW, charH)
    character.style.transformOrigin = `50% ${(ref?.base ?? 1) * 100}%`
    shadow.style.top = `${(ref?.base ?? 1) * 100}%`
    for (const picture of frames.values()) picture.querySelectorAll('source, img').forEach((node) => ((node as HTMLImageElement).sizes = sizes(charW)))
    clouds.querySelectorAll<HTMLElement>('.cloud').forEach((cloud, i) => {
      const w = (0.16 + (i % 3) * 0.06) * Math.max(W, 700)
      setBox(cloud, (i * 0.37 + (i % 2) * 0.11) * W, (0.06 + ((i * 7) % 5) * 0.045) * H, w, w * 0.4)
    })
    items.forEach((item) => item.place())
    measure()
    lastLoadCue = -9
    render(true)
    extras?.layout()
    cards.forEach(markCut)
  }

  // ---------- loading: nothing until the visitor starts walking, then a window of one cue either side
  let armed = false
  let lastLoadCue = -9
  const arm = () => {
    if (armed) return
    armed = true
    ;[IDLE, ...WALK].forEach(frame)
    loadAround(Math.round(current), true)
  }
  const loadAround = (k: number, force = false) => {
    if (!armed || (k === lastLoadCue && !force)) return
    lastLoadCue = k
    for (const item of items) {
      const near = Math.abs(item.k - k) <= 1
      if (near) item.load()
      else if (item.scene) item.unload()
    }
    for (const j of [k - 1, k, k + 1]) if (stops[j]) [...framesFor(j), ...((!outfitAt(j) && stops[j].poses) || [])].forEach(frame)
  }
  // The first real move starts loading. Not any scroll event: setting up the page (ScrollTrigger, right to left
  // layout) can fire one at the top, and the Gate must not pull in the walk's images (C10, 1.5 MB budget).
  const onFirstScroll = () => {
    if (scrollY < 2) return
    removeEventListener('scroll', onFirstScroll)
    arm()
  }
  addEventListener('scroll', onFirstScroll, { ...on, passive: true })

  // ---------- render loop: smooth the scroll position, then move every layer
  let target = 0
  let current = 0
  let dist = 0 // walked distance in px, drives the step cadence
  let lastMove = -1
  let face = 1
  let shownFrame = ''
  let active = -2 // caption on show
  let arrived = -1
  let labelCue = -1
  let behindPanel = false
  const opacity = new WeakMap<HTMLElement, number>()
  const fade = (node: HTMLElement, value: number) => {
    const v = Math.round(value * 1000) / 1000
    if (opacity.get(node) === v) return
    opacity.set(node, v)
    node.style.opacity = String(v)
    node.classList.toggle('is-off', v === 0)
  }
  const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
  const smooth = (e0: number, e1: number, x: number) => {
    const t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)
  }

  function paintSky(c: number) {
    let i = 0
    while (i < keys.length - 2 && c > keys[i + 1].c) i++
    const a = keys[i]
    const b = keys[i + 1] ?? a
    const f = b === a ? 0 : clamp((c - a.c) / (b.c - a.c))
    skyLayers.forEach((layer, j) => fade(layer, j === i ? 1 : j === i + 1 ? f : 0))
    const mixed = (key: 'sun' | 'moon') => {
      const va = a.sky[key]
      const vb = b.sky[key]
      return {
        on: (va === undefined ? 0 : 1 - f) + (vb === undefined ? 0 : f),
        at: va !== undefined && vb !== undefined ? va + (vb - va) * f : (va ?? vb ?? 0),
      }
    }
    const s = mixed('sun')
    fade(sun, s.on)
    sun.style.transform = `translate3d(${(0.06 + 0.88 * s.at) * W}px, ${(0.62 - 0.5 * Math.sin(Math.PI * s.at)) * H}px, 0)`
    const m = mixed('moon')
    fade(moon, m.on)
    moon.style.transform = `translate3d(${(0.12 + 0.76 * m.at) * W}px, ${(0.5 - 0.36 * Math.sin(Math.PI * m.at)) * H}px, 0)`
    const starsOn = (a.sky.stars ?? 0) * (1 - f) + (b.sky.stars ?? 0) * f
    fade(stars, starsOn)
    fade(glow, (a.sky.glow ? 1 - f : 0) + (b.sky.glow ? f : 0))
    fade(clouds, 0.9 * (1 - starsOn))
  }

  function render(force = false) {
    const c = current
    const x = c * W
    const move = (node: HTMLElement, px: number) => (node.style.transform = `translate3d(${-px}px, 0, 0)`)
    move(clouds, x * SPEED.clouds)
    move(far, x * SPEED.far)
    move(near, x)
    move(ground, x)
    move(fore, x * SPEED.fore)

    // Panels: each fades in over the one before it, and pans a little while the character passes
    let cover = 0
    for (const p of panelList) {
      const on = smooth(p.k - 0.65, p.k - 0.35, c)
      if (p === panelList[0]) cover = on
      fade(p.item.box, on)
      const excess = p.item.width - W
      const pan = Math.min(excess * 0.45, 0.35 * W)
      const focus = (portrait ? p.tune.focusTall : undefined) ?? p.tune.focus ?? 0.5
      const centre = clamp(W / 2 - focus * p.item.width, -excess, 0)
      const shift = clamp(centre - clamp(c - p.k, -1, 1) * pan, -excess, 0)
      p.shift = shift
      p.item.box.style.transform = `translate3d(${shift}px, 0, 0)`
    }
    // Behind a full panel nothing else needs painting
    const hidden = cover >= 0.999
    if (hidden !== behindPanel) {
      behindPanel = hidden
      for (const node of [sky, clouds, far, near]) node.style.visibility = hidden ? 'hidden' : ''
    }
    fade(ground, 1 - cover)
    fade(shadow, 1 - cover)
    if (!hidden) paintSky(c)

    // Far props drift slowly, so they would show at the neighbouring stops too: they haze in near their own place
    for (const item of farItems) fade(item.box, 0.88 * (1 - smooth(0.55, 0.95, Math.abs(c - item.k))))

    // Timeline: the Gate is tick 0, CUE 01 is tick 1
    fill.style.transform = `scaleX(${(c + 1) / (stops.length)})`

    const k = Math.round(c)
    loadAround(k)
    if (force) shownFrame = ''
    updateCharacter(c, k)
  }

  function updateCharacter(c: number, k: number) {
    const now = performance.now()
    const moving = now - lastMove < 140
    const lo = Math.floor(c)
    const between = (at: number[], from = 0, to = 1) => at[lo] + (at[Math.min(last, lo + 1)] - at[lo]) * smooth(from, to, c - lo)
    // The floor and the size change with the scene (render() fades panels over the same stretch), so the feet stay on
    // the ground that is on show
    const size = between(scale, 0.35, 0.65)
    const outfit = Math.abs(c - k) < 0.5 ? outfitAt(k) : null
    let id: string
    const step = Math.floor(dist / (charH * 0.42)) % 2
    if (moving) id = outfit ? `v03_${outfit}_0${step ? 2 : 1}` : WALK[step]
    else if (Math.abs(c - k) < 0.04) id = poseOverride.get(k) ?? framesFor(k)[0]
    else id = outfit ? `v03_${outfit}_01` : IDLE
    // Never show a frame that has not arrived yet
    const want = armed ? frame(id) : frames.get(id)
    const ready = (p?: HTMLPictureElement) => Boolean(p?.querySelector('img')?.complete && p.classList.contains('is-loaded'))
    if (!ready(want)) id = ready(frames.get(shownFrame)) ? shownFrame : IDLE
    if (id !== shownFrame) {
      frames.forEach((picture, key) => picture.classList.toggle('is-on', key === id))
      shownFrame = id
    }
    const bob = moving ? -Math.abs(Math.sin((Math.PI * dist) / (charH * 0.42))) * charH * 0.014 : 0
    character.style.transform = `translate3d(0, ${between(feet, 0.35, 0.65) - GROUND_Y * H + bob}px, 0) scale(${size})`
    body.style.transform = `scaleX(${face})`
    fade(character, between(present))
  }

  // A caption that is taller than its place scrolls; its lower edge fades out while there is more to read (route.css)
  function markCut(card: HTMLElement) {
    const box = card.querySelector<HTMLElement>('.cue__card')
    if (box) box.classList.toggle('is-cut', box.scrollHeight - box.clientHeight - box.scrollTop > 4)
  }
  const boxes = cards.map((card) => card.querySelector<HTMLElement>('.cue__card')!)
  boxes.forEach((box, k) => box.addEventListener('scroll', () => markCut(cards[k]), { ...on, passive: true }))
  const resized = new ResizeObserver(() => cards.forEach(markCut))
  boxes.forEach((box) => resized.observe(box))

  // ---------- captions: the cue cards, one at a time, typed in like a production log on the first visit
  const originals = cards.map((card) => [...card.querySelectorAll<HTMLElement>('.cue__log > li')].map((li) => li.innerHTML))
  cards.forEach((card) => card.querySelectorAll<HTMLElement>('.cue__log > li').forEach(splitWords))
  const typed = new Set<number>()

  function updateCaption(c: number, k: number) {
    const show = nearRoute() && Math.abs(c - k) < 0.3 ? k : -1
    if (show === active) return
    if (active >= 0) {
      const old = cards[active]
      old.classList.remove('is-active')
      gsap.to(old, { opacity: 0, y: -6, duration: 0.2, overwrite: true })
    }
    active = show
    if (show < 0) return
    const card = cards[show]
    card.classList.add('is-active')
    gsap.killTweensOf(card)
    if (typed.has(show)) {
      gsap.fromTo(card, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' })
      return
    }
    typed.add(show)
    const words = card.querySelectorAll('.cue__log .w, .cue__log .cue__tc')
    gsap
      .timeline()
      .fromTo(card, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' })
      .from(card.querySelectorAll('.cue__stamp, .cue__title, .cue__lede, .cue__logos'), { opacity: 0, y: 6, duration: 0.3, stagger: 0.08 }, '<0.05')
      .from(words, { opacity: 0, duration: 0.01, stagger: 0.022 }, '>-0.1')
      .from(card.querySelectorAll('.cue__more, .cue__closing, .cue__actions'), { opacity: 0, y: 6, duration: 0.3 })
      // Opacity only: a transform would make the interaction the anchor of its absolutely placed parts
      .from(card.querySelectorAll('.cue__extra'), { opacity: 0, duration: 0.35 }, '<')
  }

  // Older computers (Salem: professors may open this on an old office PC). While the walk moves, the frame times
  // are sampled; if half of them take longer than 28 ms (under about 35 frames a second), the walk turns lite
  // (route.css: no clouds, distant props or stars) for the rest of the visit, the Brief included.
  let samples: number[] = []
  function watchFrames(deltaMs: number) {
    const html = document.documentElement
    if (html.classList.contains('is-lite') || document.hidden || deltaMs > 250) return
    samples.push(deltaMs)
    if (samples.length < 90) return
    const median = samples.sort((a, b) => a - b)[45]
    samples = []
    if (median <= 28) return
    html.classList.add('is-lite')
    try {
      sessionStorage.setItem('ros:lite', '1')
    } catch {
      /* storage off: lite for this page only */
    }
  }

  function tick(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 80) / 1000
    const before = current
    current += (target - current) * (1 - Math.exp(-dt * 9))
    if (Math.abs(target - current) < 0.0004) current = target
    const dc = current - before
    if (Math.abs(dc) / Math.max(dt, 0.001) > 0.01) {
      watchFrames(deltaMs)
      lastMove = performance.now()
      dist += Math.abs(dc) * W
      face = dc > 0 ? 1 : -1
      if (current > 0.12) hideHint()
    }
    if (arrived >= 0 && Math.abs(current - arrived) > 0.3) arrived = -1
    const settled = dc === 0 && performance.now() - lastMove > 160
    if (dc !== 0 || !settled || shownFrame === '') render()
    else if (current === target) arrive()
    updateCaption(current, Math.round(current))
    updateLabel()
    extras?.frame({ c: current, dc, dt, active, settled: settled && current === target })
  }

  function arrive() {
    face = 1
    const k = Math.round(current)
    if (Math.abs(current - k) > 0.04 || !inRoute() || arrived === k) return
    arrived = k
    render(true)
    document.dispatchEvent(new CustomEvent('route:cue', { detail: { id: stops[k].id } }))
  }

  function updateLabel() {
    if (!cueLabel) return
    const k = scrollY < st.start - innerHeight / 2 ? 0 : Math.round(current) + 1
    if (k === labelCue) return
    labelCue = k
    cueLabel.innerHTML = data.cues[k].label
    ticks.forEach((link, i) => (i === k ? link.setAttribute('aria-current', 'step') : link.removeAttribute('aria-current')))
    document.dispatchEvent(new CustomEvent('route:here', { detail: { id: data.cues[k].id } }))
  }

  let hintHidden = false
  function hideHint() {
    if (hintHidden) return
    hintHidden = true
    gsap.to(hint, { opacity: 0, duration: 0.4 })
  }

  // ---------- scroll: a pinned stage, one scroll segment per cue
  const topbarH = () => document.querySelector<HTMLElement>('[data-topbar]')?.offsetHeight ?? 0
  const st = ScrollTrigger.create({
    trigger: route,
    pin: stage,
    start: () => `top ${topbarH()}px`,
    end: () => `+=${innerHeight * SEGMENT * last}`,
    invalidateOnRefresh: true,
    anticipatePin: 1,
    onUpdate: (self) => {
      target = self.progress * last
      if (self.progress > 0) arm()
    },
    onRefresh: layout,
  })
  // The small interaction at each cue (C04)
  extras = createExtras({
    stage,
    rtl,
    cards,
    types: stops.map((cue) => cue.extra),
    // Pose changes (CUE 08's wave) only where the cue's own pose is on show, not under an outfit
    poses: stops.map((cue, k) => (outfitAt(k) ? undefined : cue.poses)),
    rest: (k) => framesFor(k)[0],
    size: () => ({ W, H }),
    painting: (k) => {
      const p = panelList.find((entry) => entry.k === k)
      return p ? { shift: p.shift, top: (H - p.height) / 2, width: p.item.width, height: p.height } : null
    },
    character: characterAt,
    setPose: (k, id) => {
      if (id) {
        poseOverride.set(k, id)
        frame(id)
      } else poseOverride.delete(k)
      shownFrame = ''
    },
  })
  const yFor = (k: number) => (k < 0 ? 0 : st.start + (k / last) * (st.end - st.start))
  const inRoute = () => scrollY >= st.start - 4 && scrollY <= st.end + 4
  const nearRoute = () => scrollY >= st.start - innerHeight * 0.3
  layout()
  gsap.ticker.add(tick)

  // ---------- walking to a cue (timeline, keys, Site Plan links, focus); -1 is the Gate
  /** Walks to cue k (-1 is the Gate). Watch mode (watch.ts) passes a slower duration and hears when the visitor's own
   *  scrolling interrupts the walk. */
  function walkTo(k: number, then?: () => void, duration?: number, interrupted?: () => void) {
    arm()
    const y = yFor(k)
    const span = Math.abs((k < 0 ? -1 : k) - target)
    gsap.to(window, {
      scrollTo: { y, autoKill: true, onAutoKill: interrupted },
      duration: duration ?? Math.min(0.5 + span * 0.45, 3.2),
      ease: duration ? 'sine.inOut' : 'power1.inOut',
      overwrite: true,
      onComplete: then,
    })
  }
  const focusCaption = (k: number) => {
    const heading = document.getElementById(`cue-${stops[k].id}-title`)
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
  }

  // Snap: when the scroll comes to rest between cues, ease on to the cue ahead (or back to the one behind)
  let dragging = false
  const snap = () => {
    if (dragging || !inRoute() || gsap.isTweening(window)) return
    const frac = target - Math.floor(target)
    if (frac < 0.002 || frac > 0.998) return
    const forward = face > 0
    const k = forward ? (frac > 0.2 ? Math.ceil(target) : Math.floor(target)) : frac < 0.8 ? Math.floor(target) : Math.ceil(target)
    walkTo(k)
  }
  ScrollTrigger.addEventListener('scrollEnd', snap)

  // The Gate hands over: glide to CUE 01 and put focus on its caption
  document.addEventListener(
    'gate:enter',
    (event) => {
      event.preventDefault()
      walkTo(0, () => focusCaption(0))
    },
    on,
  )

  // Watch the run (watch.ts) and the "2034" easter egg (egg.ts) move the walk with events; focus stays where it is
  document.addEventListener(
    'route:go',
    (event) => {
      const { id, duration, done, interrupted } = (event as CustomEvent<{ id: string; duration?: number; done?: () => void; interrupted?: () => void }>).detail
      const k = stops.findIndex((cue) => cue.id === id)
      if (k < 0 && id !== gateCue.id) return
      event.preventDefault()
      walkTo(k, done, duration, interrupted)
    },
    on,
  )
  document.addEventListener('route:stop', () => gsap.killTweensOf(window), on)
  // A cue typed in the address bar, or back and forward between cues
  addEventListener(
    'hashchange',
    () => {
      const k = stops.findIndex((cue) => location.hash === `#cue-${cue.id}`)
      if (k >= 0) walkTo(k)
      else if (location.hash === `#cue-${gateCue.id}`) walkTo(-1)
    },
    on,
  )

  // Links to cues: timeline ticks, the Site Plan and anything else on the page
  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#cue-"]')
      if (!link) return
      const id = link.getAttribute('href')!.slice(5)
      const k = stops.findIndex((cue) => cue.id === id)
      if (k < 0 && id !== gateCue.id) return
      event.preventDefault()
      walkTo(k, () => {
        if (k >= 0) return focusCaption(k)
        const title = document.getElementById('gate-title')
        title?.setAttribute('tabindex', '-1')
        title?.focus({ preventScroll: true })
      })
    },
    on,
  )

  // Tab through the show: focus inside another cue's caption (a "More" button, a C04 control) walks there
  cards.forEach((card, k) =>
    card.addEventListener(
      'focusin',
      () => {
        if (k === active && Math.round(target) === k) return
        // After the browser's own scroll to the focused element, which would stop a walk begun now
        requestAnimationFrame(() => requestAnimationFrame(() => walkTo(k)))
      },
      on,
    ),
  )

  // Arrow keys walk one cue (left is forward in Arabic)
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !inRoute()) return
      if ((event.target as Element).closest('input, select, textarea, [contenteditable], dialog[open]')) return
      const forward = (event.key === 'ArrowRight') !== rtl
      const k = Math.round(target) + (forward ? 1 : -1)
      if (k > last) return
      event.preventDefault()
      hideHint()
      walkTo(k)
    },
    on,
  )

  // Tabbing into a caption that is not on show walks there
  list.addEventListener(
    'focusin',
    (event) => {
      const k = cards.indexOf((event.target as Element).closest<HTMLElement>('.cue')!)
      if (k >= 0 && k !== active) walkTo(k)
    },
    on,
  )

  // Drag with the mouse, swipe sideways with a finger; vertical swipes stay native scrolling
  let drag: { id: number; x: number; y: number; scroll: number; axis: 'x' | 'y' | null } | null = null
  stage.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || (event.target as Element).closest('a, button, input, label, .cue__card, .timeline, .crowd, .model')) return
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, scroll: scrollY, axis: null }
    },
    on,
  )
  stage.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || event.pointerId !== drag.id) return
      const dx = event.clientX - drag.x
      const dy = event.clientY - drag.y
      if (!drag.axis) {
        if (Math.hypot(dx, dy) < 8) return
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        if (drag.axis !== 'x') return
        stage.setPointerCapture(event.pointerId)
        stage.classList.add('is-dragging')
        dragging = true
        gsap.killTweensOf(window)
        arm()
        hideHint()
      }
      if (drag.axis !== 'x') return
      const forward = rtl ? dx : -dx
      window.scrollTo(0, drag.scroll + (forward * innerHeight * SEGMENT) / W)
    },
    on,
  )
  const endDrag = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return
    const wasDragging = dragging
    drag = null
    dragging = false
    stage.classList.remove('is-dragging')
    if (wasDragging) snap()
  }
  stage.addEventListener('pointerup', endDrag, on)
  stage.addEventListener('pointercancel', endDrag, on)

  // ---------- "More": the cue's record entries in a side drawer
  const drawerTitle = drawer.querySelector<HTMLElement>('[data-drawer-title]')!
  const drawerBody = drawer.querySelector<HTMLElement>('[data-drawer-body]')!
  let opener: HTMLElement | null = null
  route.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-more]')
      if (!button) return
      const id = button.dataset.more!
      const details = document.getElementById(`cue-${id}-details`)
      if (!details) return
      drawerTitle.innerHTML = data.cues.find((cue) => cue.id === id)?.label ?? ''
      drawerBody.replaceChildren(...[...details.children].map((node) => node.cloneNode(true)))
      opener = button
      drawer.showModal()
    },
    on,
  )
  drawer.querySelector('[data-drawer-close]')?.addEventListener('click', () => drawer.close(), on)
  drawer.addEventListener('click', (event) => event.target === drawer && drawer.close(), on)
  drawer.addEventListener(
    'close',
    () => {
      opener?.focus()
      opener = null
    },
    on,
  )

  // A link to a cue in the address bar: start there, after the browser's own jump to the fragment (at load)
  const hashCue = stops.findIndex((cue) => location.hash === `#cue-${cue.id}`)
  const start = () =>
    requestAnimationFrame(() => {
      ScrollTrigger.refresh()
      if (hashCue < 0) return
      arm()
      scrollTo(0, yFor(hashCue))
    })
  // The captions change height when their fonts arrive
  document.fonts?.ready.then(() => !ac.signal.aborted && layout())
  if (document.readyState === 'complete') start()
  else addEventListener('load', start, { ...on, once: true })

  return {
    destroy() {
      ac.abort()
      gsap.ticker.remove(tick)
      resized.disconnect()
      extras?.destroy()
      extras = null
      ScrollTrigger.removeEventListener('scrollEnd', snap)
      gsap.killTweensOf(window)
      if (drawer.open) drawer.close()
      st.kill(true)
      cards.forEach((card, k) => {
        gsap.killTweensOf(card)
        gsap.set(card, { clearProps: 'opacity,transform' })
        card.classList.remove('is-active', 'cue--low', 'cue--wide')
        boxes[k].classList.remove('is-cut')
        card.querySelectorAll<HTMLElement>('.cue__log > li').forEach((li, i) => (li.innerHTML = originals[k][i]))
        card.querySelectorAll('*').forEach((node) => gsap.set(node, { clearProps: 'opacity,transform' }))
      })
      moved.forEach(({ node, mark }) => mark.replaceWith(node))
      timeline.hidden = true
      hint.hidden = true
      stage.remove()
      route.classList.remove('is-walk')
      ScrollTrigger.refresh()
    },
  }
}

/** A log line as words that can type in. Screen readers get the whole line once, from a visually hidden copy. */
function splitWords(li: HTMLElement) {
  const text = li.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  const visual = document.createElement('span')
  visual.setAttribute('aria-hidden', 'true')
  for (const node of [...li.childNodes]) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      // The timecode, or an English title isolated in an Arabic line: each types in as one piece
      if (!(node as Element).classList.contains('cue__tc')) (node as Element).classList.add('w')
      visual.append(node)
      continue
    }
    for (const part of (node.textContent ?? '').split(/(\s+)/)) {
      if (!part) continue
      if (/^\s+$/.test(part)) visual.append(' ')
      else {
        const word = document.createElement('span')
        word.className = 'w'
        word.textContent = part
        visual.append(word)
      }
    }
  }
  const spoken = document.createElement('span')
  spoken.className = 'sr-only'
  spoken.textContent = text
  li.replaceChildren(spoken, visual)
}

const CLOUD_SVG = `<svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18 74c-12 0-16-14-6-20-2-14 14-22 24-14 4-18 30-24 40-8 8-12 30-10 34 6 10-8 28-2 28 12 14 0 20 16 8 24z"/></svg>`

/** A fixed, scattered field of stars (the same every visit). */
function starField(): string {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  let dots = ''
  for (let i = 0; i < 90; i++) {
    const r = (0.6 + rand() * 1.4).toFixed(2)
    dots += `<circle cx="${(rand() * 1000).toFixed(1)}" cy="${(rand() * 520).toFixed(1)}" r="${r}" opacity="${(0.45 + rand() * 0.55).toFixed(2)}"/>`
  }
  return `<svg viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice" fill="#FFF4D6" aria-hidden="true" focusable="false">${dots}</svg>`
}
