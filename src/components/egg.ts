// A small hidden thing (C09): typing 2034 anywhere (Western or Arabic digits) goes to CUE 08 and lights the stadium on
// the horizon, the year Saudi Arabia hosts the FIFA World Cup. On other pages it opens the Route at CUE 08 first.
const CODE = '2034'
const FLAG = 'ros:2034'

const latin = (key: string) => {
  const eastern = '٠١٢٣٤٥٦٧٨٩'.indexOf(key)
  return eastern >= 0 ? String(eastern) : key
}

export function initEgg(): void {
  const route = document.querySelector<HTMLElement>('[data-route]')
  const light = () => {
    document.documentElement.classList.add('is-2034')
    const event = new CustomEvent('route:go', { cancelable: true, detail: { id: '08' } })
    document.dispatchEvent(event)
    if (!event.defaultPrevented) document.getElementById('cue-08')?.scrollIntoView({ block: 'start' })
  }

  try {
    if (route && sessionStorage.getItem(FLAG)) {
      sessionStorage.removeItem(FLAG)
      document.documentElement.classList.add('is-2034')
    }
  } catch {
    /* storage blocked: the stadium stays dark */
  }

  let typed = ''
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if ((event.target as Element).closest('input, textarea, select, [contenteditable]')) return
    const key = event.key.length === 1 ? latin(event.key) : ''
    if (!/^[0-9]$/.test(key)) {
      typed = ''
      return
    }
    typed = (typed + key).slice(-CODE.length)
    if (typed !== CODE) return
    typed = ''
    if (route) return light()
    const home = document.querySelector<HTMLAnchorElement>('.topbar__home')
    if (!home) return
    try {
      sessionStorage.setItem(FLAG, '1')
    } catch {
      /* the jump still works */
    }
    location.href = `${home.href.split('#')[0]}#cue-08`
  })
}
