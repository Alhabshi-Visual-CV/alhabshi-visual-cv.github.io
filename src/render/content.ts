// Build-time only (Node). Reads /content fresh on every call so edits show on reload.
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

export type Lang = 'en' | 'ar'
export type PageId = 'route' | 'brief' | 'record'
export type L10n = { en: string; ar: string }
export type Confirmable = { confirm?: boolean; _check?: string }

export interface SkyPreset {
  name: string
  top: string
  mid: string
  horizon: string
  glow?: string
  ink: 'dark' | 'light'
  sun?: number
  moon?: number
  stars?: number
}

export interface Cue {
  id: string
  time: string
  label: L10n
  place: L10n
  title: L10n
  /** One plain sentence under the title that ties the cue to the story (optional). */
  lede?: L10n
  lines: { en: string[]; ar: string[] }
  interaction: L10n
  scene: string | null
  ground: string | null
  pose: string
  outfit: string | null
  sky: string
  logos: string[]
  record: string[]
  /** The small interaction at this cue (C04). */
  extra?: CueExtra
}

export type CueExtra =
  | { type: 'camera' | 'leaves' }
  | { type: 'cards'; items: string[] }
  | { type: 'posters'; items: ({ record: string; idea: L10n } & Confirmable)[] }
  | { type: 'crowd'; caption: L10n; how: L10n }
  | { type: 'model'; title: L10n; group: L10n; constructs: L10n[]; intention: L10n; outcome: L10n }
  | { type: 'reserved'; card: L10n; chapter: number }
  | { type: 'horizon'; poses: string[] }

/** Salem's real photos (content/photos.json), by cue id. */
export interface PhotoList {
  frames: number
  items: { file: string; alt: L10n }[]
}

/** The Site Plan (C05, content/siteplan.json): where each cue's landmark icon sits on the map, in percent. */
export interface SitePlan {
  map: string
  spots: { cue: string; icon: string; x: number; y: number; d: number }[]
  pages: Record<'brief' | 'record', { x: number; y: number }>
}

/** A photo processed by scripts/process_photos.py (assets/processed/photos/manifest.json), by file name. */
export interface ProcessedPhoto {
  w: number
  h: number
  webp: AssetFile[]
  avif: AssetFile[]
}

export interface Profile {
  name: L10n
  home: L10n
  email: string
  linkedin: string
  website: { url: string } & Confirmable
  badge: { role: L10n; access: L10n; focus: L10n }
  closing: L10n & Confirmable
  references: L10n
  disclaimer: L10n
  /** Official logo files allowed by brief 4.5, by id; file is null until Salem adds it to assets/logos. */
  logos: Record<string, { name: string; file: string | null; permission?: string } | string>
}

type Range = { start: string | null; end: string | null }
type Details = { details?: string[] }

/** The Arabic words of the CV (record.ar.json): lists, and per entry id the fields that translate.
 *  Names of people, institutions, papers, awards and certificates stay in English. */
export interface RecordOverlay {
  researchInterests?: string[]
  skills?: string[]
  languages?: Record<string, string>
  entries: Record<string, Record<string, string | string[]>>
}

export interface RecordFile {
  order: string[]
  researchInterests: { items: string[] } & Confirmable
  education: ({ id: string; degree: string; focus: string | null; institution: string; unit: string | null; location: string; date: string; logo: string | null } & Details & Confirmable)[]
  publications: ({ id: string; type: string; title: string; authors: string[]; status: string } & Details & Confirmable)[]
  presentations: ({ id: string; type: string; title: string; authors: string[]; conference: string; host: string; location: string; date: string; dateText: string } & Confirmable)[]
  projects: ({ id: string; kind: string; title: string; figure: string | null } & Details & Confirmable)[]
  experience: ({ id: string; role: string; org: string | null; location: string | null } & Range & Details & Confirmable)[]
  awards: ({ id: string; title: string; issuer: string | null; date: string | null } & Confirmable)[]
  certifications: ({ id: string; title: string; date: string | null; note?: string } & Confirmable)[]
  service: ({ id: string; role: string; org: string } & Range & Details & Confirmable)[]
  skills: { items: string[] } & Confirmable
  languages: { name: string; level: string }[]
  references: string
}

/** One processed image from assets/processed/manifest.json (C01 pipeline). */
export interface AssetFile {
  w: number
  h: number
  src: string
  bytes: number
}

export interface ProcessedAsset {
  name: string
  kind: string
  width: number
  height: number
  baseline: number | null
  anchor: { x: number; y: number }
  displayWidth: number
  files: { webp: AssetFile[]; avif: AssetFile[] }
}

export interface Content {
  profile: Profile
  skyPresets: Record<string, SkyPreset>
  cues: Cue[]
  record: RecordFile
  recordAr: RecordOverlay
  i18n: Record<Lang, Record<string, unknown>>
  brief: Record<Lang, string>
  cvPdf: string | null
  /** The Statement PDF (C07), once generated. */
  statementPdf: string | null
  /** Processed images by id; empty until npm run assets has run. */
  assets: Record<string, ProcessedAsset>
  photos: Record<string, PhotoList>
  siteplan: SitePlan
  /** Processed photos by source file name; empty until npm run photos has run. */
  processedPhotos: Record<string, ProcessedPhoto>
}

export const CV_PDF = 'Salem_Alhabshi_Academic_CV.pdf'
export const STATEMENT_PDF = 'Salem_Alhabshi_Statement_of_Purpose.pdf'

export function loadContent(root: string): Content {
  const read = (file: string) => readFileSync(resolve(root, 'content', file), 'utf8')
  const cuesFile = JSON.parse(read('cues.json')) as { skyPresets: Record<string, SkyPreset>; cues: Cue[] }
  return {
    profile: JSON.parse(read('profile.json')) as Profile,
    skyPresets: cuesFile.skyPresets,
    cues: cuesFile.cues,
    record: JSON.parse(read('record.json')) as RecordFile,
    recordAr: JSON.parse(read('record.ar.json')) as RecordOverlay,
    i18n: JSON.parse(read('i18n.json')) as Content['i18n'],
    brief: { en: read('brief.en.md'), ar: read('brief.ar.md') },
    // The CV button links to the PDF once C07 generates it, and to The Record until then.
    cvPdf: existsSync(resolve(root, 'public', CV_PDF)) ? CV_PDF : null,
    statementPdf: existsSync(resolve(root, 'public', STATEMENT_PDF)) ? STATEMENT_PDF : null,
    assets: readManifest(root),
    siteplan: JSON.parse(read('siteplan.json')) as SitePlan,
    photos: Object.fromEntries(Object.entries(JSON.parse(read('photos.json')) as Record<string, unknown>).filter(([key]) => !key.startsWith('_'))) as Record<string, PhotoList>,
    processedPhotos: readJson(resolve(root, 'assets', 'processed', 'photos', 'manifest.json'), { photos: {} }).photos as Record<string, ProcessedPhoto>,
  }
}

function readJson<T>(file: string, fallback: T): T {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback
}

function readManifest(root: string): Record<string, ProcessedAsset> {
  const file = resolve(root, 'assets', 'processed', 'manifest.json')
  if (!existsSync(file)) return {}
  return (JSON.parse(readFileSync(file, 'utf8')) as { assets: Record<string, ProcessedAsset> }).assets
}
