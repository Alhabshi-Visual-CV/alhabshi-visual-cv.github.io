// Top bar behaviour: mobile menu and opening the Site Plan dialog (its map: siteplan.ts). The markup is rendered at build time.

export function initTopbar(): void {
  const menuButton = document.querySelector<HTMLButtonElement>('[data-menu-toggle]')
  const panel = document.getElementById('topbar-panel')
  const sitePlan = document.getElementById('site-plan') as HTMLDialogElement | null

  const setMenu = (open: boolean) => {
    if (!menuButton || !panel) return
    menuButton.setAttribute('aria-expanded', String(open))
    panel.hidden = !open
  }

  menuButton?.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'))

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuButton?.getAttribute('aria-expanded') === 'true') {
      setMenu(false)
      menuButton.focus()
    }
  })

  // Leaving the narrow layout (menu below 70rem, as in topbar.css) closes the menu so it never reappears stale.
  matchMedia('(min-width: 70rem)').addEventListener('change', (event) => {
    if (event.matches) setMenu(false)
  })

  if (!sitePlan) return

  let opener: HTMLElement | null = null

  document.querySelectorAll<HTMLButtonElement>('[data-open-siteplan]').forEach((button) => {
    button.addEventListener('click', () => {
      // The mobile menu closes as the dialog opens, so focus returns to the menu button instead of a hidden item.
      opener = button.closest('#topbar-panel') ? menuButton : button
      setMenu(false)
      sitePlan.showModal()
      // siteplan.ts sizes the map now that it is visible, then focus goes to where the visitor is
      sitePlan.dispatchEvent(new CustomEvent('siteplan:open'))
      sitePlan.querySelector<HTMLElement>('[aria-current="location"]')?.focus({ preventScroll: true })
    })
  })

  sitePlan.addEventListener('close', () => {
    opener?.focus()
    opener = null
  })

  // Click on the backdrop closes; following a link to a cue on this page closes too.
  sitePlan.addEventListener('click', (event) => {
    if (event.target === sitePlan) sitePlan.close()
    if ((event.target as Element).closest('a[href^="#"]')) sitePlan.close()
  })
}
