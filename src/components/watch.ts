// Watch the run (C09): the whole Route plays by itself in about 90 seconds, from the Gate to CUE 08, resting about
// 6 seconds at each cue so its caption can be read. Started from the Gate or the top bar. Controls: Previous, Pause or
// Play, Next and Exit; Space pauses, Escape exits. The visitor's own scrolling or arrow keys pause it.
// During the walk it moves the stage with route:go (route.ts); without the walk (cue stack) it scrolls to each cue,
// without easing when reduced motion is on.
import { arDigits } from '../render/i18n.ts'

/** Seconds of walking between two cues, and of rest at each cue (the Gate rests less). */
const LEG = 4.4
const REST = 6000
const GATE_REST = 2000

export function initWatch(route: HTMLElement): void {
  const bar = route.querySelector<HTMLElement>('[data-watch-bar]')
  const toggle = bar?.querySelector<HTMLButtonElement>('[data-watch-toggle]')
  const status = bar?.querySelector<HTMLElement>('[data-watch-status]')
  const progress = bar?.querySelector<HTMLElement>('[data-watch-progress]')
  if (!bar || !toggle || !status || !progress) return
  const ids = ['00', ...[...route.querySelectorAll<HTMLElement>('.cues > .cue')].map((cue) => cue.id.replace('cue-', ''))]
  const lastIndex = ids.length - 1
  const ar = document.documentElement.lang === 'ar'
  const digits = (text: string) => (ar ? arDigits(text) : text)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const walking = () => route.classList.contains('is-walk')

  let active = false
  let playing = false
  let i = 0
  let timer = 0
  let opener: HTMLElement | null = null

  const show = () => {
    toggle.textContent = (playing ? toggle.dataset.labelPause : toggle.dataset.labelPlay) ?? ''
    const done = !playing && i === lastIndex && finished
    status.textContent = done ? (status.dataset.done ?? '') : `${bar.dataset.cueWord ?? ''} ${digits(ids[i])} / ${digits(ids[lastIndex])}`
    progress.style.transform = `scaleX(${i / lastIndex})`
    // The walk's own cue label already speaks each cue; without the walk this line does
    status.setAttribute('aria-live', walking() ? 'off' : 'polite')
  }

  let finished = false
  const go = (n: number, then?: () => void) => {
    i = Math.max(0, Math.min(lastIndex, n))
    finished = false
    clearTimeout(timer)
    show()
    if (walking()) {
      const event = new CustomEvent('route:go', { cancelable: true, detail: { id: ids[i], duration: LEG, done: then, interrupted: pause } })
      document.dispatchEvent(event)
      if (!event.defaultPrevented) then?.()
      return
    }
    const target = document.getElementById(`cue-${ids[i]}`)
    target?.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' })
    timer = window.setTimeout(() => then?.(), reduce.matches ? 0 : 1200)
  }
  const rest = () => {
    if (!active || !playing) return
    timer = window.setTimeout(next, i === 0 ? GATE_REST : REST)
  }
  const next = () => {
    if (i >= lastIndex) {
      playing = false
      finished = true
      show()
      return
    }
    go(i + 1, rest)
  }

  function pause() {
    if (!playing) return
    playing = false
    clearTimeout(timer)
    document.dispatchEvent(new CustomEvent('route:stop'))
    show()
  }
  const play = () => {
    playing = true
    if (finished) go(0, rest)
    else go(i, rest)
  }
  const start = (from: HTMLElement) => {
    opener = from
    active = true
    bar.hidden = false
    route.classList.add('is-watching')
    playing = true
    // Close the menu if Watch was started from it
    document.querySelector<HTMLButtonElement>('[data-menu-toggle][aria-expanded="true"]')?.click()
    toggle.focus({ preventScroll: true })
    go(0, rest)
  }
  const exit = () => {
    if (!active) return
    active = false
    playing = false
    clearTimeout(timer)
    document.dispatchEvent(new CustomEvent('route:stop'))
    bar.hidden = true
    route.classList.remove('is-watching')
    opener?.focus({ preventScroll: true })
  }

  document.querySelectorAll<HTMLElement>('[data-watch-run]').forEach((button) => button.addEventListener('click', () => start(button)))
  toggle.addEventListener('click', () => (playing ? pause() : play()))
  bar.querySelector('[data-watch-prev]')?.addEventListener('click', () => go(i - 1, playing ? rest : undefined))
  bar.querySelector('[data-watch-next]')?.addEventListener('click', () => go(i + 1, playing ? rest : undefined))
  bar.querySelector('[data-watch-exit]')?.addEventListener('click', exit)

  document.addEventListener('keydown', (event) => {
    if (!active) return
    if (event.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return
      exit()
      return
    }
    const target = event.target as Element
    if (event.key === ' ' && !target.closest('button, a, input, select, textarea, summary, [contenteditable]')) {
      event.preventDefault()
      if (playing) pause()
      else play()
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft' || event.key === 'PageDown' || event.key === 'PageUp') pause()
  })
  // The visitor takes the wheel
  addEventListener('wheel', () => active && pause(), { passive: true })
  addEventListener('touchstart', (event) => active && !(event.target as Element).closest('[data-watch-bar]') && pause(), { passive: true })
}
