import type { Content, L10n, Lang } from './content.ts'

const EASTERN = '٠١٢٣٤٥٦٧٨٩'

/** Eastern Arabic digits for Arabic pages. Digits that are part of an English name stay as written
 *  ("Formula 1", "FIFA 2034", "HMG 6440", "IS-100.c", "31st"): they follow a Latin letter, or a Latin letter is next.
 *  No lookbehind in these patterns: Safari before 16.4 cannot read it, and this code also runs in the browser. */
export function arDigits(text: string): string {
  return text
    .replace(/[0-9]+/g, (run, at: number, all: string) =>
      /[A-Za-z][ \-.]?$/.test(all.slice(Math.max(0, at - 2), at)) || /^[A-Za-z]/.test(all.slice(at + run.length))
        ? run
        : run.replace(/[0-9]/g, (d) => EASTERN[Number(d)]),
    )
    .replace(/([٠-٩])%/g, '$1٪')
    .replace(/([٠-٩])\.(?=[٠-٩])/g, '$1٫')
    .replace(/([٠-٩]),(?=[٠-٩]{3})/g, '$1٬')
}

/** Digits in the page language. */
export function num(lang: Lang, text: string): string {
  return lang === 'ar' ? arDigits(text) : text
}

/** Pick the page language from a bilingual field. */
export function pick(lang: Lang, value: L10n): string {
  return lang === 'ar' ? arDigits(value.ar) : value.en
}

/** UI string from content/i18n.json by dotted key. Throws on a missing key so gaps fail the build. */
export function translator(content: Content, lang: Lang) {
  return (key: string): string => {
    let node: unknown = content.i18n[lang]
    for (const part of key.split('.')) {
      node = (node as Record<string, unknown> | undefined)?.[part]
    }
    if (typeof node !== 'string') throw new Error(`i18n: missing "${lang}.${key}"`)
    return num(lang, node)
  }
}

const MONTHS: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
}

const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-08" → "Aug 2026" ("August 2026" when long); "2012" → "2012"; Gregorian months in both languages. */
export function formatDate(lang: Lang, value: string, long = false): string {
  const [year, month] = value.split('-')
  const names = long && lang === 'en' ? LONG_MONTHS : MONTHS[lang]
  const text = month ? `${names[Number(month) - 1]} ${year}` : year
  return num(lang, text)
}

export function formatRange(lang: Lang, start: string | null, end: string | null, words: { present: string; current: string }): string {
  const endText = end === 'present' ? words.present : end ? formatDate(lang, end) : ''
  if (!start) return end === 'present' ? words.current : endText
  return `${formatDate(lang, start)} – ${endText}`
}
