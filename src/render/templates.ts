// Build-time HTML for every page. All visible text comes from /content.
import { marked } from 'marked'
import type { AssetFile, Confirmable, Content, Cue, CueExtra, Lang, L10n, PageId, RecordEntry, RecordSection, SkyPreset } from './content.ts'
import { formatDate, formatRange, num, pick, translator } from './i18n.ts'
import { WALK_MEDIA } from './media.ts'
import { CAMERA_SVG, CLICKER_SVG, CLOSE_SVG, DALLAH_SVG, FIT_SVG, LEAF_PATH, MENU_SVG, NEXT_SVG, PIN_SVG, PLAY_SVG, PREV_SVG, ROSHAN_SVG, SEAL_SVG, SOUND_OFF_SVG, SOUND_ON_SVG, STAMP_SVG } from './icons.ts'

export interface PageCtx {
  lang: Lang
  page: PageId
  base: string
  /** Dev server: show entries that still need confirmation, outlined. Build: leave them out. */
  dev: boolean
  content: Content
}

export const esc = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** A line of text in the page's language, ready for HTML. On Arabic pages an English title that ends in a question mark is
 *  isolated: in a right to left line its "?" would otherwise jump to the other end of the title. */
export function line(lang: Lang, text: string): string {
  const html = esc(num(lang, text))
  return lang === 'ar' ? html.replace(/[A-Za-z][A-Za-z0-9&;,:'’ .-]*\?/g, (title) => `<bdi lang="en">${title}</bdi>`) : html
}

export function pageHref(ctx: PageCtx, page: PageId, lang: Lang = ctx.lang): string {
  return ctx.base + (lang === 'ar' ? 'ar/' : '') + (page === 'route' ? '' : `${page}/`)
}

function cvLink(ctx: PageCtx) {
  const t = translator(ctx.content, ctx.lang)
  const pdf = ctx.content.cvPdf
  return pdf
    ? { href: ctx.base + pdf, label: t('nav.cv'), attrs: ' type="application/pdf"' }
    : { href: pageHref(ctx, 'record'), label: t('nav.cvShort'), attrs: '' }
}

/** Returns attributes for an entry that needs confirmation, or null when it must be left out of a production build. */
function confirmAttrs(ctx: PageCtx, item: Confirmable): string | null {
  if (!item.confirm) return ''
  if (!ctx.dev) return null
  const t = translator(ctx.content, ctx.lang)
  return ` data-confirm title="${esc(`${t('dev.confirm')} ${item._check ?? ''}`.trim())}"`
}

function skyStyle(sky: SkyPreset): string {
  return `--sky-top:${sky.top};--sky-mid:${sky.mid};--sky-horizon:${sky.horizon}`
}

function cueLabelHtml(ctx: PageCtx, cue: Cue): string {
  const t = translator(ctx.content, ctx.lang)
  return `<span class="cue-label__id">${esc(t('cue'))} ${num(ctx.lang, cue.id)}</span><span class="cue-label__sep" aria-hidden="true"> ${esc(t('sep'))} </span><span class="cue-label__time">${num(ctx.lang, cue.time)}</span><span class="cue-label__sep cue-label__sep--name" aria-hidden="true"> ${esc(t('sep'))} </span><span class="cue-label__name">${esc(pick(ctx.lang, cue.label))}</span>`
}

/** A page's top bar label ("RECORD · Academic CV"): the part before " · " is kept on phones, the rest is dropped there
 *  like a cue's name, so the label never ends in an ellipsis. */
function pageLabelHtml(text: string): string {
  const at = text.indexOf(' · ')
  // "# BRIEF.md" is raw Markdown: left to right in Arabic too, or its "#" lands at the wrong end
  if (at < 0) return `<span class="cue-label__id"><bdi dir="ltr">${esc(text)}</bdi></span>`
  return `<span class="cue-label__id">${esc(text.slice(0, at))}</span><span class="cue-label__sep cue-label__sep--name" aria-hidden="true"> · </span><span class="cue-label__name">${esc(text.slice(at + 3))}</span>`
}

/* ---------- head ---------- */

/** The site's address for canonical links, hreflang, Open Graph and the sitemap: SITE_URL at build time (the deploy
 *  workflow sets it, C11), else profile.website (https://alhabshi-visual-cv.github.io) unless marked "confirm". */
export function siteOrigin(ctx: PageCtx): string {
  if (ctx.dev) return ''
  const env = (typeof process !== 'undefined' && process.env.SITE_URL) || ''
  if (env) return env.replace(/\/$/, '')
  const site = ctx.content.profile.website
  return confirmAttrs(ctx, site) === null ? '' : site.url.replace(/\/$/, '')
}

/** hreflang alternates and Open Graph, per language (C08). The share image comes in C10. */
function renderAlternates(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const origin = siteOrigin(ctx)
  const url = (lang: Lang) => `${origin}${pageHref(ctx, ctx.page, lang)}`
  const locale: Record<Lang, string> = { en: 'en_US', ar: 'ar_SA' }
  const other: Lang = ctx.lang === 'ar' ? 'en' : 'ar'
  const image = `${origin}${ctx.base}og/${ctx.lang}-${ctx.page}.jpg`
  const imageAlt = t('og.alt').replace('{title}', t(`pages.${ctx.page}.title`))
  return [
    `<link rel="alternate" hreflang="en" href="${url('en')}" vite-ignore />`,
    `<link rel="alternate" hreflang="ar" href="${url('ar')}" vite-ignore />`,
    `<link rel="alternate" hreflang="x-default" href="${url('en')}" vite-ignore />`,
    origin ? `<link rel="canonical" href="${url(ctx.lang)}" vite-ignore />` : '',
    `<meta property="og:type" content="${ctx.page === 'record' ? 'profile' : 'website'}" />`,
    `<meta property="og:site_name" content="${esc(pick(ctx.lang, ctx.content.profile.name))} · ${esc(t('runOfShow'))}" />`,
    `<meta property="og:title" content="${esc(t(`pages.${ctx.page}.title`))}" />`,
    `<meta property="og:description" content="${esc(t(`pages.${ctx.page}.description`))}" />`,
    `<meta property="og:locale" content="${locale[ctx.lang]}" />`,
    `<meta property="og:locale:alternate" content="${locale[other]}" />`,
    origin ? `<meta property="og:url" content="${url(ctx.lang)}" />` : '',
    // Share card (C10): v17 with the page title, made by scripts/og.mjs
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(t(`pages.${ctx.page}.title`))}" />`,
    `<meta name="twitter:description" content="${esc(t(`pages.${ctx.page}.description`))}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${esc(imageAlt)}" />`,
  ]
    .filter(Boolean)
    .join('\n    ')
}

export function renderHead(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  return `
    <title>${esc(t(`pages.${ctx.page}.title`))}</title>
    <meta name="description" content="${esc(t(`pages.${ctx.page}.description`))}" />
    ${renderAlternates(ctx)}
    ${headIcons(ctx)}
    <script>document.documentElement.classList.replace('no-js', 'js')</script>`
}

function headIcons(ctx: PageCtx): string {
  return `<meta name="theme-color" content="#14213D" />
    <link rel="icon" href="${ctx.base}favicon.ico" sizes="16x16 32x32 48x48" />
    <link rel="icon" href="${ctx.base}icon-192.png" type="image/png" sizes="192x192" />
    <link rel="apple-touch-icon" href="${ctx.base}apple-touch-icon.png" />
    <link rel="manifest" href="${ctx.base}site.webmanifest" />`
}

/* ---------- 404.html: one page for every wrong address, so it speaks both languages ---------- */

export function renderNotFoundHead(ctx: PageCtx): string {
  return `
    <title>${esc(translator(ctx.content, 'en')('notFound.pageTitle'))}</title>
    <meta name="robots" content="noindex" />
    ${headIcons(ctx)}`
}

export function renderNotFound(ctx: PageCtx): string {
  const card = (lang: Lang) => {
    const c = { ...ctx, lang }
    const t = translator(ctx.content, lang)
    const cv = cvLink(c)
    const heading = lang === 'en' ? 'h1' : 'h2'
    return `
        <section class="notfound__card" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-title="${esc(t('notFound.pageTitle'))}">
          <${heading}>${esc(t('notFound.title'))}</${heading}>
          <p>${esc(t('notFound.text'))}</p>
          <ul role="list">
            <li><a class="pill pill--primary" href="${pageHref(c, 'route')}">${esc(t('notFound.start'))}</a></li>
            <li><a class="pill" href="${pageHref(c, 'record')}">${esc(t('nav.record'))}</a></li>
            <li><a class="pill" href="${pageHref(c, 'brief')}">${esc(t('skip.statement'))}</a></li>
            <li><a class="pill" href="${cv.href}"${cv.attrs}>${esc(cv.label)}</a></li>
          </ul>
        </section>`
  }
  // A wrong address under /ar/ puts the Arabic card first (<html lang> stays: the fonts of both cards follow it)
  return `
    <main class="notfound" id="main" style="${skyStyle(ctx.content.skyPresets[ctx.content.cues[0].sky])}">
      <div class="notfound__badge">
        ${picture(ctx, 'v16_03', '11rem', 'notfound__picture')}
        <p class="notfound__code">404</p>
      </div>
      <div class="notfound__cards">${card('en')}${card('ar')}
      </div>
    </main>
    <script>
      if (location.pathname.startsWith('${ctx.base}ar/')) {
        const cards = document.querySelector('.notfound__cards')
        const arabic = cards.querySelector('[lang="ar"]')
        cards.prepend(arabic)
        document.documentElement.dir = 'rtl'
        document.title = arabic.dataset.title
      }
    </script>`
}

/* ---------- skip links, top bar, footer, site plan ---------- */

export function renderSkipLinks(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const cv = ctx.page === 'record' ? '#record' : pageHref(ctx, 'record')
  const statement = ctx.page === 'brief' ? '#text' : pageHref(ctx, 'brief')
  const cvLink = `<a class="skip-link" href="${cv}">${esc(t('skip.cv'))}</a>`
  // On The Brief the first focusable element is "Skip to the text" (C06)
  if (ctx.page === 'brief') return `
    <div class="skip-links">
      <a class="skip-link" href="#text">${esc(t('brief.skip'))}</a>
      ${cvLink}
    </div>`
  return `
    <div class="skip-links">
      ${cvLink}
      <a class="skip-link" href="${statement}">${esc(t('skip.statement'))}</a>
    </div>`
}

/** The eight All Access stamp slots (C09), one per cue; stamps.ts fills the ones visited. */
function stampSlots(ctx: PageCtx, seal = true): string {
  return ctx.content.cues
    .slice(1)
    .map((cue) => `<li class="stamp" data-stamp="${cue.id}">${seal ? `${SEAL_SVG}<span>${num(ctx.lang, cue.id)}</span>` : ''}</li>`)
    .join('')
}

/** "All Access stamps: n of 8 collected", with n filled in (stamps.ts updates it). */
function stampsLabel(ctx: PageCtx): string {
  return translator(ctx.content, ctx.lang)('gate.stamps').replace('{n}', num(ctx.lang, '0'))
}

export function renderTopbar(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const other: Lang = ctx.lang === 'en' ? 'ar' : 'en'
  const cv = cvLink(ctx)
  const label =
    ctx.page === 'route'
      ? cueLabelHtml(ctx, ctx.content.cues[0])
      : pageLabelHtml(t(`pages.${ctx.page}.cue`))
  const current = (page: PageId) => (ctx.page === page ? ' aria-current="page"' : '')
  const langLink = `<a class="pill pill--lang" href="${pageHref(ctx, ctx.page, other)}" hreflang="${other}"><span class="sr-only">${esc(t('nav.langSwitch'))} </span><span lang="ar">ع</span> / <span lang="en">EN</span></a>`
  const sitePlanButton = `<button type="button" class="pill" data-open-siteplan aria-haspopup="dialog" aria-controls="site-plan">${esc(t('nav.sitePlan'))}</button>`
  const watchButton = `<button type="button" class="pill" data-watch-run>${PLAY_SVG}${esc(t('watch.run'))}</button>`
  const soundButton = `<button type="button" class="pill pill--icon" data-sound-toggle aria-pressed="false"><span class="sound-on">${SOUND_ON_SVG}</span><span class="sound-off">${SOUND_OFF_SVG}</span><span class="sr-only">${esc(t('nav.sound'))}</span></button>`

  return `
    <header class="topbar" data-topbar>
      <a class="topbar__home" href="${pageHref(ctx, 'route')}" aria-label="${esc(t('nav.home'))}">${DALLAH_SVG}</a>
      <a class="mini-badge js-only" href="${ctx.page === 'route' ? '#cue-00' : pageHref(ctx, 'route')}" title="${esc(t('stamps.toGate'))}" data-mini-badge><span class="sr-only" data-stamps-label data-template="${esc(t('gate.stamps'))}">${esc(stampsLabel(ctx))}</span><ol role="list" aria-hidden="true">${stampSlots(ctx, false)}</ol></a>
      <p class="topbar__cue cue-label" id="cue-label" aria-live="polite">${label}</p>
      <nav class="topbar__nav" aria-label="${esc(t('nav.label'))}">
        <ul class="topbar__list" role="list">
          <li class="topbar__extra js-only">${sitePlanButton}</li>
          ${ctx.page === 'route' ? `<li class="topbar__extra js-only">${watchButton}</li>` : ''}
          <li class="topbar__brief"><a class="pill" href="${pageHref(ctx, 'brief')}"${current('brief')}>${esc(t('nav.brief'))}</a></li>
          <li><a class="pill pill--primary" href="${cv.href}"${cv.attrs}${current('record')}>${esc(cv.label)}</a></li>
          <li class="topbar__extra js-only">${soundButton}</li>
          <li class="topbar__lang">${langLink}</li>
        </ul>
      </nav>
      <button type="button" class="topbar__menu js-only" data-menu-toggle aria-expanded="false" aria-controls="topbar-panel">
        <span class="topbar__menu-open">${MENU_SVG}</span><span class="topbar__menu-close">${CLOSE_SVG}</span>
        <span class="sr-only">${esc(t('nav.menu'))}</span>
      </button>
      <div class="topbar__panel" id="topbar-panel" hidden>
        <ul class="topbar__panel-list" role="list">
          <li>${sitePlanButton}</li>
          ${ctx.page === 'route' ? `<li class="js-only">${watchButton}</li>` : ''}
          <li><a class="pill" href="${pageHref(ctx, 'record')}"${current('record')}>${esc(t('nav.record'))}</a></li>
          <li class="js-only">${soundButton}</li>
          <li class="topbar__panel-lang">${langLink}</li>
        </ul>
      </div>
    </header>`
}

export function renderFooter(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const p = ctx.content.profile
  const current = (page: PageId) => (ctx.page === page ? ' aria-current="page"' : '')
  return `
    <footer class="site-footer">
      <div class="site-footer__inner">
        <nav class="site-footer__nav" aria-label="${esc(t('footer.pages'))}">
          <ul role="list">
            <li><a href="${pageHref(ctx, 'route')}"${current('route')}>${esc(t('sections.route'))}</a></li>
            <li><a href="${pageHref(ctx, 'brief')}"${current('brief')}>${esc(t('sections.brief'))}</a></li>
            <li><a href="${pageHref(ctx, 'record')}"${current('record')}>${esc(t('sections.record'))}</a></li>
          </ul>
        </nav>
        <ul class="site-footer__contact" role="list">
          <li><span class="site-footer__k">${esc(t('contact.email'))}</span> <a href="mailto:${p.email}" dir="ltr">${esc(p.email)}</a></li>
          <li><span class="site-footer__k">${esc(t('contact.linkedin'))}</span> <a href="${p.linkedin}" rel="me noopener" dir="ltr">linkedin.com/in/salem-alhabshi</a></li>
        </ul>
        <p class="site-footer__disclaimer">${esc(pick(ctx.lang, p.disclaimer))}</p>
      </div>
    </footer>
    ${renderSitePlan(ctx)}`
}

/** The Site Plan (C05): the painted map (v14) with each cue's landmark (v15) on its clearing, from content/siteplan.json.
 *  Every landmark is a link with a plain text label, in cue order, so the map is also an ordered list of links; two more
 *  entries on the map edge lead to the Brief and the Record. The dialog is closed (display: none) until opened, so its
 *  lazy images load only then. src/components/siteplan.ts adds "You are here", visited stamps, and pan and zoom.
 *  The map is geography, so it is not mirrored in Arabic: positions here are physical (left and top). */
function renderSitePlan(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const plan = ctx.content.siteplan
  const routeHref = ctx.page === 'route' ? '' : pageHref(ctx, 'route')
  const cues = new Map(ctx.content.cues.map((cue) => [cue.id, cue]))
  const spots = plan.spots
    .map((spot) => {
      const cue = cues.get(spot.cue)
      if (!cue) return ''
      return `
            <li class="siteplan__spot" style="--x:${spot.x};--y:${spot.y};--d:${spot.d}" data-spot="${cue.id}">
              <a href="${routeHref}#cue-${cue.id}">
                <span class="siteplan__label"><span class="siteplan__num">${esc(t('cue'))} ${num(ctx.lang, cue.id)} ${esc(t('sep'))} ${num(ctx.lang, cue.time)}</span> <span class="siteplan__name">${esc(pick(ctx.lang, cue.label))}</span></span>
                ${picture(ctx, spot.icon, '(max-width: 48rem) 150px, 120px', 'siteplan__icon', '', true)}
                <span class="siteplan__visited" data-visited hidden>${STAMP_SVG}<span class="sr-only">, ${esc(t('siteplan.visited'))}</span></span>
              </a>
            </li>`
    })
    .join('')
  const page = (key: 'brief' | 'record') =>
    `<li class="siteplan__page" style="--x:${plan.pages[key].x};--y:${plan.pages[key].y}" data-spot="${key}"><a class="pill pill--primary" href="${pageHref(ctx, key)}">${esc(t(`sections.${key}`))}</a></li>`
  return `
    <dialog class="siteplan" id="site-plan" aria-labelledby="site-plan-title" data-siteplan>
      <div class="siteplan__inner">
        <div class="siteplan__head">
          <h2 id="site-plan-title">${esc(t('sections.sitePlan'))}</h2>
          <div class="siteplan__zoom" role="group" aria-label="${esc(t('siteplan.zoomIn'))} / ${esc(t('siteplan.zoomOut'))}">
            <button class="siteplan__tool" type="button" data-zoom="in"><span aria-hidden="true">+</span><span class="sr-only">${esc(t('siteplan.zoomIn'))}</span></button>
            <button class="siteplan__tool" type="button" data-zoom="out"><span aria-hidden="true">&minus;</span><span class="sr-only">${esc(t('siteplan.zoomOut'))}</span></button>
            <button class="siteplan__tool" type="button" data-zoom="fit">${FIT_SVG}<span class="sr-only">${esc(t('siteplan.fit'))}</span></button>
          </div>
          <form method="dialog"><button class="siteplan__close" type="submit">${CLOSE_SVG}<span class="sr-only">${esc(t('nav.close'))}</span></button></form>
        </div>
        <div class="siteplan__viewport" data-viewport>
          <div class="siteplan__map" data-map>
            ${picture(ctx, plan.map, '(max-width: 48rem) 1200px, min(100vw, 1200px)', 'siteplan__paper', '', true)}
            <ol class="siteplan__spots" role="list">${spots}
            </ol>
            <ul class="siteplan__pages" role="list" aria-label="${esc(t('siteplan.pages'))}">
              ${page('brief')}
              ${page('record')}
            </ul>
            <p class="siteplan__here" data-here hidden>${PIN_SVG}<span>${esc(t('siteplan.youAreHere'))}</span></p>
          </div>
        </div>
        <p class="siteplan__hint">${esc(t('siteplan.hint'))}</p>
      </div>
    </dialog>`
}

/* ---------- page bodies ---------- */

/** Minutes between the lines of one cue, as on a real run of show sheet. */
const LINE_STEP = 5

/** Each line of a cue gets its own time: the cue's time, then LINE_STEP minutes later each, always before the next cue
 *  (or midnight, for the last one). Fails the build if a cue has more lines than minutes left before the next. */
function lineTimes(start: string, next: string | null, count: number): string[] {
  const minutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    return h * 60 + m
  }
  const from = minutes(start)
  const room = (next ? minutes(next) : 24 * 60) - from
  const step = Math.min(LINE_STEP, Math.floor(room / count))
  if (count > 1 && step < 1) throw new Error(`The cue at ${start} has ${count} lines but only ${room} minute(s) before the next cue. Give it fewer lines.`)
  const pad = (n: number) => String(n).padStart(2, '0')
  return Array.from({ length: count }, (_, i) => {
    const m = from + i * step
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
  })
}

export function renderMain(ctx: PageCtx): string {
  if (ctx.page === 'brief') return renderBrief(ctx)
  if (ctx.page === 'record') return renderRecord(ctx)
  return renderRoute(ctx)
}

/** Gate + Route. The cue stack below is the layout without JavaScript, with reduced motion and in print.
 *  src/components/route.ts turns it into the horizontal walk (C03) and reuses the same cards as captions. */
function renderRoute(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const { cues, skyPresets } = ctx.content
  const [gate, ...stops] = cues
  const recordHref = pageHref(ctx, 'record')
  const entries = new Map(
    Object.values(recordEntries(ctx))
      .flat()
      .map((e) => [e.item.id, e]),
  )

  const cueCard = (cue: Cue) => {
    const sky = skyPresets[cue.sky]
    const text = ctx.lang === 'ar' ? cue.lines.ar : cue.lines.en
    const times = lineTimes(cue.time, cues[cues.indexOf(cue) + 1]?.time ?? null, text.length)
    const lines = text.map((words, i) => `<li><span class="cue__tc">${num(ctx.lang, times[i])}</span> ${line(ctx.lang, words)}</li>`).join('')
    const closing =
      cue.id === '08'
        ? `${renderClosing(ctx)}
          <div class="run-stamps js-only" data-run-stamps>
            <ol class="run-stamps__list" role="list" aria-hidden="true">${stampSlots(ctx)}</ol>
            <p class="run-stamps__text" data-stamps-label data-template="${esc(t('gate.stamps'))}">${esc(stampsLabel(ctx))}</p>
            <p class="run-stamps__unlocked" role="status" data-unlocked hidden>${esc(t('stamps.unlocked'))}</p>
          </div>`
        : ''
    // Brief 4.5: official files only, small, never inside the paintings. Shown once Salem adds the file.
    const logos = cue.logos.map((id) => logoImg(ctx, id, 'cue__logo')).join('')
    const details = cue.record
      .map((id) => entries.get(id))
      .map((e) => (e ? entryHtml(ctx, e, { tag: 'li', heading: 'h4', link: recordHref }) : ''))
      .join('')
    const hasDetails = details.trim() !== ''
    const kind = cue.scene ? ctx.content.assets[cue.scene]?.kind : undefined
    const scene = cue.scene
      ? picture(ctx, cue.scene, kind === 'landmark' ? '(min-width: 64rem) 22rem, 60vw' : '(min-width: 64rem) 56rem, 92vw', `cue__scene cue__scene--${kind}`, '', true, WALK_MEDIA)
      : ''
    return `
      <li class="cue" id="cue-${cue.id}" style="${skyStyle(sky)}" data-ink="${sky.ink}">
        ${scene}
        <article class="cue__card" aria-labelledby="cue-${cue.id}-title">
          <p class="cue__stamp">${cueLabelHtml(ctx, cue)}<span class="cue__place"> ${esc(t('sep'))} ${esc(pick(ctx.lang, cue.place))}</span></p>
          <h3 class="cue__title" id="cue-${cue.id}-title">${esc(pick(ctx.lang, cue.title))}</h3>
          ${cue.lede ? `<p class="cue__lede">${line(ctx.lang, pick(ctx.lang, cue.lede))}</p>` : ''}
          ${logos ? `<p class="cue__logos">${logos}</p>` : ''}
          <ul class="cue__log" role="list">${lines}</ul>${closing}
          ${hasDetails ? `<button type="button" class="pill cue__more js-only" data-more="${cue.id}" aria-haspopup="dialog" aria-controls="cue-drawer">${esc(t('route.more'))}</button>` : ''}
          ${
            hasDetails
              ? `<div class="cue__details" id="cue-${cue.id}-details">
            <ul class="cue__entries" role="list">${details}</ul>
            <p class="cue__record"><a href="${recordHref}">${esc(t('route.fullRecord'))}</a></p>
          </div>`
              : ''
          }
        </article>${renderExtra(ctx, cue)}
      </li>`
  }

  // The timeline under the top bar (walk only): one tick per cue, the Gate included.
  const ticks = cues
    .map(
      (cue) =>
        `<li><a href="#cue-${cue.id}" data-go="${cue.id}"><span class="timeline__tick" aria-hidden="true"></span><span class="timeline__time">${num(ctx.lang, cue.time)}</span><span class="sr-only"> ${esc(t('cue'))} ${num(ctx.lang, cue.id)} ${esc(pick(ctx.lang, cue.label))}</span></a></li>`,
    )
    .join('')

  // What the walk needs from content and the image pipeline, so the browser never fetches the manifest.
  const walkAsset = /^v(0[2-9]|1[0-3])_/
  const assets = Object.fromEntries(
    Object.entries(ctx.content.assets)
      .filter(([id]) => walkAsset.test(id) && id !== 'v02_portrait_badge')
      .map(([id, a]) => [id, { w: a.width, h: a.height, base: a.baseline, webp: a.files.webp.map((f) => [f.w, f.src]), avif: a.files.avif.map((f) => [f.w, f.src]) }]),
  )
  const data = {
    cues: cues.map((c) => ({
      id: c.id,
      time: c.time,
      sky: c.sky,
      scene: c.scene,
      ground: c.ground,
      pose: c.pose,
      outfit: c.outfit,
      label: cueLabelHtml(ctx, c),
      extra: c.extra?.type ?? null,
      poses: c.extra?.type === 'horizon' ? c.extra.poses : undefined,
    })),
    sky: skyPresets,
    assets,
  }

  return `${renderGate(ctx, gate, stops[0])}
    <section class="route" id="route" aria-labelledby="route-title" data-route>
      <div class="route__head">
        <p class="eyebrow">${esc(t('runOfShow'))}</p>
        <h2 id="route-title">${esc(t('sections.route'))}</h2>
      </div>
      <nav class="timeline" aria-label="${esc(t('route.timeline'))}" hidden data-timeline>
        <span class="timeline__track" aria-hidden="true"><span class="timeline__fill" data-timeline-fill></span></span>
        <ol role="list">${ticks}</ol>
      </nav>
      <ol class="cues" role="list">${stops.map(cueCard).join('')}
      </ol>
      <p class="route__hint" aria-hidden="true" hidden data-route-hint>${esc(t('route.hint'))}</p>
      <div class="watch-bar" data-cue-word="${esc(t('cue'))}" role="group" aria-label="${esc(t('watch.controls'))}" hidden data-watch-bar>
        <button type="button" class="watch-bar__btn" data-watch-prev>${PREV_SVG}<span class="sr-only">${esc(t('watch.previous'))}</span></button>
        <button type="button" class="watch-bar__btn watch-bar__toggle" data-watch-toggle data-label-pause="${esc(t('watch.pause'))}" data-label-play="${esc(t('watch.play'))}">${esc(t('watch.pause'))}</button>
        <button type="button" class="watch-bar__btn" data-watch-next>${NEXT_SVG}<span class="sr-only">${esc(t('watch.next'))}</span></button>
        <p class="watch-bar__status" data-watch-status data-done="${esc(t('watch.done'))}"></p>
        <button type="button" class="watch-bar__btn" data-watch-exit>${esc(t('watch.exit'))}</button>
        <span class="watch-bar__progress" aria-hidden="true"><span data-watch-progress></span></span>
      </div>
      <dialog class="drawer" id="cue-drawer" aria-labelledby="cue-drawer-title" data-drawer>
        <div class="drawer__head">
          <p class="drawer__title cue-label" id="cue-drawer-title" data-drawer-title></p>
          <button type="button" class="pill pill--icon" data-drawer-close>${CLOSE_SVG}<span class="sr-only">${esc(t('nav.close'))}</span></button>
        </div>
        <div class="drawer__body" data-drawer-body></div>
      </dialog>
      <script type="application/json" id="route-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
    </section>`
}

/** CUE 00, The Gate: the accreditation badge on a lanyard, the scanner, and the two permanent links.
 *  Without JavaScript the badge is a still card and "Scan to enter" is a plain link to the Route. */
function renderGate(ctx: PageCtx, gate: Cue, first: Cue): string {
  const t = translator(ctx.content, ctx.lang)
  const { profile, skyPresets } = ctx.content
  const stamps = stampSlots(ctx)
  const scan = esc(t('gate.scan'))
  return `
    <section class="gate" id="cue-${gate.id}" style="${skyStyle(skyPresets[gate.sky])}" aria-labelledby="gate-title" data-gate>
      <div class="gate__stage">
        <div class="gate__pendulum" data-pendulum>
          <svg class="gate__lanyard" aria-hidden="true" focusable="false"><path data-strap d="M-26 -8L-7 76"/><path data-strap d="M26 -8L7 76"/></svg>
          <div class="gate__badge" data-badge>
            <div class="badge__tilt" data-badge-tilt>
              <div class="badge" data-badge-flip>
                <span class="badge__clip" aria-hidden="true"></span>
                <div class="badge__face badge__front" data-badge-front>
                  <div class="badge__header" aria-hidden="true">${ROSHAN_SVG}<span>${esc(t('runOfShow'))}</span><span>${esc(t('cue'))} ${num(ctx.lang, gate.id)}</span></div>
                  ${picture(ctx, 'v02_portrait_badge', '6.5rem', 'badge__photo')}
                  <hgroup class="badge__id">
                    <h1 id="gate-title">${esc(pick(ctx.lang, profile.name))}</h1>
                    <p>${esc(pick(ctx.lang, profile.badge.role))}</p>
                  </hgroup>
                  <p class="badge__access">${esc(pick(ctx.lang, profile.badge.access))}</p>
                  <p class="badge__focus">${esc(pick(ctx.lang, profile.badge.focus))}</p>
                  <div class="badge__stamps">
                    <p class="sr-only" data-stamps-label data-template="${esc(t('gate.stamps'))}">${esc(stampsLabel(ctx))}</p>
                    <ol role="list" aria-hidden="true">${stamps}</ol>
                  </div>
                </div>
                <div class="badge__face badge__back" aria-hidden="true" data-badge-back>
                  ${DALLAH_SVG}
                  <p class="badge__welcome">${esc(t('gate.welcome'))}</p>
                  <p class="badge__next cue-label">${cueLabelHtml(ctx, first)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="gate__scanner" aria-hidden="true" data-scanner><span class="gate__slot"></span><span class="gate__led"></span></div>
        <p class="gate__hint js-only" aria-hidden="true">${esc(t('gate.drag'))}</p>
      </div>
      <div class="gate__actions">
        <button type="button" class="btn btn--scan js-only" data-scan>${scan}</button>
        <a class="btn btn--scan no-js-only" href="#route">${scan}</a>
        <p class="gate__links">
          <a href="${pageHref(ctx, 'record')}">${esc(t('skip.cv'))}</a>
          <span aria-hidden="true">${esc(t('sep'))}</span>
          <a href="${pageHref(ctx, 'brief')}">${esc(t('skip.statement'))}</a>
        </p>
        <button type="button" class="gate__watch js-only" data-watch-run>${PLAY_SVG}${esc(t('watch.run'))}</button>
      </div>
      <p class="sr-only" role="status" data-gate-status></p>
    </section>`
}

/* ---------- CUE 01 to 08: the small interaction at each cue (C04) ----------
   Plain HTML first: the cue stack (no JavaScript, reduced motion, print) shows each one still.
   src/components/extras.ts brings them to life during the walk; parts marked walk-only appear only there. */

function renderExtra(ctx: PageCtx, cue: Cue): string {
  const extra = cue.extra
  if (!extra) return ''
  const body = EXTRAS[extra.type]?.(ctx, cue, extra as never) ?? ''
  return body ? `<div class="cue__extra extra extra--${extra.type}" data-extra="${extra.type}">${body}</div>` : ''
}

type ExtraOf<T extends CueExtra['type']> = Extract<CueExtra, { type: T }>
const EXTRAS: { [T in CueExtra['type']]?: (ctx: PageCtx, cue: Cue, extra: ExtraOf<T>) => string } = {
  camera(ctx, cue) {
    const t = translator(ctx.content, ctx.lang)
    const frames = photoFrames(ctx, cue.id, 'polaroid', '10rem')
    return `
          <button type="button" class="camera-spot walk-only" data-camera><span class="camera-spot__ring" aria-hidden="true"></span><span class="camera-spot__icon" aria-hidden="true">${CAMERA_SVG}</span><span class="camera-spot__label">${esc(t('route.camera'))}</span></button>
          <span class="camera-flash walk-only" aria-hidden="true" data-flash></span>
          ${frames.html ? `<ul class="polaroids" role="list"${frames.real ? ` aria-label="${esc(t('route.photography'))}"` : ' aria-hidden="true"'} data-polaroids>${frames.html}</ul>` : ''}`
  },

  leaves() {
    const leaf = (cls: string) => `<svg class="leaf-still ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${LEAF_PATH}"/></svg>`
    return `<span class="leaves-still" aria-hidden="true">${leaf('leaf-still--a')}${leaf('leaf-still--b')}${leaf('leaf-still--c')}</span>`
  },

  cards(ctx, _cue, extra) {
    const cards = extra.items
      .map((item) => {
        const project = ctx.content.record.projects.find((p) => p.id === item.record)
        const attrs = project ? confirmAttrs(ctx, project) : null
        if (attrs === null) return ''
        const p = (value: L10n) => line(ctx.lang, pick(ctx.lang, value))
        return `
            <li class="project"${attrs}><span class="project__card" data-flip>
              <span class="project__face project__front"><span class="project__kind">${p(item.kind)}</span><span class="project__title">${p(item.name)}</span></span>
              <span class="project__face project__back"><span class="project__figure">${p(item.figure)}</span><span class="project__note">${p(item.note)}</span></span>
            </span></li>`
      })
      .join('')
    return cards.trim() ? `<ul class="projects" role="list">${cards}</ul>` : ''
  },

  posters(ctx, _cue, extra) {
    const t = translator(ctx.content, ctx.lang)
    const en = englishAttrs(ctx)
    const slides = extra.items
      .map((item) => {
        const p = ctx.content.record.presentations.find((e) => e.id === item.record)
        const attrs = p ? confirmAttrs(ctx, p) : null
        if (!p?.slide || attrs === null) return ''
        const ideaAttrs = confirmAttrs(ctx, item)
        const title = [p.title, ...(p.lines ?? [])].join(': ')
        return `
            <article class="slide" aria-labelledby="slide-${p.id}" data-slide${attrs}>
              <p class="slide__label">${esc(t('route.poster'))}</p>
              <h4 class="slide__title" id="slide-${p.id}"${en}>${esc(title)}</h4>
              ${p.authors ? `<p class="slide__authors"${en}>${esc(p.authors.join(' and '))}</p>` : ''}
              ${ideaAttrs === null ? '' : `<p class="slide__idea"${ideaAttrs}>${esc(pick(ctx.lang, item.idea))}</p>`}
              <p class="slide__venue"${en}><span class="slide__conference">${esc(p.slide.conference)}<br></span>${esc(p.slide.host)}</p>
              <p class="slide__date">${esc(formatDate(ctx.lang, p.date ?? '', true))}</p>
            </article>`
      })
      .filter(Boolean)
    if (!slides.length) return ''
    const clicker =
      slides.length > 1
        ? `
          <div class="clicker walk-only">
            <button type="button" class="pill clicker__next" data-next-slide>${CLICKER_SVG}<span>${esc(t('route.nextSlide'))}</span></button>
            <span class="clicker__count" aria-hidden="true" data-slide-count>${num(ctx.lang, `1 / ${slides.length}`)}</span>
            <span class="sr-only" aria-live="polite" data-slide-status></span>
          </div>`
        : ''
    return `<div class="slides" data-slides data-slide-of="${esc(t('route.slideOf'))}">${slides.join('')}
          </div>${clicker}`
  },

  crowd(ctx, cue, extra) {
    const t = translator(ctx.content, ctx.lang)
    const frames = photoFrames(ctx, cue.id, 'crowd__photo', '5rem')
    const radio = (name: string, value: string, label: string, checked = false) =>
      `<label><input type="radio" name="crowd-${name}" value="${value}"${checked ? ' checked' : ''}><span>${esc(label)}</span></label>`
    return `
          <div class="crowd">
            <p class="crowd__caption">${esc(pick(ctx.lang, extra.caption))}</p>
            <form class="crowd__controls walk-only" data-crowd>
              <p class="crowd__how">${esc(pick(ctx.lang, extra.how))} <span class="crowd__note">${esc(t('route.illustration'))}</span></p>
              <fieldset class="seg"><legend class="sr-only">${esc(t('route.gates'))}</legend>${radio('gates', '2', t('route.gates2'), true)}${radio('gates', '6', t('route.gates6'))}</fieldset>
              <fieldset class="seg"><legend class="sr-only">${esc(t('route.plan'))}</legend>${radio('plan', 'static', t('route.static'), true)}${radio('plan', 'adaptive', t('route.adaptive'))}</fieldset>
              <p class="crowd__meter"><span>${esc(t('route.wait'))}</span> <output data-crowd-wait data-minutes="${esc(t('route.minutes'))}">${esc(t('route.minutes').replace('{n}', num(ctx.lang, '0.0')))}</output></p>
            </form>
            ${frames.html ? `<ul class="crowd__photos" role="list"${frames.real ? ` aria-label="${esc(t('route.photos'))}"` : ' aria-hidden="true"'}>${frames.html}</ul>` : ''}
          </div>`
  },

  model(ctx, _cue, extra) {
    const p = (value: L10n) => esc(pick(ctx.lang, value))
    const comma = ctx.lang === 'ar' ? '، ' : ', '
    // Screen readers get the model as a short ordered list; the drawing is decoration on top.
    return `
          <figure class="model">
            ${modelSvg(ctx, extra, 'wide')}${modelSvg(ctx, extra, 'compact')}
            <figcaption class="model__caption">${p(extra.title)}</figcaption>
            <ol class="sr-only">
              <li>${p(extra.group)}: ${extra.constructs.map(p).join(comma)}</li>
              <li>${p(extra.trust)}</li>
              <li>${p(extra.outcome)}</li>
            </ol>
          </figure>`
  },

  reserved(ctx, _cue, extra) {
    const t = translator(ctx.content, ctx.lang)
    const chapter = `ch-${String(extra.chapter).padStart(2, '0')}`
    return `
          <p class="reserved-card" data-reserved><span class="reserved-card__text">${esc(pick(ctx.lang, extra.card))}</span></p>
          <p class="reserved__link"><a class="pill pill--primary" href="${pageHref(ctx, 'brief')}#${chapter}">${esc(t('route.readWhyUF'))}</a></p>`
  },
}

/** Record text inside Arabic pages stays English until the Arabic overlay exists (C07, C08). */
function englishAttrs(ctx: PageCtx): string {
  return ctx.lang === 'ar' ? ' lang="en" dir="ltr"' : ''
}

/** Salem's photos for a cue, or blank frames with a camera outline until he adds them (content/photos.json). */
function photoFrames(ctx: PageCtx, cueId: string, cls: string, sizes: string): { html: string; real: boolean } {
  const list = ctx.content.photos[cueId]
  if (!list) return { html: '', real: false }
  const items = list.items.filter((item) => ctx.content.processedPhotos[item.file])
  if (!items.length) {
    const blank = `<li class="${cls} ${cls}--empty"><span class="photo photo--empty">${CAMERA_SVG}</span></li>`
    return { html: blank.repeat(list.frames), real: false }
  }
  const set = (files: AssetFile[]) => files.map((f) => `${f.src} ${f.w}w`).join(', ')
  const html = items
    .map((item) => {
      const photo = ctx.content.processedPhotos[item.file]
      const fallback = photo.webp[photo.webp.length - 1]
      // During the walk the photos wait until they are shown (extras.ts removes the blank source).
      return `<li class="${cls}"><picture class="photo"><source media="${WALK_MEDIA}" srcset="${BLANK_PIXEL}" data-wait><source type="image/avif" srcset="${set(photo.avif)}" sizes="${sizes}"><img src="${fallback.src}" srcset="${set(photo.webp)}" sizes="${sizes}" width="${fallback.w}" height="${fallback.h}" alt="${esc(pick(ctx.lang, item.alt))}" loading="lazy" decoding="async"></picture></li>`
    })
    .join('')
  return { html, real: true }
}

/** The research model of CUE 06 as an SVG: managers' perceptions (AI capability, governance integrity) lead to trust in the
 *  system, which leads to the intention to adopt it. Words come from content; Arabic mirrors the drawing. */
function modelSvg(ctx: PageCtx, extra: ExtraOf<'model'>, variant: 'wide' | 'compact'): string {
  const rtl = ctx.lang === 'ar'
  const g =
    variant === 'wide'
      ? { vw: 458, vh: 112, box: { x: 9, w: 146, h: 32, y0: 24, step: 40 }, trust: { x: 208, w: 92, h: 50 }, out: { x: 352, w: 98, h: 50 } }
      : { vw: 344, vh: 110, box: { x: 8, w: 142, h: 31, y0: 24, step: 39 }, trust: { x: 178, w: 72, h: 58 }, out: { x: 272, w: 70, h: 58 } }
  const fx = (x: number, w = 0) => (rtl ? g.vw - x - w : x)
  const charW = rtl ? 5.6 : 6.3
  const wrap = (text: string, width: number) => {
    const max = Math.floor((width - 10) / charW)
    const lines: string[] = []
    for (const word of text.split(' ')) {
      const lastLine = lines[lines.length - 1]
      if (lastLine !== undefined && `${lastLine} ${word}`.length <= max) lines[lines.length - 1] = `${lastLine} ${word}`
      else lines.push(word)
    }
    return lines
  }
  const box = (cls: string, x: number, y: number, w: number, h: number, text: string) => {
    const lines = wrap(text, w)
    const lineH = 14
    const top = y + h / 2 - ((lines.length - 1) * lineH) / 2
    const tspans = lines.map((words, i) => `<tspan x="${fx(x, w) + w / 2}" y="${top + i * lineH}">${esc(words)}</tspan>`).join('')
    return `<g class="model__box ${cls}"><rect x="${fx(x, w)}" y="${y}" width="${w}" height="${h}" rx="8"/><text text-anchor="middle" dominant-baseline="central">${tspans}</text></g>`
  }
  const arrow = (x1: number, y1: number, x2: number, y2: number) =>
    `<line class="model__arrow" x1="${fx(x1)}" y1="${y1}" x2="${fx(x2)}" y2="${y2}" marker-end="url(#model-head-${variant})"/>`

  const p = (value: L10n) => pick(ctx.lang, value)
  const { box: b, trust, out } = g
  const ys = extra.constructs.map((_, i) => b.y0 + i * b.step)
  const bottom = ys[ys.length - 1] + b.h
  const mid = (b.y0 + bottom) / 2
  const parts = [
    `<defs><marker id="model-head-${variant}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>`,
    // text-anchor follows the page's direction: "start" is the right edge in Arabic, so the label grows into the drawing
    `<g class="model__group"><rect x="${fx(b.x - 7, b.w + 14)}" y="${b.y0 - 8}" width="${b.w + 14}" height="${bottom - b.y0 + 16}" rx="12"/><text x="${fx(b.x - 4)}" y="${b.y0 - 14}" text-anchor="start">${esc(p(extra.group))}</text></g>`,
    ...extra.constructs.map((c, i) => box('', b.x, ys[i], b.w, b.h, p(c))),
    box('model__box--trust', trust.x, mid - trust.h / 2, trust.w, trust.h, p(extra.trust)),
    box('model__box--outcome', out.x, mid - out.h / 2, out.w, out.h, p(extra.outcome)),
    ...ys.map((y, i) => arrow(b.x + b.w, y + b.h / 2, trust.x - 2, mid + (i - (ys.length - 1) / 2) * 14)),
    arrow(trust.x + trust.w, mid, out.x - 2, mid),
  ]
  return `<svg class="model__svg model__svg--${variant}" viewBox="0 0 ${g.vw} ${g.vh}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`
}

const BLANK_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='


/** A processed image (assets/processed/manifest.json) as AVIF with a WebP fallback. Empty if not processed yet. */
function picture(ctx: PageCtx, id: string, sizes: string, className: string, alt = '', lazy = false, skipWhen = ''): string {
  const asset = ctx.content.assets[id]
  if (!asset) return ''
  const set = (files: AssetFile[]) => files.map((f) => `${f.src} ${f.w}w`).join(', ')
  const fallback = asset.files.webp[asset.files.webp.length - 1]
  // While skipWhen matches, the browser picks a blank pixel and fetches nothing (lazy images load even when hidden).
  const skip = skipWhen ? `<source media="${skipWhen}" srcset="${BLANK_PIXEL}">` : ''
  return `<picture class="${className}">${skip}<source type="image/avif" srcset="${set(asset.files.avif)}" sizes="${sizes}"><img src="${fallback.src}" srcset="${set(asset.files.webp)}" sizes="${sizes}" width="${fallback.w}" height="${fallback.h}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''} decoding="async"></picture>`
}

function renderClosing(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const p = ctx.content.profile
  const cv = cvLink(ctx)
  const attrs = confirmAttrs(ctx, p.closing)
  const closingLine = attrs === null ? '' : `<p class="cue__closing"${attrs}>${esc(pick(ctx.lang, p.closing))}</p>`
  return `
          ${closingLine}
          <ul class="cue__actions" role="list">
            <li><a class="pill" href="mailto:${p.email}">${esc(t('contact.email'))}</a></li>
            <li><a class="pill" href="${p.linkedin}" rel="me noopener">${esc(t('contact.linkedin'))}</a></li>
            <li><a class="pill pill--primary" href="${cv.href}"${cv.attrs}>${esc(cv.label)}</a></li>
            <li><a class="pill" href="${pageHref(ctx, 'brief')}">${esc(t('skip.statement'))}</a></li>
          </ul>`
}

/** The Statement as plain chapters. C06 builds the reading experience on top. */
/** The Brief's colour fields and floating objects, chapter by chapter (brief 2.5; the head is chapter 00).
 *  field: background, ink: text, hl: the highlight behind **bold** phrases. */
const BRIEF_FIELDS: { field: string; ink: string; hl: string; objects: string[] }[] = [
  { field: 'var(--c-sand)', ink: 'var(--c-navy)', hl: 'var(--c-coral)', objects: ['v16_01', 'v16_02'] },
  { field: 'var(--c-navy)', ink: 'var(--c-cream)', hl: 'var(--c-gold)', objects: ['v16_07', 'v16_04'] },
  { field: 'var(--c-teal)', ink: 'var(--c-cream)', hl: 'var(--c-gold)', objects: ['v16_05'] },
  { field: 'var(--c-coral-ink)', ink: 'var(--c-cream)', hl: 'var(--c-gold)', objects: ['v16_03'] },
  { field: 'var(--c-gold)', ink: 'var(--c-navy)', hl: 'var(--c-cream)', objects: ['v16_08', 'v16_06'] },
  { field: 'var(--c-moss)', ink: 'var(--c-cream)', hl: 'var(--c-gold)', objects: ['v16_09'] },
  { field: 'var(--c-cream)', ink: 'var(--c-navy)', hl: 'var(--c-coral)', objects: ['v16_10'] },
]

/** The Statement of Purpose from brief.<lang>.md: a plain article without JavaScript, with reduced motion and in print;
 *  src/components/brief.ts turns it into chapters on colour fields (C06). */
function renderBrief(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const { profile } = ctx.content
  const source = ctx.content.brief[ctx.lang].replace(/<!--[\s\S]*?-->/g, '')
  const [introPart, ...chapterParts] = source.split(/^## /m)
  const intro = introPart.replace(/^# .*$/m, '').trim()
  const isDraft = /\bTODO\b/.test(source)
  // Eastern digits in text only, never inside tags or URLs.
  const md = (text: string) => marked.parse(text, { async: false }).replace(/>([^<]+)</g, (_, inner: string) => `>${num(ctx.lang, inner)}<`)
  const field = (i: number) => BRIEF_FIELDS[i % BRIEF_FIELDS.length]
  const style = (i: number) => {
    const f = field(i)
    return `--field: ${f.field}; --ink: ${f.ink}; --hl: ${f.hl}; --prev: ${field(Math.max(0, i - 1)).field}`
  }
  const objects = (i: number) =>
    `<div class="brief__objects" aria-hidden="true">${field(i)
      .objects.map((id, n) => `<div class="brief__object brief__object--${n + 1}">${picture(ctx, id, '(min-width: 64rem) 10rem, 5rem', 'brief__object-img', '', true)}</div>`)
      .join('')}</div>`

  const chapters = chapterParts.map((part, i) => {
    const [heading, ...body] = part.split('\n')
    return { id: `ch-${String(i + 1).padStart(2, '0')}`, heading: heading.trim(), body: body.join('\n').trim() }
  })
  const raw = (heading: string) => `## ${num(ctx.lang, heading)}`

  const sections = chapters
    .map(
      (ch, i) => `
      <section class="brief__chapter" id="${ch.id}" aria-labelledby="${ch.id}-title" data-raw="${esc(raw(ch.heading))}" style="${style(i + 1)}">
        <span class="brief__wipe" aria-hidden="true"></span>${objects(i + 1)}
        <div class="brief__inner">
          <h2 class="brief__heading" id="${ch.id}-title"><span class="brief__hashes" aria-hidden="true">## </span>${esc(num(ctx.lang, ch.heading))}</h2>
          ${md(ch.body)}
        </div>
      </section>`,
    )
    .join('')
  const last = chapters.length
  const index = [`<li><a href="#text"><bdi dir="ltr"><span class="brief__hashes" aria-hidden="true"># </span>BRIEF.md</bdi></a></li>`]
    .concat(chapters.map((ch) => `<li><a href="#${ch.id}"><span class="brief__hashes" aria-hidden="true">## </span>${esc(num(ctx.lang, ch.heading))}</a></li>`))
    .join('')
  const pdf = ctx.content.statementPdf

  return `
    <div class="brief" data-brief>
      <script>/* Reading mode before the first paint, so the page does not reflow when brief.ts arrives (C10) */(function (b) { var plain = false; try { plain = localStorage.getItem('ros:plain') === '1' } catch (e) {} b.classList.add(plain ? 'is-plain' : 'is-rich') })(document.currentScript.parentElement)</script>
      <article class="brief__text" id="text" aria-labelledby="brief-title" tabindex="-1">
        <header class="brief__chapter brief__chapter--head" data-raw="# BRIEF.md" style="${style(0)}">${objects(0)}
          <div class="brief__inner">
            <p class="brief__raw" aria-hidden="true"><bdi dir="ltr"># BRIEF.md</bdi></p>
            <h1 class="brief__title" id="brief-title">${esc(t('brief.title'))}</h1>
            ${isDraft ? `<p class="notice" role="note">${esc(t('brief.todo'))}</p>` : ''}
            ${intro ? `<div class="brief__lede">${md(intro)}</div>` : ''}
          </div>
        </header>${sections}
        <footer class="brief__signoff" style="${style(last)}">
          <p class="brief__name">${esc(t('brief.signoff'))}</p>
          <ul class="brief__next" role="list">
            <li><a class="pill pill--primary" href="${pageHref(ctx, 'record')}">${esc(t('sections.record'))}</a></li>
            <li><a class="pill" href="mailto:${profile.email}">${esc(t('contact.email'))}</a></li>
            <li><a class="pill" href="${profile.linkedin}" rel="me noopener">${esc(t('contact.linkedin'))}</a></li>
          </ul>
        </footer>
      </article>
      <nav class="brief__controls js-only" aria-label="${esc(t('brief.controls'))}">
        <div class="brief__index">
          <button type="button" class="pill" data-index-toggle aria-expanded="false" aria-controls="brief-index">${esc(t('brief.index'))}</button>
          <ol class="brief__index-list" id="brief-index" role="list" hidden>${index}</ol>
        </div>
        <button type="button" class="pill" data-plain aria-pressed="false">${esc(t('brief.plain'))}</button>
        <button type="button" class="pill" data-watch aria-pressed="false" data-label-play="${esc(t('brief.watch'))}" data-label-pause="${esc(t('brief.pause'))}">${esc(t('brief.watch'))}</button>
        ${pdf ? `<a class="pill" href="${ctx.base}${pdf}" type="application/pdf"><span class="brief__pdf-label">${esc(t('brief.pdf'))}</span><span class="brief__pdf-short" aria-hidden="true">PDF</span></a>` : ''}
      </nav>
    </div>
    ${printHeader(ctx, `${pick(ctx.lang, profile.name)} · ${t('brief.title')}`, false)}`
}

/** An official logo allowed by brief 4.5, once Salem has added its file (and FIU's permission has come). Never in print. */
function logoImg(ctx: PageCtx, id: string, className: string): string {
  const logo = ctx.content.profile.logos[id]
  if (typeof logo !== 'object' || !logo.file || logo.permission === 'pending') return ''
  const file = logo.file.split('/').pop()
  return `<img class="${className}" src="${ctx.base}assets/logos/${file}" alt="${esc(logo.name)}" loading="lazy">`
}

/** One CV entry, ready to print: used by The Record and by each cue's details on the Route. Every field is HTML. */
interface EntryParts {
  item: RecordEntry
  title: string
  lines: string[]
  text: string
  link: string
  when: string
  logo: string
}

const RECORD_SECTIONS: RecordSection[] = ['education', 'research', 'presentations', 'curriculum', 'projects', 'experience', 'service', 'awards', 'methods']

/** The sections of record.json as entry parts, in file order, keyed by section.
 *  In Arabic the words come from record.ar.json (by entry id); names stay English, isolated so the line reads right to left. */
function recordEntries(ctx: PageCtx): Record<RecordSection, EntryParts[]> {
  const t = translator(ctx.content, ctx.lang)
  const { record, recordAr } = ctx.content
  const ar = ctx.lang === 'ar'
  const words = { present: t('record.present'), current: t('record.current') }
  /** The Arabic words if there are any, else the English, marked as English on Arabic pages. */
  const say = (value: string | undefined, arabic: string | undefined) =>
    !value ? '' : ar && arabic ? line('ar', arabic) : ar ? `<bdi lang="en">${esc(value)}</bdi>` : esc(value)
  const parts = (e: RecordEntry): EntryParts => {
    const o = recordAr.entries[e.id] ?? {}
    // Salem's own name stands out among the authors, as in his CV
    const authors = (e.authors ?? []).map((name) => (name === ctx.content.profile.name.en ? `<strong>${say(name, undefined)}</strong>` : say(name, undefined)))
    return {
      item: e,
      title: say(e.title, o.title),
      lines: [...(e.lines ?? []).map((value, i) => say(value, o.lines?.[i])), authors.join(ar ? ' و' : ' and ')].filter(Boolean),
      text: say(e.text, o.text),
      link: e.link ? `<a href="${esc(e.link.href)}" rel="noopener">${say(e.link.label, o.link)}</a>` : '',
      when: e.status ? say(e.status, o.status) : esc(e.date ? formatDate(ctx.lang, e.date) : e.start ? formatRange(ctx.lang, e.start, e.end ?? null, words) : ''),
      logo: e.logo ? logoImg(ctx, e.logo, 'entry__logo') : '',
    }
  }
  return Object.fromEntries(RECORD_SECTIONS.map((key) => [key, record[key].map(parts)])) as Record<RecordSection, EntryParts[]>
}

/** An entry as HTML. On The Record it carries its id as an anchor; elsewhere its title links to that anchor. */
function entryHtml(ctx: PageCtx, e: EntryParts, opts: { tag: 'div' | 'li'; heading: 'h3' | 'h4'; link?: string }): string {
  const attrs = confirmAttrs(ctx, e.item)
  if (attrs === null) return ''
  const id = opts.link ? '' : ` id="${e.item.id}"`
  const title = opts.link ? `<a href="${opts.link}#${e.item.id}">${e.title}</a>` : e.title
  const when = `${e.when}${e.logo}`
  return `
          <${opts.tag} class="entry"${id}${attrs}>
            <div class="entry__main">
              <${opts.heading} class="entry__title">${title}</${opts.heading}>
              ${e.lines.map((words) => `<p class="entry__line">${words}</p>`).join('')}
              ${e.text ? `<p class="entry__text">${e.text}</p>` : ''}
              ${e.link ? `<p class="entry__link">${e.link}</p>` : ''}
            </div>
            ${when ? `<p class="entry__date">${when}</p>` : ''}
          </${opts.tag}>`
}

/** Short entries as "Label  text" lines, as in Salem's CV (honors, methods, training and languages). */
function termsHtml(ctx: PageCtx, list: EntryParts[]): string {
  const rows = list
    .map((e) => ({ e, attrs: confirmAttrs(ctx, e.item) }))
    .filter(({ attrs }) => attrs !== null)
    .map(({ e, attrs }) => `<div class="term" id="${e.item.id}"${attrs}><dt>${e.title}</dt> <dd>${e.text}</dd></div>`)
  return rows.length ? `<dl class="record__terms">${rows.join('')}</dl>` : ''
}

/** The running header of printed pages and the PDFs (print.css): CSS cannot read it from the page, so each page sets it. */
function printHeader(ctx: PageCtx, text: string, fromSecondPage: boolean): string {
  const side = ctx.lang === 'ar' ? 'top-left' : 'top-right'
  const font = "'Print Sans', 'IBM Plex Sans Arabic', sans-serif"
  return `<style media="print">@page { @${side} { content: ${JSON.stringify(text)}; font-family: ${font}; font-size: 8pt; color: #3a4560 } }${
    fromSecondPage ? ` @page :first { @${side} { content: none } }` : ''
  }</style>`
}

/** schema.org Person for search engines (C07): only facts already on the page. */
function personJsonLd(ctx: PageCtx): string {
  const { profile, record } = ctx.content
  const interests = confirmAttrs(ctx, record.researchInterests) === null ? [] : record.researchInterests.topics
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name.en,
    alternateName: profile.name.ar,
    email: `mailto:${profile.email}`,
    ...(confirmAttrs(ctx, profile.website) === null ? {} : { url: profile.website.url }),
    sameAs: [profile.linkedin],
    homeLocation: { '@type': 'Place', name: profile.home.en },
    alumniOf: [...new Set(record.education.filter((e) => confirmAttrs(ctx, e) !== null).flatMap((e) => e.school ?? []))].map((name) => ({ '@type': 'CollegeOrUniversity', name })),
    knowsAbout: interests.length ? interests : [profile.badge.focus.en.replace(/^Research focus:\s*/, '')],
  }
  return `<script type="application/ld+json">${JSON.stringify(person).replace(/</g, '\\u003c')}</script>`
}

/** The academic CV from record.json (Arabic words from record.ar.json). The same page prints to the CV PDF (npm run pdf). */
function renderRecord(ctx: PageCtx): string {
  const t = translator(ctx.content, ctx.lang)
  const { record, recordAr, profile } = ctx.content
  const ar = ctx.lang === 'ar'
  const entries = recordEntries(ctx)
  const interests = record.researchInterests
  const interestAttrs = confirmAttrs(ctx, interests)
  const section = (key: (typeof record.order)[number]): string => {
    if (key === 'researchInterests') {
      const words = ar && recordAr.researchInterests ? line('ar', recordAr.researchInterests) : esc(interests.text)
      return interestAttrs === null ? '' : `<p class="record__text"${interestAttrs}>${words}</p>`
    }
    if (key === 'awards' || key === 'methods') return termsHtml(ctx, entries[key])
    return entries[key].map((e) => entryHtml(ctx, e, { tag: 'div', heading: 'h3' })).join('')
  }

  const body = record.order
    .map((key) => {
      const inner = section(key)
      if (!inner.trim()) return ''
      return `
      <section class="record__section" id="${key}" aria-labelledby="${key}-title">
        <h2 class="record__heading" id="${key}-title">${esc(t(`record.headings.${key}`))}</h2>${inner}
      </section>`
    })
    .join('')

  const website = confirmAttrs(ctx, profile.website)
  const notice = t('record.arPending')
  const pdf = ctx.content.cvPdf

  return `
    <article class="record" id="record" aria-labelledby="record-title">
      <header class="record__head">
        <h1 class="record__name" id="record-title">${esc(pick(ctx.lang, profile.name))}</h1>
        <p class="record__sub">${esc(t('record.subtitle'))}</p>
        <ul class="record__contact" role="list">
          <li>${esc(pick(ctx.lang, profile.home))}</li>
          <li><a href="mailto:${profile.email}" dir="ltr">${esc(profile.email)}</a></li>
          <li><a href="${profile.linkedin}" rel="me noopener" dir="ltr">linkedin.com/in/salem-alhabshi</a></li>
          ${website === null ? '' : `<li${website}><a href="${profile.website.url}" dir="ltr">${esc(profile.website.url.replace(/^https?:\/\//, ''))}</a></li>`}
        </ul>
        <ul class="record__actions" role="list">
          ${pdf ? `<li><a class="pill pill--primary" href="${ctx.base}${pdf}" type="application/pdf">${esc(t('record.pdf'))}</a></li>` : ''}
          <li><a class="pill" href="${ctx.base}record/cv.txt" type="text/plain" hreflang="en">${esc(t('record.txt'))}</a></li>
        </ul>
      </header>
      ${notice ? `<p class="notice" role="note">${esc(notice)}</p>` : ''}${body}
    </article>
    ${personJsonLd(ctx)}
    ${printHeader(ctx, `${pick(ctx.lang, profile.name)} · ${t('record.subtitle')}`, true)}`
}

/** The CV as plain text (/record/cv.txt), for pasting into application forms. English; same entries and rules as The Record. */
export function renderCvText(ctx: PageCtx): string {
  const t = translator(ctx.content, 'en')
  const { record, profile } = ctx.content
  const en: PageCtx = { ...ctx, lang: 'en' }
  const plain = (html: string) =>
    html
      .replace(/<[^>]+>/g, '')
      .replace(/&ldquo;/g, '“')
      .replace(/&rdquo;/g, '”')
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim()
  const shown = (item: Confirmable) => confirmAttrs(en, item) !== null
  const entries = recordEntries(en)
  const website = shown(profile.website) ? [profile.website.url] : []
  const out: string[] = [
    profile.name.en.toUpperCase(),
    t('record.subtitle'),
    [profile.home.en, profile.email, profile.linkedin, ...website].join(' | '),
  ]
  for (const key of record.order) {
    const lines: string[] = []
    if (key === 'researchInterests') {
      if (shown(record.researchInterests)) lines.push(record.researchInterests.text)
    } else {
      const terms = key === 'awards' || key === 'methods'
      for (const e of entries[key]) {
        if (!shown(e.item)) continue
        if (terms) {
          lines.push(`${plain(e.title)}: ${plain(e.text)}`)
          continue
        }
        if (lines.length) lines.push('')
        lines.push(plain(e.title) + (e.when ? ` (${plain(e.when)})` : ''))
        ;[...e.lines, e.text].map(plain).filter(Boolean).forEach((words) => lines.push(`  ${words}`))
        if (e.item.link) lines.push(`  ${e.item.link.label}: ${e.item.link.href}`)
      }
    }
    if (lines.length) out.push('', t(`record.headings.${key}`).toUpperCase(), ...lines)
  }
  return `${out.join('\n')}\n`
}
