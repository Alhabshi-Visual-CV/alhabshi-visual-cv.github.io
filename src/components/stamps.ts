// All Access stamps (C09): every cue visited puts a gold seal on the badge. Three badges show them: the mini badge in
// the top bar (every page), the full badge at the Gate and the row at CUE 08. Visits come from visited.ts (the Site
// Plan marks them as the walk or the cue stack reaches each cue). With all eight, CUE 08 says "All Access unlocked",
// gently, in the caption; nothing blocks the page.
import { arDigits } from '../render/i18n.ts'
import { visitedCues } from './visited.ts'

const CUES = ['01', '02', '03', '04', '05', '06', '07', '08']

export function initStamps(): void {
  const slots = [...document.querySelectorAll<HTMLElement>('[data-stamp]')]
  const labels = [...document.querySelectorAll<HTMLElement>('[data-stamps-label]')]
  const row = document.querySelector<HTMLElement>('[data-run-stamps]')
  const unlocked = row?.querySelector<HTMLElement>('[data-unlocked]')
  if (!slots.length) return
  const ar = document.documentElement.lang === 'ar'
  const digits = (n: number) => (ar ? arDigits(String(n)) : String(n))

  const show = (fresh?: string) => {
    const seen = visitedCues()
    for (const slot of slots) {
      const on = seen.has(slot.dataset.stamp!)
      slot.classList.toggle('is-stamped', on)
      if (fresh && slot.dataset.stamp === fresh) {
        slot.classList.remove('is-new')
        void slot.offsetWidth // restart the stamp animation
        slot.classList.add('is-new')
      }
    }
    const count = CUES.filter((id) => seen.has(id)).length
    for (const label of labels) label.textContent = (label.dataset.template ?? '').replace('{n}', digits(count))
    return count === CUES.length
  }

  // The moment: at CUE 08 with all eight stamps, the row glows and says so (once per visit to CUE 08)
  const unlock = (animate: boolean) => {
    if (!row || !unlocked || !unlocked.hidden) return
    row.classList.add('is-complete')
    if (animate) row.classList.add('is-unlocking')
    unlocked.hidden = false
  }

  if (show()) unlock(false)
  document.addEventListener('ros:visited', (event) => {
    const { id } = (event as CustomEvent<{ id: string }>).detail
    if (show(id) && id === '08') unlock(true)
  })
  // Reaching CUE 08 again after the last stamp came from elsewhere
  document.addEventListener('route:cue', (event) => {
    if ((event as CustomEvent<{ id: string }>).detail.id === '08' && show()) unlock(true)
  })
}
