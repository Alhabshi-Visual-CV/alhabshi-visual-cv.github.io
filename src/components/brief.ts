// The Brief (C06): the Statement of Purpose as chapters on colour fields.
// The page arrives as a plain article (no JavaScript, print). Here it gains, unless the reader picks "Plain text":
//   - a colour field per chapter that grows as a circle from the chapter's floating object, with paper grain (CSS);
//   - floating objects with gentle parallax, and a line by line reveal of the text;
//   - the chapter heading as raw Markdown in the top bar, typed in when the chapter changes;
//   - controls: Contents, Plain text, Watch (scrolls at reading speed; Space pauses, Escape stops) and the PDF.
// With reduced motion the fields and objects stay, and nothing moves.
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const PLAIN_KEY = 'ros:plain'
/** Watch mode reads at this pace (words per minute). */
const WPM = 190
/** A chapter's field has fully grown when its top reaches this share of the viewport. */
const WIPE_END = 'top 30%'

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* private mode: the choice lasts for this visit only */
    }
  },
}

/** Wraps every word of a block in span.w, keeping inline markup (bold, italics) around it. */
function splitWords(block: HTMLElement) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  for (const node of nodes) {
    const parts = (node.textContent ?? '').split(/(\s+)/)
    if (parts.length < 2 && !parts[0]?.trim()) continue
    const frag = document.createDocumentFragment()
    for (const part of parts) {
      if (!part) continue
      if (/^\s+$/.test(part)) frag.append(part)
      else {
        const w = document.createElement('span')
        w.className = 'w'
        w.textContent = part
        frag.append(w)
      }
    }
    node.replaceWith(frag)
  }
}

export function initBrief(root: HTMLElement) {
  const text = root.querySelector<HTMLElement>('.brief__text')
  if (!text) return
  const chapters = [...root.querySelectorAll<HTMLElement>('.brief__chapter')]
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const plainButton = root.querySelector<HTMLButtonElement>('[data-plain]')
  const watchButton = root.querySelector<HTMLButtonElement>('[data-watch]')
  const indexButton = root.querySelector<HTMLButtonElement>('[data-index-toggle]')
  const indexList = root.querySelector<HTMLElement>('#brief-index')

  // ---------- the line by line reveal
  const blocks = [...root.querySelectorAll<HTMLElement>('.brief__title, .brief__lede p, .brief__heading, .brief__inner > p')]
  blocks.forEach(splitWords)
  /** Numbers each word with its line in the block, so a line appears at a time. */
  const numberLines = () => {
    for (const block of blocks) {
      let top = Number.NEGATIVE_INFINITY
      let line = -1
      block.querySelectorAll<HTMLElement>('.w').forEach((w) => {
        const y = w.offsetTop
        if (Math.abs(y - top) > 4) {
          line += 1
          top = y
        }
        w.style.setProperty('--l', String(line))
      })
    }
  }
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        reveal.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -10% 0px' },
  )
  blocks.forEach((block) => reveal.observe(block))

  // ---------- the running header: "## the question", typed in
  const label = document.getElementById('cue-label')
  let typed: HTMLElement | null = null
  let spoken: HTMLElement | null = null
  if (label) {
    // The chapter is announced through its heading as the reader arrives, not by the top bar on every scroll
    label.removeAttribute('aria-live')
    label.innerHTML = '<span class="cue-label__id"><span class="sr-only"></span><span class="cue-label__typed" aria-hidden="true"></span><span class="cue-label__caret" aria-hidden="true"></span></span>'
    spoken = label.querySelector('.sr-only')
    typed = label.querySelector('.cue-label__typed')
  }
  let typing = 0
  let shown = ''
  const setRaw = (raw: string) => {
    if (!typed || !spoken || raw === shown) return
    shown = raw
    spoken.textContent = raw
    // "# BRIEF.md" reads left to right in Arabic too, or its "#" lands at the wrong end
    typed.dir = /[\u0600-\u06FF]/.test(raw) ? 'rtl' : 'ltr'
    clearInterval(typing)
    if (reduce.matches) {
      typed.textContent = raw
      return
    }
    let n = 0
    typed.textContent = ''
    typing = window.setInterval(() => {
      n += 1
      typed!.textContent = raw.slice(0, n)
      if (n >= raw.length) clearInterval(typing)
    }, 32)
  }
  setRaw(chapters[0]?.dataset.raw ?? '# BRIEF.md')

  const indexLinks = indexList ? [...indexList.querySelectorAll<HTMLAnchorElement>('a')] : []
  const markIndex = (k: number) => indexLinks.forEach((a, i) => (i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')))

  // ---------- fields, wipes and parallax (rebuilt when the mode changes)
  let triggers: ScrollTrigger[] = []
  let tweens: gsap.core.Tween[] = []
  const build = (rich: boolean) => {
    triggers.forEach((t) => t.kill())
    tweens.forEach((t) => t.kill())
    triggers = []
    tweens = []
    chapters.forEach((chapter, k) => {
      // Which chapter is on show (both modes): its heading goes to the top bar
      triggers.push(
        ScrollTrigger.create({
          trigger: chapter,
          start: 'top 55%',
          end: 'bottom 55%',
          onToggle: (self) => {
            if (!self.isActive) return
            setRaw(chapter.dataset.raw ?? '')
            markIndex(k)
          },
        }),
      )
      const wipe = chapter.querySelector<HTMLElement>('.brief__wipe')
      if (!rich || !wipe) return
      if (!reduce.matches) {
        const origin = () => {
          const object = chapter.querySelector<HTMLElement>('.brief__object--1')
          const box = chapter.getBoundingClientRect()
          if (!object || !box.width) return
          const o = object.getBoundingClientRect()
          chapter.style.setProperty('--ox', `${((o.left + o.width / 2 - box.left) / box.width) * 100}%`)
          chapter.style.setProperty('--oy', `${((o.top + o.height / 2 - box.top) / box.height) * 100}%`)
        }
        const grow = (p: number) => chapter.style.setProperty('--r', `${(p * 145).toFixed(2)}%`)
        triggers.push(
          ScrollTrigger.create({
            trigger: chapter,
            start: 'top bottom',
            end: WIPE_END,
            onRefresh: (self) => {
              origin()
              grow(self.progress)
            },
            onUpdate: (self) => grow(self.progress),
          }),
        )
      }
    })
    if (rich && !reduce.matches) {
      root.querySelectorAll<HTMLElement>('.brief__object').forEach((object, i) => {
        const chapter = object.closest('.brief__chapter')
        tweens.push(
          gsap.fromTo(
            object,
            { y: i % 2 ? -30 : 50 },
            { y: i % 2 ? 40 : -50, ease: 'none', scrollTrigger: { trigger: chapter, start: 'top bottom', end: 'bottom top', scrub: true } },
          ),
        )
      })
    }
    if (!rich) chapters.forEach((chapter) => ['--r', '--ox', '--oy'].forEach((p) => chapter.style.removeProperty(p)))
    ScrollTrigger.refresh()
  }

  // ---------- Plain text
  let plain = store.get(PLAIN_KEY) === '1'
  const apply = () => {
    root.classList.toggle('is-rich', !plain)
    root.classList.toggle('is-plain', plain)
    plainButton?.setAttribute('aria-pressed', String(plain))
    numberLines()
    build(!plain)
  }
  plainButton?.addEventListener('click', () => {
    // Keep the reader on the same chapter
    const here = chapters.find((c) => c.getBoundingClientRect().bottom > innerHeight * 0.4)
    plain = !plain
    store.set(PLAIN_KEY, plain ? '1' : '0')
    apply()
    here?.scrollIntoView({ block: 'start', behavior: 'instant' })
  })

  // ---------- Contents
  const closeIndex = () => {
    if (!indexList || indexList.hidden) return
    indexList.hidden = true
    indexButton?.setAttribute('aria-expanded', 'false')
  }
  indexButton?.addEventListener('click', () => {
    if (!indexList) return
    indexList.hidden = !indexList.hidden
    indexButton.setAttribute('aria-expanded', String(!indexList.hidden))
    if (!indexList.hidden) (indexList.querySelector<HTMLAnchorElement>('[aria-current]') ?? indexLinks[0])?.focus()
  })
  indexLinks.forEach((a) => a.addEventListener('click', closeIndex))
  document.addEventListener('click', (event) => {
    if (indexList && !indexList.hidden && !(event.target as Element).closest('.brief__index')) closeIndex()
  })

  // ---------- Watch: scrolls at reading speed
  const words = text.textContent?.trim().split(/\s+/).length ?? 800
  let watching = false
  let paused = false
  let raf = 0
  let last = 0
  let carry = 0
  const showWatch = () => {
    if (!watchButton) return
    const running = watching && !paused
    watchButton.setAttribute('aria-pressed', String(running))
    watchButton.textContent = (running ? watchButton.dataset.labelPause : watchButton.dataset.labelPlay) ?? ''
  }
  const step = (now: number) => {
    if (!watching || paused) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    const range = document.documentElement.scrollHeight - innerHeight
    carry += (range / (words / (WPM / 60))) * dt
    const move = Math.floor(carry)
    if (move > 0) {
      carry -= move
      window.scrollTo({ top: scrollY + move, behavior: 'instant' })
    }
    if (scrollY >= range - 2) return stopWatch()
    raf = requestAnimationFrame(step)
  }
  const run = () => {
    paused = false
    last = performance.now()
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(step)
    showWatch()
  }
  const pause = () => {
    paused = true
    cancelAnimationFrame(raf)
    showWatch()
  }
  function stopWatch() {
    watching = false
    paused = false
    cancelAnimationFrame(raf)
    showWatch()
  }
  watchButton?.addEventListener('click', () => {
    if (!watching) {
      watching = true
      if (scrollY >= document.documentElement.scrollHeight - innerHeight - 2) window.scrollTo({ top: 0, behavior: 'instant' })
      run()
    } else if (paused) run()
    else pause()
  })
  // The reader's own scrolling takes over
  const takeOver = () => watching && !paused && pause()
  addEventListener('wheel', takeOver, { passive: true })
  addEventListener('touchstart', takeOver, { passive: true })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeIndex()
      if (watching) stopWatch()
      return
    }
    if (event.key !== ' ' || !watching) return
    const target = event.target as Element
    if (target.closest('button, a, input, textarea, select, summary')) return
    event.preventDefault()
    if (paused) run()
    else pause()
  })

  // ---------- start
  apply()
  // The chapters grow when they become fields: a link to a chapter (#ch-05) lands on it again once the page has settled
  const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null
  if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' })
  void document.fonts?.ready.then(() => {
    numberLines()
    ScrollTrigger.refresh()
    if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' })
  })
  let resizing = 0
  addEventListener('resize', () => {
    clearTimeout(resizing)
    resizing = window.setTimeout(numberLines, 150)
  })
  reduce.addEventListener('change', apply)
  // Printing shows the plain article
  addEventListener('beforeprint', () => root.classList.remove('is-rich'))
  addEventListener('afterprint', () => root.classList.toggle('is-rich', !plain))
}
