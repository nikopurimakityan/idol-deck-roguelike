/** ステージ演出（ペンライト・紙吹雪）の ON/OFF */

const STORAGE_KEY = 'deck-roguelike-stage-fx-enabled'
export const STAGE_FX_CHANGE_EVENT = 'deck-roguelike-stage-fx-change'

let enabled = loadEnabled()

function loadEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return true
    return raw === '1'
  } catch {
    return true
  }
}

export function isStageFxEnabled(): boolean {
  return enabled
}

export function setStageFxEnabled(next: boolean): void {
  enabled = next
  try {
    localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STAGE_FX_CHANGE_EVENT))
  }
}
