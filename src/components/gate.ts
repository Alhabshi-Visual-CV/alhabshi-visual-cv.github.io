// CUE 00, The Gate (build prompt C02). The badge sways on its lanyard, tilts toward the pointer, and is
// scanned by dragging it onto the scanner, pressing "Scan to enter", or pressing Enter. After the scan
// the badge flips to "Welcome, delegate" and the view glides to CUE 01.
//
// The glide is announced as a cancelable "gate:enter" event on document: the Route engine (C03) can call
// preventDefault() and take over; otherwise the page scrolls to #cue-01 and focus moves to its heading.
// With reduced motion there is no sway, tilt or flip: the badge fades to the welcome side and the page jumps.

import { gsap } from 'gsap'
import { Draggable } from 'gsap/Draggable'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { beep } from './sound.ts'

gsap.registerPlugin(Draggable, ScrollToPlugin)

const SWAY_DEG = 2.2
const SWAY_SECONDS = 2.4
const TILT_DEG = { x: 7, y: 10 }
const HIT = '35%' // share of the scanner the badge must cover to count as a scan

export function initGate(gate: HTMLElement): void {
  const get = <T extends Element>(selector: string) => gate.querySelector<T>(selector)!
  const pendulum = get<HTMLElement>('[data-pendulum]')
  const badge = get<HTMLElement>('[data-badge]')
  const tilt = get<HTMLElement>('[data-badge-tilt]')
  const flip = get<HTMLElement>('[data-badge-flip]')
  const front = get<HTMLElement>('[data-badge-front]')
  const back = get<HTMLElement>('[data-badge-back]')
  const scanner = get<HTMLElement>('[data-scanner]')
  const status = get<HTMLElement>('[data-gate-status]')
  const scanButton = get<HTMLButtonElement>('[data-scan]')
  const straps = [...gate.querySelectorAll<SVGPathElement>('[data-strap]')]
  const welcome = back.querySelector('.badge__welcome')?.textContent ?? ''

  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)')
  const finePointer = matchMedia('(pointer: fine)')
  const rtl = document.documentElement.dir === 'rtl'
  let reduced = reducedQuery.matches
  let entering = false
  let dragging = false
  let inView = true

  // ---- lanyard: two straps from above the top edge to the clip, following the badge when it is dragged
  const drawLanyard = (x = 0, y = 0) => {
    const top = badge.offsetTop + y + 4
    straps[0].setAttribute('d', `M-26 -8L${x - 7} ${top}`)
    straps[1].setAttribute('d', `M26 -8L${x + 7} ${top}`)
  }
  const followBadge = () => drawLanyard(Number(gsap.getProperty(badge, 'x')), Number(gsap.getProperty(badge, 'y')))
  drawLanyard()
  addEventListener('resize', followBadge)

  // ---- sway
  let sway: gsap.core.Tween | null = null
  const startSway = () => {
    sway?.kill()
    sway = null
    if (reduced) {
      gsap.set(pendulum, { rotation: 0 })
      return
    }
    sway = gsap.fromTo(
      pendulum,
      { rotation: -SWAY_DEG },
      { rotation: SWAY_DEG, duration: SWAY_SECONDS, ease: 'sine.inOut', yoyo: true, repeat: -1 },
    )
    if (!inView) sway.pause()
  }
  const stopSway = (duration = 0.25) => {
    sway?.kill()
    sway = null
    gsap.to(pendulum, { rotation: 0, duration: reduced ? 0 : duration, ease: 'power2.out' })
  }

  // ---- tilt toward the pointer (mouse and pen only)
  gsap.set(tilt, { transformPerspective: 900 })
  const tiltX = gsap.quickTo(tilt, 'rotationX', { duration: 0.5, ease: 'power3' })
  const tiltY = gsap.quickTo(tilt, 'rotationY', { duration: 0.5, ease: 'power3' })
  const untilt = () => {
    tiltX(0)
    tiltY(0)
  }
  gate.addEventListener('pointermove', (event) => {
    if (reduced || dragging || entering || !finePointer.matches) return
    const box = badge.getBoundingClientRect()
    const nx = gsap.utils.clamp(-1, 1, (event.clientX - (box.left + box.width / 2)) / box.width)
    const ny = gsap.utils.clamp(-1, 1, (event.clientY - (box.top + box.height / 2)) / box.height)
    tiltY(nx * TILT_DEG.y)
    tiltX(-ny * TILT_DEG.x)
  })
  gate.addEventListener('pointerleave', untilt)

  // ---- welcome side: a flip, or a fade with reduced motion
  const showFront = () => {
    gsap.set(flip, { rotationY: 0 })
    if (reduced) {
      gsap.set(back, { rotationY: 0, autoAlpha: 0 })
      gsap.set(front, { autoAlpha: 1 })
    } else {
      gsap.set([front, back], { clearProps: 'opacity,visibility' })
      gsap.set(back, { rotationY: 180 })
    }
  }
  showFront()

  // ---- drag to the scanner
  const returnHome = () =>
    gsap.to(badge, {
      x: 0,
      y: 0,
      duration: reduced ? 0 : 0.9,
      ease: 'elastic.out(1, 0.45)',
      onUpdate: followBadge,
      onComplete: () => {
        followBadge()
        startSway()
      },
    })

  Draggable.create(badge, {
    type: 'x,y',
    bounds: gate,
    zIndexBoost: false,
    onDragStart() {
      dragging = true
      gate.classList.add('is-dragging')
      stopSway(0.15)
      untilt()
    },
    onDrag(this: Draggable) {
      drawLanyard(this.x, this.y)
      scanner.classList.toggle('is-armed', this.hitTest(scanner, HIT))
    },
    onDragEnd(this: Draggable) {
      dragging = false
      gate.classList.remove('is-dragging')
      if (this.hitTest(scanner, HIT)) enter(true)
      else {
        scanner.classList.remove('is-armed')
        returnHome()
      }
    },
  })

  // ---- the scan
  function enter(dragged = false) {
    if (entering) return
    entering = true
    stopSway()
    untilt()
    const timeline = gsap.timeline({ onComplete: goToRoute })

    // Button and keyboard: the badge dips to the scanner first, as if swiped
    if (!dragged && !reduced) {
      const b = badge.getBoundingClientRect()
      const s = scanner.getBoundingClientRect()
      const dip = s.top + s.height / 2 - (b.top + b.height * 0.8)
      scanner.classList.add('is-armed')
      timeline.to(badge, { y: dip, duration: 0.45, ease: 'power2.in', onUpdate: followBadge })
    }

    timeline.add(() => {
      scanner.classList.remove('is-armed')
      scanner.classList.add('is-granted')
      beep()
      status.textContent = welcome
    })

    if (reduced) {
      timeline.to(front, { autoAlpha: 0, duration: 0.35 }, '+=0.15').to(back, { autoAlpha: 1, duration: 0.35 }, '<')
    } else {
      timeline
        .to(badge, { x: 0, y: 0, duration: 0.6, ease: 'power3.out', onUpdate: followBadge }, '+=0.2')
        .to(flip, { rotationY: rtl ? -180 : 180, duration: 0.8, ease: 'power2.inOut' }, '<0.1')
    }
    timeline.to({}, { duration: 0.8 }) // a moment to read the welcome
  }

  function goToRoute() {
    if (!document.dispatchEvent(new CustomEvent('gate:enter', { cancelable: true }))) return
    const target = document.getElementById('cue-01')
    if (!target) return
    const heading = document.getElementById('cue-01-title') ?? target
    const topbar = document.querySelector('[data-topbar]')?.getBoundingClientRect().height ?? 0
    const arrive = () => {
      heading.setAttribute('tabindex', '-1')
      heading.focus({ preventScroll: true })
      reset() // the Gate is now behind the top bar: a fresh badge waits if the visitor scrolls back
    }
    gsap.to(window, {
      scrollTo: { y: target, offsetY: topbar },
      duration: reduced ? 0 : 1.1,
      ease: 'power2.inOut',
      onComplete: arrive,
    })
  }

  // Back at the Gate later: a fresh badge, ready to scan again
  function reset() {
    entering = false
    gsap.killTweensOf([badge, flip, front, back])
    gsap.set(badge, { x: 0, y: 0 })
    drawLanyard()
    showFront()
    scanner.classList.remove('is-granted', 'is-armed')
    status.textContent = ''
    startSway()
  }

  scanButton.addEventListener('click', () => enter())

  // Enter anywhere on the Gate that is not a link or a control
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (!inView || entering) return
    const target = event.target as Element
    if (target.closest('a, button, input, select, textarea, summary, dialog, [contenteditable]')) return
    event.preventDefault()
    enter()
  })

  // Pause the sway off screen; reset once the visitor has left the Gate after a scan
  new IntersectionObserver(
    ([entry]) => {
      inView = entry.intersectionRatio > 0.5
      if (entry.isIntersecting) sway?.resume()
      else {
        sway?.pause()
        if (entering) reset()
      }
    },
    { threshold: [0, 0.5] },
  ).observe(gate)

  reducedQuery.addEventListener('change', (event) => {
    reduced = event.matches
    untilt()
    if (!entering) {
      showFront()
      startSway()
    }
  })

  startSway()
}
