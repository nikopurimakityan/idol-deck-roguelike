import { useEffect, useId, useRef, useState } from 'react'
import type { LiveEffect } from '../logic/battleEngine.ts'

export interface FloatingText {
  id: string
  label: string
  tone: 'score' | 'voltage' | 'focus' | 'gold'
}

interface LiveEffectsProps {
  effect: LiveEffect | null
  targetScore: number
  stageColors: readonly string[]
}

interface ConfettiPiece {
  id: number
  left: number
  delay: number
  color: string
  rotate: number
}

/**
 * カットイン・フローティング数値・紙吹雪。
 * pointer-events は基本なし（操作を塞がない）。
 */
export function LiveEffects({ effect, targetScore, stageColors }: LiveEffectsProps) {
  const uid = useId()
  const [cutin, setCutin] = useState<{
    name: string
    skill: string
    color: string
  } | null>(null)
  const [floats, setFloats] = useState<FloatingText[]>([])
  const [shake, setShake] = useState(false)
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([])

  useEffect(() => {
    if (!effect) return
    const showCutin = effect.isUnique || effect.isUr
    if (!showCutin) {
      setCutin(null)
      return
    }
    setCutin({
      name: effect.memberName ?? 'CENTER',
      skill: effect.cardName,
      color: effect.color ?? '#f472b6',
    })
    const cutinTimer = window.setTimeout(() => setCutin(null), 550)
    return () => window.clearTimeout(cutinTimer)
  }, [effect])

  useEffect(() => {
    if (!effect) return
    const next: FloatingText[] = []
    if (effect.score > 0) {
      const gold = effect.score >= targetScore * 0.3 || effect.cleared
      next.push({
        id: `${uid}-score-${effect.comboCount}`,
        label: `+${effect.score}`,
        tone: gold ? 'gold' : 'score',
      })
    }
    if (effect.voltageGain > 0) {
      next.push({
        id: `${uid}-v-${effect.comboCount}`,
        label: `VOLTAGE +${effect.voltageGain}`,
        tone: 'voltage',
      })
    }
    if (effect.focusGain > 0) {
      next.push({
        id: `${uid}-f-${effect.comboCount}`,
        label: `FOCUS +${effect.focusGain}`,
        tone: 'focus',
      })
    }
    setFloats(next)
    const clearTimer = window.setTimeout(() => setFloats([]), 900)
    return () => window.clearTimeout(clearTimer)
  }, [effect, targetScore, uid])

  useEffect(() => {
    if (!effect) return
    const bigHit = effect.score >= targetScore * 0.3
    if (!bigHit && !effect.cleared && !effect.feverReached) return

    setShake(true)
    const shakeTimer = window.setTimeout(() => setShake(false), 320)

    if (effect.cleared || effect.feverReached) {
      const colors =
        stageColors.length > 0 ? stageColors : [effect.color ?? '#fbbf24', '#38bdf8', '#f472b6']
      const pieces: ConfettiPiece[] = Array.from({ length: 18 }, (_, index) => ({
        id: index,
        left: 5 + ((index * 17) % 90),
        delay: (index % 6) * 0.04,
        color: colors[index % colors.length]!,
        rotate: (index * 40) % 360,
      }))
      setConfetti(pieces)
      const confettiTimer = window.setTimeout(() => setConfetti([]), 1400)
      return () => {
        window.clearTimeout(shakeTimer)
        window.clearTimeout(confettiTimer)
      }
    }

    return () => window.clearTimeout(shakeTimer)
  }, [effect, stageColors, targetScore])

  return (
    // 外側は常にクリップ。揺れは内側ラッパーのみに掛けてスクロール領域を広げない
    <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden" aria-hidden>
      <div className={['relative h-full w-full', shake ? 'stage-shake' : ''].join(' ')}>
        {cutin && (
          <div className="absolute inset-x-0 top-[28%] overflow-hidden px-2">
            <div className="cutin-slash">
              <div
                className="mx-auto flex max-w-[92%] -rotate-3 flex-col gap-1 px-4 py-3 shadow-xl"
                style={{
                  background: `linear-gradient(105deg, transparent 0%, ${cutin.color}ee 18%, ${cutin.color}cc 82%, transparent 100%)`,
                }}
              >
                <p className="text-[10px] font-black tracking-[0.25em] text-white/80">SKILL CUT-IN</p>
                <p className="truncate text-sm font-black text-white drop-shadow sm:text-base">
                  {cutin.name}
                </p>
                <p className="truncate text-base font-black text-amber-100 drop-shadow sm:text-lg">
                  {cutin.skill}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="absolute inset-x-0 top-[42%] flex flex-col items-center gap-1 overflow-hidden">
          {floats.map((item, index) => (
            <p
              key={item.id}
              className={[
                'float-up font-black tabular-nums drop-shadow-lg',
                item.tone === 'gold'
                  ? 'text-3xl text-amber-300 float-gold'
                  : item.tone === 'voltage'
                    ? 'text-sm text-fuchsia-300'
                    : item.tone === 'focus'
                      ? 'text-sm text-sky-300'
                      : 'text-2xl text-white',
              ].join(' ')}
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              {item.label}
            </p>
          ))}
        </div>

        {confetti.map((piece) => (
          <span
            key={piece.id}
            className="confetti-piece absolute top-8 h-2 w-2 rounded-sm"
            style={{
              left: `${piece.left}%`,
              backgroundColor: piece.color,
              animationDelay: `${piece.delay}s`,
              transform: `rotate(${piece.rotate}deg)`,
            }}
          />
        ))}
      </div>
    </div>
  )
}

/** スコアのカウントアップ表示 */
export function CountUpScore({ value, className }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(value)
  const displayRef = useRef(value)

  useEffect(() => {
    const from = displayRef.current
    const to = value
    if (from === to) return
    const start = performance.now()
    const duration = 250
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const next = Math.round(from + (to - from) * t)
      displayRef.current = next
      setDisplay(next)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <span className={['tabular-nums', className].filter(Boolean).join(' ')}>{display}</span>
  )
}
