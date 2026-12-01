import type { SkillCategory } from '../types/game.ts'

const STORAGE_KEY = 'deck-roguelike-sound-enabled'

let audioCtx: AudioContext | null = null
let enabled = loadEnabled()
let unlocked = false

function loadEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return true
    return raw === '1'
  } catch {
    return true
  }
}

export function isSoundEnabled(): boolean {
  return enabled
}

export function setSoundEnabled(next: boolean): void {
  enabled = next
  try {
    localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
  } catch {
    // ignore
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    try {
      audioCtx = new Ctx()
    } catch {
      return null
    }
  }
  return audioCtx
}

/** 最初のユーザー操作で AudioContext を resume する */
export function unlockAudio(): void {
  try {
    const ctx = getCtx()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
    unlocked = true
  } catch {
    // ignore
  }
}

function ensureReady(): AudioContext | null {
  if (!enabled) return null
  try {
    const ctx = getCtx()
    if (!ctx) return null
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
    return unlocked || ctx.state === 'running' ? ctx : ctx
  } catch {
    return null
  }
}

function tone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
): void {
  try {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainPeak), start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  } catch {
    // ignore
  }
}

function noiseBurst(
  ctx: AudioContext,
  start: number,
  duration: number,
  peak: number,
  filterFreq: number,
  type: BiquadFilterType = 'bandpass',
): void {
  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(filterFreq, start)
    filter.Q.setValueAtTime(0.8, start)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    src.start(start)
    src.stop(start + duration + 0.02)
  } catch {
    // ignore
  }
}

function blip(freq: number, duration = 0.06, type: OscillatorType = 'triangle', peak = 0.05): void {
  const ctx = ensureReady()
  if (!ctx) return
  tone(ctx, freq, ctx.currentTime, duration, type, peak)
}

/** 軽いクリック音（UI・カード選択・モーダル） */
export function playTap(): void {
  blip(980, 0.03, 'sine', 0.028)
}

/** @deprecated playTap へ統合。互換用 */
export function playHover(): void {
  playTap()
}

/** @deprecated playTap へ統合。互換用 */
export function playSelect(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  tone(ctx, 523.25, now, 0.045, 'triangle', 0.045)
  tone(ctx, 659.25, now + 0.035, 0.055, 'triangle', 0.035)
}

/** カード発動音（カテゴリ別） */
export function playCardPlay(category: SkillCategory): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime

  if (category === 'appeal') {
    tone(ctx, 392, now, 0.06, 'triangle', 0.04)
    tone(ctx, 784, now + 0.02, 0.1, 'sine', 0.05)
    tone(ctx, 1174.7, now + 0.07, 0.12, 'triangle', 0.035)
    return
  }
  if (category === 'voltage' || category === 'focus') {
    const base = category === 'voltage' ? 330 : 440
    tone(ctx, base, now, 0.07, 'sine', 0.04)
    tone(ctx, base * 1.25, now + 0.05, 0.08, 'sine', 0.045)
    tone(ctx, base * 1.5, now + 0.1, 0.1, 'triangle', 0.04)
    tone(ctx, base * 2, now + 0.15, 0.12, 'sine', 0.03)
    return
  }
  if (category === 'support' || category === 'anthem') {
    tone(ctx, 523.25, now, 0.14, 'sine', 0.035)
    tone(ctx, 659.25, now, 0.14, 'sine', 0.03)
    tone(ctx, 783.99, now + 0.04, 0.16, 'triangle', 0.03)
    return
  }
  // curse
  noiseBurst(ctx, now, 0.18, 0.04, 180, 'lowpass')
  tone(ctx, 110, now, 0.2, 'sawtooth', 0.03)
}

/** @deprecated playCardPlay 互換 */
export function playSkillUse(_comboCount: number, category: SkillCategory): void {
  playCardPlay(category)
}

/** シャッフル・ドロー時の紙擦れ風 */
export function playShuffle(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  noiseBurst(ctx, now, 0.07, 0.03, 2200, 'bandpass')
  noiseBurst(ctx, now + 0.04, 0.06, 0.025, 1800, 'bandpass')
  noiseBurst(ctx, now + 0.08, 0.05, 0.02, 2500, 'highpass')
}

/** ガチャカードめくり */
export function playGachaFlip(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  noiseBurst(ctx, now, 0.05, 0.028, 1600, 'bandpass')
  tone(ctx, 660, now + 0.02, 0.06, 'triangle', 0.04)
  tone(ctx, 990, now + 0.06, 0.08, 'sine', 0.035)
}

/** チャリン（購入・トキメキ） */
export function playCoin(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  tone(ctx, 1318.5, now, 0.06, 'square', 0.035)
  tone(ctx, 1760, now + 0.05, 0.1, 'sine', 0.04)
  tone(ctx, 2093, now + 0.1, 0.12, 'triangle', 0.025)
}

/** 強化・衣装・覚醒のキラキラ */
export function playUpgrade(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  const notes = [659.25, 783.99, 987.77, 1318.5]
  notes.forEach((freq, index) => {
    tone(ctx, freq, now + index * 0.045, 0.1, 'sine', 0.035)
  })
}

/** 会場トラブル警告 */
export function playWarning(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  tone(ctx, 440, now, 0.12, 'sawtooth', 0.04)
  tone(ctx, 370, now + 0.12, 0.14, 'sawtooth', 0.04)
  noiseBurst(ctx, now + 0.08, 0.1, 0.02, 400, 'lowpass')
}

/** 目標達成ファンファーレ（SS時は華やか） */
export function playClear(isSS: boolean): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  const fanfare = [523.25, 659.25, 783.99, 1046.5]
  fanfare.forEach((freq, index) => {
    tone(ctx, freq, now + index * 0.07, 0.16, 'triangle', 0.048)
  })
  tone(ctx, 1318.5, now + 0.3, 0.26, 'sine', 0.04)
  if (isSS) {
    const sparkle = [1046.5, 1318.5, 1568, 2093, 2637]
    sparkle.forEach((freq, index) => {
      tone(ctx, freq, now + 0.28 + index * 0.05, 0.14, 'sine', 0.032)
    })
    tone(ctx, 523.25, now + 0.35, 0.3, 'sine', 0.025)
    tone(ctx, 783.99, now + 0.35, 0.3, 'sine', 0.022)
  }
}

/** @deprecated playClear 互換 */
export function playStageClear(): void {
  playClear(false)
}

/** 必殺技（エール100%）バースト */
export function playUlt(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  noiseBurst(ctx, now, 0.18, 0.05, 120, 'lowpass')
  tone(ctx, 98, now, 0.28, 'sawtooth', 0.055)
  tone(ctx, 196, now + 0.04, 0.22, 'square', 0.04)
  tone(ctx, 392, now + 0.1, 0.2, 'triangle', 0.045)
  tone(ctx, 784, now + 0.18, 0.25, 'sine', 0.04)
}

/** カットイン系（互換・短めアクセント） */
export function playCutin(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  tone(ctx, 880, now, 0.05, 'square', 0.045)
  tone(ctx, 1174.7, now + 0.04, 0.08, 'sawtooth', 0.04)
  tone(ctx, 1568, now + 0.09, 0.1, 'triangle', 0.035)
}

export type GachaTier = 'normal' | 'gold' | 'rainbow'

export function playGachaCharge(tier: GachaTier): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  const peak = tier === 'rainbow' ? 0.05 : tier === 'gold' ? 0.045 : 0.035
  for (let i = 0; i < 6; i += 1) {
    const freq = 220 + i * (tier === 'rainbow' ? 90 : 70)
    tone(ctx, freq, now + i * 0.055, 0.08, 'sine', peak * (0.6 + i * 0.08))
  }
}

export function playGachaReveal(tier: GachaTier): void {
  playGachaFlip()
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  if (tier === 'normal') {
    tone(ctx, 523.25, now + 0.05, 0.1, 'triangle', 0.045)
    tone(ctx, 659.25, now + 0.12, 0.12, 'sine', 0.04)
    return
  }
  if (tier === 'gold') {
    tone(ctx, 392, now + 0.04, 0.08, 'sawtooth', 0.035)
    tone(ctx, 587.33, now + 0.1, 0.12, 'triangle', 0.045)
    tone(ctx, 880, now + 0.18, 0.16, 'sine', 0.045)
    return
  }
  const sparkle = [523.25, 659.25, 783.99, 987.77, 1174.7, 1318.5]
  sparkle.forEach((freq, index) => {
    tone(ctx, freq, now + 0.04 + index * 0.04, 0.12, 'sine', 0.035)
  })
  tone(ctx, 1568, now + 0.3, 0.2, 'triangle', 0.045)
}

export function playDiceRoll(): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  for (let i = 0; i < 8; i += 1) {
    const freq = 300 + Math.random() * 400
    tone(ctx, freq, now + i * 0.04, 0.035, 'square', 0.028)
  }
}

export function playDiceResult(result: 'great' | 'success' | 'fail'): void {
  const ctx = ensureReady()
  if (!ctx) return
  const now = ctx.currentTime
  if (result === 'fail') {
    tone(ctx, 220, now, 0.15, 'sawtooth', 0.04)
    tone(ctx, 164.81, now + 0.1, 0.2, 'triangle', 0.035)
    return
  }
  if (result === 'success') {
    tone(ctx, 523.25, now, 0.1, 'triangle', 0.045)
    tone(ctx, 659.25, now + 0.08, 0.14, 'sine', 0.04)
    return
  }
  tone(ctx, 659.25, now, 0.08, 'triangle', 0.045)
  tone(ctx, 830.61, now + 0.07, 0.1, 'sine', 0.045)
  tone(ctx, 1046.5, now + 0.15, 0.2, 'triangle', 0.045)
}

/** ドキュメント全体の初回操作で unlock */
export function installAudioUnlockOnce(): () => void {
  const handler = () => {
    unlockAudio()
  }
  window.addEventListener('pointerdown', handler, { once: true })
  window.addEventListener('keydown', handler, { once: true })
  return () => {
    window.removeEventListener('pointerdown', handler)
    window.removeEventListener('keydown', handler)
  }
}
