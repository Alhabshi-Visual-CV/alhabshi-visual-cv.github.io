// Cues the visitor has seen (C05 Site Plan stamps, C09 badge stamps), shared by every page.
// Kept in localStorage under ros:visited; when storage is blocked (private mode), in memory for this page.
// Every change is announced with a "ros:visited" event on document (detail.ids: all ids seen, detail.id: the new one).

const STORE = 'ros:visited'
let memory: Set<string> | null = null

export function visitedCues(): Set<string> {
  if (memory) return new Set(memory)
  try {
    memory = new Set(JSON.parse(localStorage.getItem(STORE) ?? '[]') as string[])
  } catch {
    memory = new Set()
  }
  return new Set(memory)
}

/** Marks a cue as seen; returns true when it is new. */
export function markVisited(id: string): boolean {
  const set = visitedCues()
  if (set.has(id)) return false
  set.add(id)
  memory = set
  try {
    localStorage.setItem(STORE, JSON.stringify([...set].sort()))
  } catch {
    /* private mode or storage turned off: memory only */
  }
  document.dispatchEvent(new CustomEvent('ros:visited', { detail: { id, ids: [...set] } }))
  return true
}
