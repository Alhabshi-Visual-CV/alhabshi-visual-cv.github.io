// Sound: muted by default. The top bar toggle turns it on; the choice is remembered when storage allows.
// Every sound is synthesised with Web Audio, so there are no audio files to download.

const KEY = 'ros:sound'
let enabled = false
let audio: AudioContext | null = null

export function initSound(): void {
  try {
    enabled = localStorage.getItem(KEY) === 'on'
  } catch {
    enabled = false
  }
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-sound-toggle]')
  const sync = () => buttons.forEach((button) => button.setAttribute('aria-pressed', String(enabled)))
  sync()
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      enabled = !enabled
      try {
        localStorage.setItem(KEY, enabled ? 'on' : 'off')
      } catch {
        // Private mode or storage disabled: the choice lasts for this page only.
      }
      sync()
      if (enabled) beep()
    }),
  )
}

/** The scanner's soft two-tone beep. Silent unless sound is on. */
export function beep(): void {
  if (!enabled) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const now = audio.currentTime
    const tones: [number, number, number][] = [
      [880, 0, 0.09],
      [1320, 0.11, 0.14],
    ]
    for (const [frequency, start, length] of tones) {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, now + start)
      gain.gain.exponentialRampToValueAtTime(0.07, now + start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length)
      osc.connect(gain).connect(audio.destination)
      osc.start(now + start)
      osc.stop(now + start + length + 0.02)
    }
  } catch {
    // No Web Audio: stay silent.
  }
}

/** Short synthesised effects for the cue interactions (C04): the camera shutter and the slide clicker. Silent unless sound is on. */
export function effect(kind: 'shutter' | 'click'): void {
  if (!enabled) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const now = audio.currentTime
    const blips: [number, number, number][] = kind === 'shutter' ? [[2400, 0, 0.03], [1600, 0.07, 0.04]] : [[1900, 0, 0.025]]
    for (const [frequency, start, length] of blips) {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'square'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, now + start)
      gain.gain.exponentialRampToValueAtTime(0.035, now + start + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length)
      osc.connect(gain).connect(audio.destination)
      osc.start(now + start)
      osc.stop(now + start + length + 0.02)
    }
  } catch {
    // No Web Audio: stay silent.
  }
}
