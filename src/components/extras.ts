// CUE 01 to 08: the small interaction at each cue (build prompt C04), during the walk.
//
// Each interaction is plain HTML inside its cue's caption (renderExtra in templates.ts), so the cue stack, which is
// the layout without JavaScript, with reduced motion and in print, shows a still version. During the walk this module
// brings them to life. Every one is optional, short and keyboard accessible; motion is transform and opacity only.
//   01 camera    click the camera in the character's hands: a flash, and three polaroids slide out
//   02 leaves    maple leaves drift down, more of them the faster the visitor walks
//   03 cards     project cards flip to what each project was about, on hover, tap, Enter or Space
//   04 posters   a clicker switches the painted screen between the two posters
//   05 crowd     a small crowd flow simulation over the stadium plaza, clearly an illustration, not real data
//   06 model     the research model draws itself
//   07 reserved  the card on the bench lifts and reads "Reserved: next chapter"
//   08 horizon   the character looks at the horizon, then waves
//
// route.ts owns the walk and passes a view of it: sizes, where the paintings and the character are, and a way to
// change the character's pose. Positions are in stage pixels; Arabic mirrors the world, so x is mirrored here too.

import { gsap } from 'gsap'
import { arDigits } from '../render/i18n.ts'
import { LEAF_PATH } from '../render/icons.ts'
import { effect } from './sound.ts'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A full scene painting as laid out in the world (before the Arabic mirror). */
export interface Painting {
  shift: number
  top: number
  width: number
  height: number
}

export interface WalkView {
  stage: HTMLElement
  rtl: boolean
  /** The caption (li.cue) of each stop, CUE 01 first. */
  cards: HTMLElement[]
  types: (string | null)[]
  poses: (string[] | undefined)[]
  size(): { W: number; H: number }
  painting(k: number): Painting | null
  /** The character's frame in the world (before the Arabic mirror). */
  /** The character at rest at cue k, before the Arabic mirror. */
  character(k: number): Box
  /** The frame the character shows when standing at stop k. */
  rest(k: number): string
  setPose(k: number, id: string | null): void
}

export interface WalkFrame {
  /** Position in cue units (0 is CUE 01). */
  c: number
  /** Change of c since the last frame, and the frame's length in seconds. */
  dc: number
  dt: number
  /** The caption on show, or -1. */
  active: number
  /** The walk has come to rest. */
  settled: boolean
}

interface Extra {
  frame(f: WalkFrame, on: boolean): void
  layout(): void
  destroy(): void
}

type Maker = (view: WalkView, k: number, root: HTMLElement | null) => Extra | null

const ARABIC = () => document.documentElement.lang === 'ar'
const digits = (text: string) => (ARABIC() ? arDigits(text.replace(/(\d)\.(\d)/g, '$1٫$2')) : text)
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
/** Standing still at cue k. */
const at = (f: WalkFrame, k: number) => f.active === k && f.settled && Math.abs(f.c - k) < 0.04

/** A box given in fractions of a painting, in stage pixels. */
function paintBox(view: WalkView, p: Painting, b: Box): Box {
  const { W } = view.size()
  const x = p.shift + b.x * p.width
  const w = b.w * p.width
  return { x: view.rtl ? W - x - w : x, y: p.top + b.y * p.height, w, h: b.h * p.height }
}

/** The character at rest at cue k, in stage pixels. */
function characterBox(view: WalkView, k: number): Box {
  const box = view.character(k)
  return view.rtl ? { ...box, x: view.size().W - box.x - box.w } : box
}

/** An element's place in its caption column, which covers the stage. Offsets, so a running fade or slide does not count. */
const offsetBox = (node: HTMLElement): Box => ({ x: node.offsetLeft, y: node.offsetTop, w: node.offsetWidth, h: node.offsetHeight })

/** Phones and tablets held upright: the same question as in route.css and measure() (route.ts). The stage is shorter
 *  than the screen, so its own proportions would take a tablet for a laptop. */
const upright = () => matchMedia('(max-aspect-ratio: 4 / 5)').matches

/** Two boxes closer than `gap`. */
const near = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/** Photos wait for their first showing during the walk (templates.ts photoFrames). */
function wake(node: Element) {
  node.querySelectorAll('source[data-wait]').forEach((source) => source.remove())
}

export function createExtras(view: WalkView): { frame(f: WalkFrame): void; layout(): void; destroy(): void } {
  const list: { k: number; extra: Extra }[] = []
  view.types.forEach((type, k) => {
    const make = type ? MAKERS[type] : undefined
    const extra = make?.(view, k, view.cards[k]?.querySelector<HTMLElement>('.cue__extra') ?? null)
    if (extra) list.push({ k, extra })
  })
  return {
    frame: (f) => list.forEach(({ k, extra }) => extra.frame(f, f.active === k)),
    layout: () => list.forEach(({ extra }) => extra.layout()),
    destroy: () => list.forEach(({ extra }) => extra.destroy()),
  }
}

const MAKERS: Record<string, Maker> = {
  // ---------- CUE 01: the camera, a flash, three polaroids
  camera(view, k, root) {
    const spot = root?.querySelector<HTMLButtonElement>('[data-camera]')
    const flash = root?.querySelector<HTMLElement>('[data-flash]')
    if (!root || !spot || !flash) return null
    const frames = [...root.querySelectorAll<HTMLElement>('.polaroid')]
    /** Where the camera sits in the camera pose's frame (v02_pose_camera). */
    const CAMERA = { x: 0.53, y: 0.035, w: 0.24, h: 0.15 }
    /** Without the camera pose (the thobe at CUE 01): a camera button at shoulder height, on the side the character faces. */
    const BESIDE = { x: 0.76, y: 0.16, w: 0.2, h: 0.12 }
    const inHand = view.rest(k) === 'v02_pose_camera'
    const place = inHand ? CAMERA : BESIDE
    spot.classList.toggle('camera-spot--icon', !inHand)
    let targets: { x: number; y: number; r: number }[] = []
    const from = { x: 0, y: 0 }
    let width = 140
    let ready = false
    let out = false

    const layout = () => {
      const { W, H } = view.size()
      const ch = characterBox(view, k)
      const fx = view.rtl ? 1 - place.x - place.w : place.x
      const cam = { x: ch.x + fx * ch.w, y: ch.y + place.y * ch.h, w: place.w * ch.w, h: place.h * ch.h }
      const size = Math.max(44, cam.w, cam.h)
      spot.style.width = spot.style.height = `${size}px`
      spot.style.transform = `translate3d(${cam.x + cam.w / 2 - size / 2}px, ${cam.y + cam.h / 2 - size / 2}px, 0)`
      from.x = cam.x + cam.w / 2
      from.y = cam.y + cam.h / 2
      // Landscape: a fan in the open sky above the character. Upright phones: a pile beside the character.
      const portrait = upright()
      width = portrait ? Math.min(W * 0.28, 160) : clamp(W * 0.115, 110, 150)
      root.style.setProperty('--polaroid-w', `${width}px`)
      const spots = portrait
        ? [
            [0.66, 0.62, -6],
            [0.82, 0.7, 5],
            [0.7, 0.8, -2],
          ]
        : [
            [0.12, 0.3, -7],
            [0.27, 0.25, 3],
            [0.42, 0.31, 8],
          ]
      targets = spots.map(([x, y, r]) => ({ x: (view.rtl ? 1 - x : x) * W - width / 2, y: y * H - width * 0.6, r: view.rtl ? -r : r }))
      // On a short phone the pile starts right under the caption instead of over its last lines, and ends above the hint
      const card = view.cards[k].querySelector<HTMLElement>('.cue__card')
      if (portrait && card) {
        const box = offsetBox(card)
        const first = box.y + box.h + 10
        if (targets[0].y < first) {
          const step = clamp((H - width * 1.3 - 12 - first) / 2, 0, targets[1].y - targets[0].y)
          targets.forEach((t, i) => (t.y = first + step * i))
        }
      }
      if (out) frames.forEach((node, i) => gsap.set(node, { x: targets[i].x, y: targets[i].y, rotation: targets[i].r }))
    }

    const shoot = () => {
      effect('shutter')
      gsap.killTweensOf(flash)
      gsap.timeline().set(flash, { opacity: 0.9 }).to(flash, { opacity: 0, duration: 0.5, ease: 'power2.out' })
      frames.forEach((node, i) => {
        wake(node)
        node.classList.add('is-out')
        gsap.fromTo(
          node,
          { x: from.x - width / 2, y: from.y - width / 2, scale: 0.12, rotation: 0, opacity: 0 },
          { x: targets[i].x, y: targets[i].y, rotation: targets[i].r, scale: 1, opacity: 1, duration: 0.8, delay: 0.12 + i * 0.12, ease: 'back.out(1.3)', overwrite: true },
        )
      })
      out = true
    }
    const putAway = () => {
      out = false
      gsap.to(frames, { opacity: 0, scale: 0.92, duration: 0.25, overwrite: true, onComplete: () => frames.forEach((node) => !out && node.classList.remove('is-out')) })
    }
    spot.addEventListener('click', shoot)

    return {
      layout,
      frame(f, on) {
        const now = on && at(f, k)
        if (now !== ready) {
          ready = now
          spot.classList.toggle('is-ready', now)
        }
        if (!on && out) putAway()
      },
      destroy() {
        spot.removeEventListener('click', shoot)
        gsap.killTweensOf([flash, ...frames])
        spot.classList.remove('is-ready', 'camera-spot--icon')
        for (const node of [spot, flash, ...frames]) node.removeAttribute('style')
        frames.forEach((node) => node.classList.remove('is-out'))
        root.style.removeProperty('--polaroid-w')
      },
    }
  },

  // ---------- CUE 02: maple leaves, their number tied to walking speed
  leaves(view, k) {
    const layer = document.createElement('div')
    layer.className = 'leaves'
    layer.setAttribute('aria-hidden', 'true')
    view.stage.querySelector('.route__world')?.after(layer)
    const COLORS = ['#E07A5F', '#C9A227', '#B5562F', '#D9822B', '#9A4426']
    const MAX = 28
    interface Leaf {
      el: HTMLElement
      alive: boolean
      x: number
      y: number
      vy: number
      sway: number
      phase: number
      freq: number
      rot: number
      spin: number
      age: number
      shown: number
    }
    const pool: Leaf[] = []
    let live = 0
    let budget = 0

    const spawn = (W: number, H: number) => {
      let leaf = pool.find((l) => !l.alive)
      if (!leaf && pool.length < MAX) {
        const el = document.createElement('div')
        el.className = 'leaf'
        el.innerHTML = `<svg viewBox="0 0 24 24" focusable="false"><path fill="currentColor" d="${LEAF_PATH}"/></svg>`
        layer.append(el)
        leaf = { el, alive: false, x: 0, y: 0, vy: 0, sway: 0, phase: 0, freq: 0, rot: 0, spin: 0, age: 0, shown: -1 }
        pool.push(leaf)
      }
      if (!leaf) return
      const unit = clamp(H / 800, 0.7, 1.3)
      const size = (15 + Math.random() * 14) * unit
      leaf.el.style.width = leaf.el.style.height = `${size}px`
      leaf.el.style.color = COLORS[Math.floor(Math.random() * COLORS.length)]
      Object.assign(leaf, {
        alive: true,
        x: (Math.random() * 1.2 - 0.1) * W,
        y: -size - Math.random() * 40,
        vy: (70 + Math.random() * 55) * unit,
        sway: (14 + Math.random() * 26) * unit,
        phase: Math.random() * Math.PI * 2,
        freq: 0.35 + Math.random() * 0.45,
        rot: Math.random() * 360,
        spin: (Math.random() < 0.5 ? -1 : 1) * (50 + Math.random() * 110),
        age: 0,
      })
      live++
    }

    return {
      layout() {},
      frame(f) {
        const { W, H } = view.size()
        const near = 1 - smooth(0.45, 0.95, Math.abs(f.c - k))
        const speed = f.dt > 0 ? Math.abs(f.dc) / f.dt : 0
        if (near > 0) budget += f.dt * near * (0.45 + 15 * Math.min(speed, 1.2))
        while (budget >= 1) {
          budget -= 1
          spawn(W, H)
        }
        if (!live) return
        const slide = (view.rtl ? -1 : 1) * f.dc * W // the world moves under the leaves
        for (const leaf of pool) {
          if (!leaf.alive) continue
          leaf.age += f.dt
          leaf.x -= slide
          leaf.y += leaf.vy * f.dt
          leaf.phase += leaf.freq * f.dt * Math.PI * 2
          leaf.rot += leaf.spin * f.dt
          if (leaf.y > H + 40 || leaf.x < -0.3 * W || leaf.x > 1.3 * W) {
            leaf.alive = false
            live--
            leaf.el.style.opacity = '0'
            leaf.shown = 0
            continue
          }
          const opacity = Math.round(Math.min(1, leaf.age / 0.4) * 100) / 100
          if (opacity !== leaf.shown) {
            leaf.shown = opacity
            leaf.el.style.opacity = String(opacity)
          }
          const sway = Math.sin(leaf.phase) * leaf.sway
          leaf.el.style.transform = `translate3d(${leaf.x + sway}px, ${leaf.y}px, 0) rotate(${leaf.rot}deg) scaleX(${0.55 + 0.45 * Math.cos(leaf.phase)})`
        }
      },
      destroy() {
        layer.remove()
      },
    }
  },

  // ---------- CUE 03: cards that flip to their figure
  cards(_view, k, root) {
    if (!root) return null
    // The still cards are plain text; during the walk each becomes a toggle button with the same words inside.
    const buttons = [...root.querySelectorAll<HTMLElement>('[data-flip]')].map((span) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = span.className
      button.dataset.flip = ''
      button.setAttribute('aria-pressed', 'false')
      button.append(...span.childNodes)
      span.replaceWith(button)
      return button
    })
    const toggle = (event: Event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-flip]')
      button?.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'))
    }
    root.addEventListener('click', toggle)
    let peeked = false
    return {
      layout() {},
      frame(f, on) {
        // On the first stop the cards tip a little, to show they turn
        if (peeked || !on || !at(f, k)) return
        peeked = true
        buttons.forEach((button, i) => {
          button.style.animationDelay = `${0.5 + i * 0.14}s`
          button.classList.add('is-peek')
          button.addEventListener('animationend', () => button.classList.remove('is-peek'), { once: true })
        })
      },
      destroy() {
        root.removeEventListener('click', toggle)
        buttons.forEach((button) => {
          const span = document.createElement('span')
          span.className = button.className
          span.dataset.flip = ''
          span.append(...button.childNodes)
          button.replaceWith(span)
        })
      },
    }
  },

  // ---------- CUE 04: the poster slides on the painted screen, and the clicker
  posters(view, k, root) {
    const box = root?.querySelector<HTMLElement>('[data-slides]')
    if (!root || !box) return null
    const slides = [...box.querySelectorAll<HTMLElement>('[data-slide]')]
    const clicker = root.querySelector<HTMLElement>('.clicker')
    const next = root.querySelector<HTMLButtonElement>('[data-next-slide]')
    const count = root.querySelector<HTMLElement>('[data-slide-count]')
    const status = root.querySelector<HTMLElement>('[data-slide-status]')
    /** The blank projection screen inside v07_conference_stage, with a margin. */
    const SCREEN = { x: 0.483, y: 0.128, w: 0.405, h: 0.5 }
    let index = 0
    let onScreen = false
    let shownSize = ''

    const show = (i: number) => {
      const old = slides[index]
      const now = slides[i]
      const dir = view.rtl ? -1 : 1
      if (old !== now) {
        gsap.fromTo(old, { opacity: 1, x: 0 }, { opacity: 0, x: -24 * dir, duration: 0.22, ease: 'power1.in', onComplete: () => gsap.set(old, { clearProps: 'opacity,transform' }) })
        old.classList.remove('is-current')
        gsap.fromTo(now, { opacity: 0, x: 32 * dir }, { opacity: 1, x: 0, duration: 0.38, delay: 0.12, ease: 'power2.out', clearProps: 'opacity,transform' })
      }
      now.classList.add('is-current')
      index = i
      const n = digits(String(i + 1))
      const total = digits(String(slides.length))
      if (count) count.textContent = `${n} / ${total}`
      if (status) status.textContent = `${(box.dataset.slideOf ?? '{n} / {total}').replace('{n}', n).replace('{total}', total)}: ${now.querySelector('.slide__title')?.textContent ?? ''}`
    }
    const advance = () => {
      effect('click')
      show((index + 1) % slides.length)
    }
    slides[0]?.classList.add('is-current')
    next?.addEventListener('click', advance)

    // On the painted screen when it is in view and large enough, and clear of the caption; otherwise a card
    const place = () => {
      const p = view.painting(k)
      const { W } = view.size()
      const cue = view.cards[k]
      const card = cue.querySelector<HTMLElement>('.cue__card')
      let fit = false
      if (p && card && !upright()) {
        const r = paintBox(view, p, SCREEN)
        const inView = Math.min(W, r.x + r.w) - Math.max(0, r.x)
        // The caption's top once the slides have left the column for the screen. From its full height, not from where it
        // is now: beside the slides it is squeezed, and a place that depends on that would flip back and forth.
        const column = getComputedStyle(cue)
        const capTop = cue.clientHeight - parseFloat(column.paddingBottom) - (parseFloat(column.rowGap) || 0) - card.scrollHeight
        if (card.offsetLeft < r.x + r.w && card.offsetLeft + card.offsetWidth > r.x && capTop < r.y + r.h) r.h = capTop - 14 - r.y
        fit = inView >= r.w * 0.94 && r.w >= 300 && r.h >= 170
        if (fit) {
          const size = `${Math.round(r.w)}x${Math.round(r.h)}`
          if (size !== shownSize) {
            shownSize = size
            box.style.width = `${Math.round(r.w)}px`
            box.style.height = `${Math.round(r.h)}px`
          }
          box.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
        }
      }
      if (fit === onScreen) return
      onScreen = fit
      box.classList.toggle('slides--screen', fit)
      // On the screen the clicker goes with the slides, which lets the caption sit lower
      if (clicker) (fit ? box : root).append(clicker)
      if (!fit) {
        box.removeAttribute('style')
        shownSize = ''
      }
    }

    return {
      layout: () => {
        shownSize = ''
        place()
      },
      frame(_f, on) {
        if (on) place()
      },
      destroy() {
        next?.removeEventListener('click', advance)
        gsap.killTweensOf(slides)
        if (clicker) root.append(clicker)
        box.classList.remove('slides--screen')
        box.removeAttribute('style')
        slides.forEach((slide) => {
          slide.classList.remove('is-current')
          slide.removeAttribute('style')
        })
        if (count) count.textContent = digits(`1 / ${slides.length}`)
        if (status) status.textContent = ''
      },
    }
  },

  // ---------- CUE 05: the crowd flow simulation
  crowd(view, k, root) {
    const form = root?.querySelector<HTMLFormElement>('[data-crowd]')
    const output = root?.querySelector<HTMLOutputElement>('[data-crowd-wait]')
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const panel = root?.querySelector<HTMLElement>('.crowd')
    if (!root || !form || !output || !panel) return null
    if (!ctx) {
      // No canvas: the still version stays (the caption and the photos)
      form.hidden = true
      return null
    }
    canvas.className = 'crowd-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    view.stage.querySelector('.route__world')?.after(canvas)
    const sim = new CrowdSim()
    const settings = () => {
      const data = new FormData(form)
      sim.configure(Number(data.get('crowd-gates')) === 6 ? 6 : 2, data.get('crowd-plan') === 'adaptive')
    }
    form.addEventListener('change', settings)
    form.addEventListener('submit', (event) => event.preventDefault())
    settings()
    let warmed = false
    let painted = false
    let shownWait = ''
    let clock = 0
    let dpr = 1

    const draw = (p: Painting, W: number, H: number) => {
      ctx.clearRect(0, 0, W, H)
      const s = p.width / CrowdSim.PW
      const X = (x: number) => {
        const px = p.shift + x * s
        return view.rtl ? W - px : px
      }
      const Y = (y: number) => p.top + y * s
      // A lamp above each gate: lit gold when open, dark with a coral ring when closed
      const lamp = Math.max(4.5, 7 * s)
      CrowdSim.GATES.forEach((gx, g) => {
        const open = sim.open.includes(g)
        const x = X(gx)
        const y = Y(CrowdSim.GATE_Y) - 34 * s
        if (open) {
          ctx.fillStyle = 'rgba(255,214,120,0.4)'
          ctx.beginPath()
          ctx.arc(x, y, lamp * 2.2, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.beginPath()
        ctx.arc(x, y, lamp, 0, Math.PI * 2)
        ctx.fillStyle = open ? '#C9A227' : 'rgba(20,33,61,0.85)'
        ctx.fill()
        ctx.lineWidth = Math.max(1.5, 2 * s)
        ctx.strokeStyle = open ? '#FFF4D6' : '#E07A5F'
        ctx.stroke()
      })
      // Guests: navy while walking, teal in a short queue, coral once the wait gets long
      const groups: [string, (a: Agent) => boolean][] = [
        ['rgba(20,33,61,0.9)', (a) => a.state === WALK],
        ['rgba(31,111,120,0.95)', (a) => a.state === QUEUE && sim.time - a.joined < 6],
        ['rgba(196,81,58,0.98)', (a) => a.state === QUEUE && sim.time - a.joined >= 6],
        ['rgba(20,33,61,0.35)', (a) => a.state === ENTER],
      ]
      for (const [color, test] of groups) {
        ctx.fillStyle = color
        ctx.beginPath()
        for (const a of sim.agents) {
          if (!test(a)) continue
          const r = (1.7 + 2.8 * CrowdSim.depth(a.y)) * s
          const x = X(a.x)
          const y = Y(a.y)
          ctx.moveTo(x + r, y)
          ctx.arc(x, y, r, 0, Math.PI * 2)
        }
        ctx.fill()
      }
    }

    return {
      layout() {
        const { W, H } = view.size()
        dpr = Math.min(2, devicePixelRatio || 1)
        canvas.width = Math.round(W * dpr)
        canvas.height = Math.round(H * dpr)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        painted = false
        // The panel never covers the character: where it would reach the head, it becomes a column beside it
        panel.style.removeProperty('inline-size')
        if (upright()) return
        const ch = characterBox(view, k)
        const box = offsetBox(panel)
        if (!near(box, ch, 8)) return
        const room = view.rtl ? box.x + box.w - (ch.x + ch.w) : ch.x - box.x
        panel.style.inlineSize = `${Math.max(200, Math.floor(room - 12))}px`
      },
      frame(f) {
        const { W, H } = view.size()
        // The dots belong to the stadium painting: they fade with it
        const show = smooth(k - 0.65, k - 0.35, f.c) * (1 - smooth(k + 0.35, k + 0.65, f.c))
        const p = view.painting(k)
        if (show <= 0 || !p) {
          if (painted) {
            ctx.clearRect(0, 0, W, H)
            painted = false
            canvas.style.opacity = '0'
          }
          return
        }
        if (!warmed) {
          warmed = true
          for (let i = 0; i < 900; i++) sim.step(0.05) // 45 seconds, so the plaza is busy on arrival
        }
        sim.step(Math.min(f.dt, 0.05))
        canvas.style.opacity = String(Math.round(show * 100) / 100)
        draw(p, W, H)
        painted = true
        clock += f.dt
        if (clock > 0.5) {
          clock = 0
          const text = (output.dataset.minutes ?? '{n}').replace('{n}', digits(sim.wait.toFixed(1)))
          if (text !== shownWait) {
            shownWait = text
            output.textContent = text
          }
        }
      },
      destroy() {
        form.removeEventListener('change', settings)
        panel.style.removeProperty('inline-size')
        canvas.remove()
      },
    }
  },

  // ---------- CUE 06: the research model draws itself
  model(_view, k, root) {
    if (!root) return null
    const svgs = [...root.querySelectorAll<SVGSVGElement>('.model__svg')]
    const parts = svgs.flatMap((svg) => [...svg.querySelectorAll<SVGElement>('.model__group, .model__box, .model__arrow')])
    gsap.set(parts, { opacity: 0 })
    let drawn = false
    const draw = () => {
      const tl = gsap.timeline()
      for (const svg of svgs) {
        const q = <T extends Element>(sel: string) => [...svg.querySelectorAll<T>(sel)]
        const arrows = q<SVGLineElement>('.model__arrow')
        const origin = (_: number, el: Element) => `${el.getAttribute('x1')} ${el.getAttribute('y1')}`
        // The perceptions, their arrows, the trust they lead to, the last arrow, the intention to adopt
        tl.fromTo(q('.model__group, .model__box:not(.model__box--trust):not(.model__box--outcome)'), { opacity: 0, scale: 0.86, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.35, stagger: 0.1, ease: 'back.out(1.6)' }, 0)
          .fromTo(arrows.slice(0, -1), { opacity: 0, scale: 0, svgOrigin: origin }, { opacity: 1, scale: 1, duration: 0.45, stagger: 0.07, ease: 'power2.out' }, 0.55)
          .fromTo(q('.model__box--trust'), { opacity: 0, scale: 0.8, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' }, 1.05)
          .fromTo(arrows.slice(-1), { opacity: 0, scale: 0, svgOrigin: origin }, { opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' }, 1.4)
          .fromTo(q('.model__box--outcome'), { opacity: 0, scale: 0.8, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.8)' }, 1.7)
      }
    }
    return {
      layout() {},
      frame(f, on) {
        if (drawn || !on || Math.abs(f.c - k) > 0.12) return
        drawn = true
        draw()
      },
      destroy() {
        gsap.killTweensOf(parts)
        gsap.set(parts, { clearProps: 'all' })
      },
    }
  },

  // ---------- CUE 07: the card on the bench lifts
  reserved(view, k, root) {
    const card = root?.querySelector<HTMLElement>('[data-reserved]')
    const link = root?.querySelector<HTMLElement>('.reserved__link a')
    if (!root || !card) return null
    /** The blank card on the bench in v10_gainesville_oak. */
    const BENCH_CARD = { x: 0.621, y: 0.724, w: 0.023, h: 0.027 }
    const lift = { p: 0 }
    let up = false
    let spot: { x: number; y: number } | null = null

    /** Where the lifted card comes to rest: above the bench, or the nearest free place, clear of the caption, the
     *  "Read why UF" button and the character. */
    const findSpot = (r: Box, w: number, h: number) => {
      const { W, H } = view.size()
      const cue = view.cards[k]
      const ch = characterBox(view, k)
      const taken = [{ ...ch, x: ch.x + ch.w * 0.2, w: ch.w * 0.6 }, ...[cue.querySelector<HTMLElement>('.cue__card'), link].filter((node): node is HTMLElement => Boolean(node)).map(offsetBox)]
      const maxX = Math.max(12, W - w - 12)
      const top = parseFloat(getComputedStyle(cue).paddingTop) || 48
      const aboveBench = Math.max(top, r.y - h - 6)
      const want = { x: clamp(r.x + r.w / 2 - w / 2, 12, maxX), y: Math.max(top, r.y - Math.min(H * 0.2, 150) - h) }
      // With some air around it, or a little less on a small screen; on the smallest ones, below the bench
      for (const [gap, lowest] of [[12, aboveBench], [5, aboveBench], [5, H - h - 12]]) {
        if (!taken.some((box) => near({ ...want, w, h }, box, gap))) return want
        let best = want
        let bestCost = Infinity
        for (let y = top; y <= lowest; y += 6) {
          for (let x = 12; x <= maxX; x += 6) {
            const cost = Math.hypot(x - want.x, y - want.y)
            if (cost < bestCost && !taken.some((box) => near({ x, y, w, h }, box, gap))) {
              best = { x, y }
              bestCost = cost
            }
          }
        }
        if (bestCost < Infinity) return best
      }
      return want
    }
    const place = () => {
      const painting = view.painting(k)
      if (!painting) return
      const r = paintBox(view, painting, BENCH_CARD)
      const w = card.offsetWidth || 1
      const h = card.offsetHeight || 1
      const t = lift.p
      const start = r.w / w
      const x0 = r.x + r.w / 2 - w / 2
      const y0 = r.y + r.h / 2 - h / 2
      if (t > 0 && !spot) spot = findSpot(r, w, h)
      const x = x0 + ((spot?.x ?? x0) - x0) * t
      const y = y0 + ((spot?.y ?? y0) - y0) * t
      card.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${start + (1 - start) * t}) rotate(${(1 - t) * -5}deg)`
      card.style.opacity = String(Math.min(1, t * 2.5))
    }
    return {
      layout() {
        spot = null
        place()
      },
      frame(f, on) {
        if (on) place()
        if (on && !up && at(f, k)) {
          up = true
          gsap.to(lift, { p: 1, duration: 1.1, delay: 0.25, ease: 'power3.out', onUpdate: place })
        } else if (!on && up) {
          up = false
          gsap.killTweensOf(lift)
          lift.p = 0
          spot = null
          card.style.opacity = '0'
        }
      },
      destroy() {
        gsap.killTweensOf(lift)
        card.removeAttribute('style')
      },
    }
  },

  // ---------- CUE 08: the horizon, then a wave
  horizon(view, k) {
    const poses = view.poses[k]
    if (!poses || poses.length < 2) return null
    let waited = 0
    let waved = false
    return {
      layout() {},
      frame(f, on) {
        if (on && at(f, k)) {
          if (waved) return
          waited += f.dt
          if (waited > 1.6) {
            waved = true
            view.setPose(k, poses[1])
          }
        } else if (waited || waved) {
          waited = 0
          waved = false
          view.setPose(k, null)
        }
      },
      destroy() {
        view.setPose(k, null)
      },
    }
  },
}

// ---------- the crowd simulation (CUE 05): a simple, honest illustration of gates and queues, not real data
const WALK = 0
const QUEUE = 1
const ENTER = 2
const FREE = 3

interface Agent {
  state: number
  x: number
  y: number
  gate: number
  /** Where the guest came from: 0 the promenade on the left, 1 the plaza, 2 the right. */
  source: number
  speed: number
  joined: number
  rethink: number
  fade: number
}

export class CrowdSim {
  /** Painting size of v08_stadium_night, and its gates along the stadium front (painting pixels). */
  static PW = 1914
  static PH = 822
  static GATE_Y = 0.716 * 822
  static GATES = [0.625, 0.678, 0.731, 0.784, 0.837, 0.89].map((x) => x * 1914)
  static SERVICE = 0.6 // seconds per guest at one gate
  static ARRIVALS = 6 // guests per second on an empty plaza; fewer as the plaza fills, so the crowd stays finite
  static MAX = 170
  static SHARES = [0.7, 0.2, 0.1] // guests from the promenade on the left, the plaza, the right
  static LANE = 220
  /** 0 far away at the gates, 1 at the bottom of the painting. */
  static depth(y: number) {
    return clamp((y - CrowdSim.GATE_Y) / (CrowdSim.PH - CrowdSim.GATE_Y))
  }

  agents: Agent[] = []
  queues: number[][] = CrowdSim.GATES.map(() => [])
  timers = CrowdSim.GATES.map(() => 0)
  open: number[] = [2, 3]
  adaptive = false
  time = 0
  /** What a guest arriving now would wait, smoothed: simulated seconds, shown as minutes. */
  wait = 0
  private due = 0
  private jockey = 0
  private slots: { x: number; y: number }[][] = CrowdSim.GATES.map((gx) => CrowdSim.lane(gx))

  /** Queue places behind a gate: a few straight back, then a winding lane, six places a row, as between stanchions. */
  static lane(gx: number): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = []
    let x = gx
    let y = CrowdSim.GATE_Y + 6
    const step = () => 4.5 + 6 * CrowdSim.depth(y)
    for (let j = 0; j < 3; j++) {
      out.push({ x, y })
      const d = step()
      x -= d * 0.35
      y += d
    }
    for (let dir = -1; out.length < CrowdSim.LANE; dir = -dir) {
      const d = step()
      for (let i = 0; i < 6; i++) {
        out.push({ x, y })
        if (i < 5) x += dir * d
      }
      x -= d * 0.35
      y += d
    }
    return out
  }

  configure(gates: 2 | 6, adaptive: boolean) {
    this.open = gates === 6 ? [0, 1, 2, 3, 4, 5] : [2, 3]
    this.adaptive = adaptive
    // Guests queuing at a gate that just closed look for another
    this.queues.forEach((queue, g) => {
      if (this.open.includes(g)) return
      for (const i of queue) this.agents[i].state = WALK
      queue.length = 0
    })
    for (const a of this.agents) if (a.state === WALK) a.gate = this.choose(a)
  }

  /** Static plan: each entrance has its fixed pair of gates, or, when both are closed, the open gate nearest to it. */
  private assigned(source: number, x: number): number[] {
    const own = [
      [0, 1],
      [2, 3],
      [4, 5],
    ][source].filter((g) => this.open.includes(g))
    if (own.length) return own
    return [this.open.reduce((best, g) => (Math.abs(CrowdSim.GATES[g] - x) < Math.abs(CrowdSim.GATES[best] - x) ? g : best), this.open[0])]
  }

  /** Adaptive plan: the gate with the shortest expected wait, walking time included. */
  private choose(a: Agent): number {
    if (!this.adaptive) {
      const gates = this.assigned(a.source, a.x)
      return gates[Math.floor(Math.random() * gates.length)]
    }
    let best = this.open[0]
    let bestCost = Infinity
    for (const g of this.open) {
      const walk = Math.hypot(CrowdSim.GATES[g] - a.x, CrowdSim.GATE_Y - a.y) / 90
      const cost = this.queues[g].length * CrowdSim.SERVICE + walk
      if (cost < bestCost) {
        bestCost = cost
        best = g
      }
    }
    return best
  }

  private spawn() {
    let a = this.agents.find((agent) => agent.state === FREE)
    if (!a) {
      if (this.agents.length >= CrowdSim.MAX) return
      a = { state: FREE, x: 0, y: 0, gate: 0, source: 0, speed: 0, joined: 0, rethink: 0, fade: 0 }
      this.agents.push(a)
    }
    const r = Math.random()
    const [left, middle] = CrowdSim.SHARES
    const source = r < left ? 0 : r < left + middle ? 1 : 2
    const { PW, PH } = CrowdSim
    if (source === 0) {
      a.x = PW * Math.random() * 0.16
      a.y = PH * (0.8 + Math.random() * 0.17)
    } else {
      a.x = PW * (source === 1 ? 0.36 + Math.random() * 0.26 : 0.72 + Math.random() * 0.22)
      a.y = PH * (1.0 + Math.random() * 0.03)
    }
    a.source = source
    a.speed = 0.8 + Math.random() * 0.4
    a.state = WALK
    a.rethink = 0
    a.fade = 0
    a.gate = this.choose(a)
  }

  private toward(a: Agent, tx: number, ty: number, dt: number): boolean {
    const dx = tx - a.x
    const dy = ty - a.y
    const d = Math.hypot(dx, dy)
    const v = (45 + 120 * CrowdSim.depth(a.y)) * a.speed * dt
    if (d <= v || d < 0.5) {
      a.x = tx
      a.y = ty
      return true
    }
    a.x += (dx / d) * v
    a.y += (dy / d) * v
    return false
  }

  step(dt: number) {
    this.time += dt
    const busy = this.agents.reduce((n, a) => n + (a.state === WALK || a.state === QUEUE ? 1 : 0), 0)
    this.due += dt * CrowdSim.ARRIVALS * Math.max(0, 1 - busy / CrowdSim.MAX)
    while (this.due >= 1) {
      this.due -= 1
      this.spawn()
    }
    this.agents.forEach((a, i) => {
      if (a.state === WALK) {
        if (this.adaptive && (a.rethink -= dt) <= 0) {
          a.rethink = 0.8
          a.gate = this.choose(a)
        }
        const queue = this.queues[a.gate]
        const tail = this.slots[a.gate][Math.min(queue.length, CrowdSim.LANE - 1)]
        if (this.toward(a, tail.x, tail.y, dt)) {
          a.state = QUEUE
          a.joined = this.time
          queue.push(i)
        }
      } else if (a.state === QUEUE) {
        const j = this.queues[a.gate].indexOf(i)
        const slot = this.slots[a.gate][Math.min(j, CrowdSim.LANE - 1)]
        this.toward(a, slot.x, slot.y, dt * 0.8)
      } else if (a.state === ENTER) {
        a.fade += dt
        a.y -= 22 * dt
        if (a.fade > 0.8) a.state = FREE
      }
    })
    // Each open gate lets one guest in every SERVICE seconds
    for (const g of this.open) {
      this.timers[g] -= dt
      const queue = this.queues[g]
      if (this.timers[g] > 0 || !queue.length) continue
      const head = this.agents[queue[0]]
      const slot = this.slots[g][0]
      if (Math.hypot(head.x - slot.x, head.y - slot.y) > 4) continue
      queue.shift()
      head.state = ENTER
      head.fade = 0
      this.timers[g] = CrowdSim.SERVICE * (0.9 + Math.random() * 0.2)
    }
    // Adaptive plan: staff send the back of a long queue to a shorter one
    if (this.adaptive && (this.jockey -= dt) <= 0) {
      this.jockey = 0.2
      const sorted = [...this.open].sort((g, h) => this.queues[g].length - this.queues[h].length)
      const short = sorted[0]
      const long = sorted[sorted.length - 1]
      if (this.queues[long].length - this.queues[short].length >= 4) {
        const a = this.agents[this.queues[long].pop() as number]
        a.state = WALK
        a.gate = short
        a.rethink = 1.5
      }
    }
    // The wait a guest arriving now can expect, under the plan in use
    const at = (g: number) => (this.queues[g].length + 1) * CrowdSim.SERVICE
    const now = this.adaptive
      ? Math.min(...this.open.map(at))
      : CrowdSim.SHARES.reduce((sum, share, source) => {
          const gates = this.assigned(source, [0.08, 0.49, 0.83][source] * CrowdSim.PW)
          return sum + (share * gates.reduce((t, g) => t + at(g), 0)) / gates.length
        }, 0)
    this.wait += (now - this.wait) * Math.min(1, dt / 0.8)
  }
}
