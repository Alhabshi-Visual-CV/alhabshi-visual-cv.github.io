// Vite plugin: renders /content into the six HTML shells at dev and build time,
// so every page has real, selectable text without JavaScript.
import { relative, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'
import { loadContent, type Lang, type PageId } from './content.ts'
import { pageHref, renderCvText, renderFooter, renderHead, renderMain, renderNotFound, renderNotFoundHead, renderSkipLinks, renderTopbar, siteOrigin, type PageCtx } from './templates.ts'

/** The plain text CV, served and built next to The Record. */
const CV_TXT = 'record/cv.txt'

export const PAGE_FILES = [
  'index.html',
  'brief/index.html',
  'record/index.html',
  'ar/index.html',
  'ar/brief/index.html',
  'ar/record/index.html',
] as const

/** GitHub Pages serves this file for every address that does not exist. */
export const NOT_FOUND = '404.html'

function pageFromFile(root: string, filename: string): { lang: Lang; page: PageId } {
  const parts = relative(root, filename).split(sep)
  const lang: Lang = parts[0] === 'ar' ? 'ar' : 'en'
  const rest = lang === 'ar' ? parts.slice(1) : parts
  const page = (rest.length > 1 ? rest[0] : 'route') as PageId
  if (!['route', 'brief', 'record'].includes(page)) throw new Error(`Unknown page: ${filename}`)
  return { lang, page }
}

/** Font files each language needs for its first screen (C10): the build preloads them by their hashed names.
 *  Names as in src/styles/fonts.css. */
const PRELOAD_FONTS: Record<Lang, string[]> = {
  en: ['fraunces-latin-full-normal', 'ibm-plex-sans-latin-400-normal'],
  // Arabic pages also carry English names (institutions, papers) in IBM Plex Sans
  ar: ['ibm-plex-sans-arabic-arabic-400-normal', 'reem-kufi-arabic-wght-normal', 'ibm-plex-sans-latin-400-normal'],
}

/** Build only: adds <link rel="preload"> for the first-screen fonts once their file names are known. */
export function fontPreloads(root: string): Plugin {
  let base = '/'
  return {
    name: 'font-preloads',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const file = relative(root, ctx.filename).split(sep).join('/')
        if (!(PAGE_FILES as readonly string[]).includes(file) || !ctx.bundle) return html
        const { lang } = pageFromFile(root, ctx.filename)
        const files = Object.keys(ctx.bundle)
        const links = PRELOAD_FONTS[lang].map((name) => {
          const found = files.find((f) => new RegExp(`(^|/)${name}-[\\w-]+\\.woff2$`).test(f))
          if (!found) throw new Error(`font-preloads: ${name}.woff2 is not in the build (see src/styles/fonts.css)`)
          return `<link rel="preload" href="${base}${found}" as="font" type="font/woff2" crossorigin />`
        })
        return html.replace('</title>', `</title>\n    ${links.join('\n    ')}`)
      },
    },
  }
}

/** Every page in both languages, each with its alternates (hreflang). */
function sitemap(ctx: PageCtx, origin: string): string {
  const today = new Date().toISOString().slice(0, 10)
  const pages: PageId[] = ['route', 'brief', 'record']
  const langs: Lang[] = ['en', 'ar']
  const urls = pages.flatMap((page) =>
    langs.map((lang) => {
      const href = (l: Lang) => `${origin}${pageHref({ ...ctx, page }, page, l)}`
      const alternates = [...langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href(l)}"/>`), `    <xhtml:link rel="alternate" hreflang="x-default" href="${href('en')}"/>`]
      return `  <url>\n    <loc>${href(lang)}</loc>\n    <lastmod>${today}</lastmod>\n${alternates.join('\n')}\n  </url>`
    }),
  )
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}

export function contentPages(root: string): Plugin {
  let base = '/'
  let dev = true
  return {
    name: 'content-pages',
    configResolved(config) {
      base = config.base
      dev = config.command === 'serve'
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        // Only the six site pages are rendered; dev tools such as dev/assets.html pass through.
        const file = relative(root, ctx.filename).split(sep).join('/')
        if (file === NOT_FOUND) {
          const pageCtx: PageCtx = { lang: 'en', page: 'route', base, dev, content: loadContent(root) }
          return html.replace('<!--@head-->', () => renderNotFoundHead(pageCtx)).replace('<!--@main-->', () => renderNotFound(pageCtx))
        }
        if (!(PAGE_FILES as readonly string[]).includes(file)) return html
        const { lang, page } = pageFromFile(root, ctx.filename)
        const pageCtx: PageCtx = { lang, page, base, dev, content: loadContent(root) }
        const slots: Record<string, string> = {
          head: renderHead(pageCtx),
          skiplinks: renderSkipLinks(pageCtx),
          topbar: renderTopbar(pageCtx),
          main: renderMain(pageCtx),
          footer: renderFooter(pageCtx),
        }
        return html
          .replace(/<html[^>]*>/, `<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" class="no-js">`)
          .replace(/<body([^>]*)>/, `<body$1 data-page="${page}">`)
          .replace(/<!--@(\w+)-->/g, (match, name: string) => slots[name] ?? match)
      },
    },
    generateBundle() {
      const ctx: PageCtx = { lang: 'en', page: 'record', base, dev, content: loadContent(root) }
      this.emitFile({ type: 'asset', fileName: CV_TXT, source: renderCvText(ctx) })
      // robots.txt and sitemap.xml (C10). The sitemap needs full addresses, so it is written once the site's address
      // is known (SITE_URL, or profile.website confirmed).
      const origin = siteOrigin(ctx)
      const robots = ['User-agent: *', 'Allow: /', ...(origin ? ['', `Sitemap: ${origin}${base}sitemap.xml`] : []), '']
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') })
      if (origin) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(ctx, origin) })
    },
    configureServer(server) {
      server.middlewares.use(`${base}${CV_TXT}`, (_req, res) => {
        const ctx: PageCtx = { lang: 'en', page: 'record', base, dev, content: loadContent(root) }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(renderCvText(ctx))
      })
      // Content edits reload the page; the HTML is re-rendered on every request.
      const contentDir = resolve(root, 'content')
      server.watcher.add(contentDir)
      server.watcher.on('change', (file) => {
        if (file.startsWith(contentDir)) server.ws.send({ type: 'full-reload' })
      })
    },
  }
}
