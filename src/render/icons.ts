// Inline SVG icons. The dallah is a placeholder drawing until C10 builds the favicon set from v18.

export const DALLAH_PATHS = `
  <path d="M16 1.4l1.5 2.6h-3z"/>
  <path d="M12.4 8.2c0-2.3 1.6-4 3.6-4s3.6 1.7 3.6 4z"/>
  <rect x="11.4" y="8.2" width="9.2" height="1.5" rx=".75"/>
  <path d="M13.7 9.7h4.6l-.6 3h-3.4z"/>
  <path d="M14.1 12.7h3.8c3.7 1.2 5.4 4.6 4.6 8-.5 2-1.8 3.2-3.4 3.8h-6.2c-1.6-.6-2.9-1.8-3.4-3.8-.8-3.4.9-6.8 4.6-8z"/>
  <path d="M12.9 24.5h6.2l1.7 3.5c.2.5-.1.9-.6.9h-8.4c-.5 0-.8-.4-.6-.9z"/>
  <path d="M10.4 18.9c-3.4-1-4.9-4.6-5.3-8.6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
  <path d="M6.5 10.6c-1-.9-2.4-1.3-3.9-1.1 1.3-1.6 3.9-1.9 5.4-.5z"/>
  <path d="M19.4 10c5.4 0 6.6 6.2 2.6 9.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`

export const DALLAH_SVG = `<svg class="icon icon--dallah" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" focusable="false">${DALLAH_PATHS}</svg>`

export const MENU_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`

export const CLOSE_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`

/** Roshan lattice for the badge header: the Hijazi wooden screen as a repeating diamond grid. */
export const ROSHAN_SVG = `<svg class="badge__lattice" aria-hidden="true" focusable="false"><defs><pattern id="roshan" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M9 0l9 9-9 9-9-9z" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M9 5l4 4-4 4-4-4z" fill="none" stroke="currentColor" stroke-width="1"/><circle cx="0" cy="0" r="1.7" fill="currentColor"/><circle cx="18" cy="0" r="1.7" fill="currentColor"/><circle cx="0" cy="18" r="1.7" fill="currentColor"/><circle cx="18" cy="18" r="1.7" fill="currentColor"/></pattern></defs><rect width="100%" height="100%" fill="url(#roshan)"/></svg>`

export const SOUND_ON_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>`

export const SOUND_OFF_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`

/** A camera outline: the blank photo frames show it until Salem's photos arrive. */
export const CAMERA_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7.5h3l1.6-2.2h6.8L17 7.5h3a1 1 0 0 1 1 1v9.2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="12.8" r="3.6"/></svg>`

/** A maple leaf for CUE 02 (drawn, never an image with text). */
export const LEAF_PATH = 'M12 1.6l1.7 3.7 2.5-1.1-.5 4.1 3.3-1.7-.4 2.4 3.2.6-2.5 2.5 1 1.3-4.7 1.2.6 1.7-3.7-.7L12.6 22h-1.2l-.9-6.4-3.7.7.6-1.7-4.7-1.2 1-1.3L1.2 9.6l3.2-.6L4 6.6l3.3 1.7-.5-4.1 2.5 1.1z'

/** The presenter's clicker on the CUE 04 button. */
export const CLICKER_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="8" y="2.5" width="8" height="19" rx="4"/><path d="M12 6.5v3M10.5 13.5l3 1.8-3 1.8z"/></svg>`

/** Site Plan (C05): the gold visited stamp, the "You are here" pin and the fit-to-view tool. */
export const STAMP_SVG = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10.5" fill="#C9A227"/><circle cx="12" cy="12" r="8" fill="none" stroke="#FFF4D6" stroke-width="1.2" stroke-dasharray="1.6 1.4"/><path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#FFF4D6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

export const PIN_SVG = `<svg class="icon" viewBox="0 0 24 32" aria-hidden="true" focusable="false"><path d="M12 1C6 1 1.5 5.4 1.5 11.2 1.5 19 12 31 12 31s10.5-12 10.5-19.8C22.5 5.4 18 1 12 1z" fill="#E07A5F" stroke="#FFF4D6" stroke-width="1.6"/><circle cx="12" cy="11.2" r="4" fill="#FFF4D6"/></svg>`

export const FIT_SVG = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>`

/** All Access stamp (C09): a gold seal with a roshan arch and lattice; the cue number sits on it as HTML text. */
export const SEAL_SVG = `<svg class="seal" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="19" fill="#C9A227"/><circle cx="20" cy="20" r="16.4" fill="none" stroke="#FFF4D6" stroke-width="1.1" stroke-dasharray="1.8 1.5"/><path d="M12.5 31.5V18a7.5 7.5 0 0 1 15 0v13.5" fill="none" stroke="#6B4226" stroke-width="1.1" opacity=".35"/><path d="M12.5 24.5l7.5-7.5 7.5 7.5M12.5 31.5l7.5-7.5 7.5 7.5" fill="none" stroke="#6B4226" stroke-width=".7" opacity=".22"/></svg>`

export const PLAY_SVG = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>`

/** Points forward in reading order; mirrored on Arabic pages (.icon--dir). */
export const NEXT_SVG = `<svg class="icon icon--dir" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

export const PREV_SVG = `<svg class="icon icon--dir" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5.5l-7 6.5 7 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
