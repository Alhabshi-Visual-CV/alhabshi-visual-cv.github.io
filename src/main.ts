// Runs on every page. Page-specific behaviour is loaded only where its markup exists.
import { initEgg } from './components/egg.ts'
import { initLangSwitch } from './components/lang.ts'
import { initSitePlan } from './components/siteplan.ts'
import { initSound } from './components/sound.ts'
import { initStamps } from './components/stamps.ts'
import { initTopbar } from './components/topbar.ts'

// A computer the walk found slow earlier in this visit stays lite (route.ts, watchFrames)
try {
  if (sessionStorage.getItem('ros:lite')) document.documentElement.classList.add('is-lite')
} catch {
  /* storage off */
}

initTopbar()
initSound()
initSitePlan()
initLangSwitch()
initStamps()
initEgg()

const gate = document.querySelector<HTMLElement>('[data-gate]')
if (gate) void import('./components/gate.ts').then(({ initGate }) => initGate(gate))

const brief = document.querySelector<HTMLElement>('[data-brief]')
if (brief) void import('./components/brief.ts').then(({ initBrief }) => initBrief(brief))

const route = document.querySelector<HTMLElement>('[data-route]')
if (route) {
  void import('./components/route.ts').then(({ initRoute }) => initRoute(route))
  void import('./components/watch.ts').then(({ initWatch }) => initWatch(route))
}
