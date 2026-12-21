// The language switch keeps the visitor's place (C08): the same cue on the Route, the same chapter of the Brief,
// the same section of the Record. The walk reports its cue (route:here); everywhere else the part in view counts.

/** The parts of a page that the other language has under the same id. */
const PLACES = '.cues > .cue[id], .brief__chapter[id], .record__section[id]'

export function initLangSwitch(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.pill--lang')]
  if (!links.length) return
  let walkHere: string | null = null
  document.addEventListener('route:here', (event) => {
    walkHere = (event as CustomEvent<{ id: string }>).detail.id
  })

  const place = (): string => {
    if (document.querySelector('.route.is-walk')) return walkHere && walkHere !== '00' ? `#cue-${walkHere}` : ''
    let found = ''
    for (const el of document.querySelectorAll<HTMLElement>(PLACES)) {
      if (el.getBoundingClientRect().top <= innerHeight * 0.4) found = `#${el.id}`
    }
    return found
  }
  const update = (link: HTMLAnchorElement) => {
    const url = new URL(link.href, location.href)
    url.hash = place()
    link.href = url.href
  }
  for (const link of links) {
    // Before the browser follows the link (click, middle click, keyboard) and before it shows the address
    for (const type of ['pointerenter', 'focus', 'pointerdown', 'click']) link.addEventListener(type, () => update(link))
  }
}
