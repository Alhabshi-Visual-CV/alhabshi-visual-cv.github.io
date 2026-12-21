import { readFileSync } from 'node:fs'
import type { Declaration, Plugin, Rule } from 'postcss' // postcss comes with Vite

// color-mix() arrived in Chrome 111, Edge 111 and Safari 16.2. Older office computers may still run Chrome or Edge
// 109 (the last on Windows 7 and 8.1) or Safari 15 (the last on macOS Catalina), where a rule with color-mix() is
// thrown away, and a top bar or card would turn transparent. This PostCSS plugin (build and dev) writes the mixed
// colour out as plain rgb() just before each such declaration, so those browsers use it and newer ones keep the
// mix. Colours it cannot know in advance (currentColor, a variable set elsewhere) keep no fallback.

type RGBA = [number, number, number, number]

const MIX = /color-mix\(\s*in srgb\s*,\s*([^,()]+(?:\([^()]*\))?)\s+([\d.]+)%\s*,\s*([^,()]+(?:\([^()]*\))?)\s*\)/g

export function colorMixFallback(tokensFile: string): Plugin {
  const tokens = new Map<string, string>()
  for (const [, name, value] of readFileSync(tokensFile, 'utf8').matchAll(/(--[\w-]+):\s*([^;]+);/g)) tokens.set(name, value.trim())

  const parse = (raw: string, depth = 0): RGBA | null => {
    const value = raw.trim()
    if (depth > 4) return null
    if (value === 'transparent') return [0, 0, 0, 0]
    const v = value.match(/^var\((--[\w-]+)\)$/)
    if (v) return tokens.has(v[1]) ? parse(tokens.get(v[1])!, depth + 1) : null
    const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
    if (!hex) return null
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1) as RGBA
  }
  // CSS Color 5: mix in premultiplied sRGB, then undo the premultiplying
  const mix = (a: RGBA, p: number, b: RGBA): string => {
    const alpha = a[3] * p + b[3] * (1 - p)
    const ch = (i: number) => (alpha === 0 ? 0 : Math.round((a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / alpha))
    const rgb = `${ch(0)} ${ch(1)} ${ch(2)}`
    return alpha >= 1 ? `rgb(${rgb})` : `rgb(${rgb} / ${Math.round(alpha * 1000) / 1000})`
  }
  const resolve = (value: string): string | null => {
    let ok = true
    const out = value.replace(MIX, (_all, a: string, p: string, b: string) => {
      const ca = parse(a)
      const cb = parse(b)
      if (!ca || !cb) ok = false
      return ca && cb ? mix(ca, Number(p) / 100, cb) : ''
    })
    return ok && !out.includes('color-mix(') ? out : null
  }

  return {
    postcssPlugin: 'color-mix-fallback',
    prepare() {
      const custom: { selector: string; prop: string; value: string; source: Declaration['source'] }[] = []
      const done = new WeakSet<Declaration>()
      return {
        Declaration(decl) {
          if (done.has(decl) || !decl.value.includes('color-mix(')) return
          done.add(decl)
          const value = resolve(decl.value)
          if (!value) return
          // A custom property's later value always wins, even unread: those go in an @supports block instead
          if (decl.prop.startsWith('--')) custom.push({ selector: (decl.parent as Rule | undefined)?.selector ?? ':root', prop: decl.prop, value, source: decl.source })
          else done.add(decl.cloneBefore({ value }))
        },
        OnceExit(root, { AtRule, Rule, Declaration }) {
          if (!custom.length) return
          // New nodes carry their declaration's source, or Vite reports a plugin that lost the file name
          const block = new AtRule({ name: 'supports', params: 'not (color: color-mix(in srgb, red 50%, blue))', source: custom[0].source })
          for (const { selector, prop, value, source } of custom) {
            const rule = new Rule({ selector, source })
            rule.append(new Declaration({ prop, value, source }))
            block.append(rule)
          }
          root.append(block)
        },
      }
    },
  }
}
