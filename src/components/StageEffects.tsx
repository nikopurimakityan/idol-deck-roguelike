import { useEffect, useMemo, useState } from 'react'

export type StageBurstKind = 'none' | 'clear' | 'ss'

interface StageEffectsProps {
  /** 出場メンバーカラー */
  colors: readonly string[]
  /** 現在ボルテージ（揺れ・発光の段階） */
  voltage: number
  /** クリア／SS到達時の紙吹雪トリガー */
  burst: StageBurstKind
  /** 演出ON/OFF（デフォルトON） */
  enabled?: boolean
  /** ペンライト列を出すか（リザルトでは紙吹雪のみ） */
  showPenlights?: boolean
}

interface ConfettiPiece {
  id: number
  left: number
  delay: number
  color: string
  size: number
  rotate: number
  gold: boolean
}

const PENLIGHT_COUNT = 20

/**
 * ステージ内オーバーレイ専用のペンライト＆紙吹雪。
 * 必ず absolute inset-0 overflow-hidden pointer-events-none 内に閉じ込める。
 */
export function StageEffects({
  colors,
  voltage,
  burst,
  enabled = true,
  showPenlights = true,
}: StageEffectsProps) {
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([])
  const palette = useMemo(() => {
    if (colors.length > 0) return [...colors]
    return ['#f472b6', '#38bdf8', '#fbbf24', '#a78bfa']
  }, [colors])

  const tension = Math.min(3, Math.floor(Math.max(0, voltage) / 25))
  const swayDuration = 1.6 - tension * 0.28
  const glowStrength = 0.35 + tension * 0.22

  useEffect(() => {
    if (!enabled || burst === 'none') {
      setConfetti([])
      return
    }
    const count = burst === 'ss' ? 36 : 22
    const pieces: ConfettiPiece[] = Array.from({ length: count }, (_, index) => {
      const gold = burst === 'ss' ? index % 3 !== 2 : index % 5 === 0
      return {
        id: index,
        left: 4 + ((index * 13) % 92),
        delay: (index % 8) * 0.04,
        color: gold ? '#fbbf24' : palette[index % palette.length]!,
        size: gold ? 5 : 3 + (index % 3),
        rotate: (index * 47) % 360,
        gold,
      }
    })
    setConfetti(pieces)
    const timer = window.setTimeout(() => setConfetti([]), burst === 'ss' ? 2000 : 1600)
    return () => window.clearTimeout(timer)
  }, [burst, enabled, palette])

  if (!enabled) return null

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
      aria-hidden
    >
      {/* ペンライト列（下端） */}
      {showPenlights && (
        <div className="absolute inset-x-0 bottom-0 flex h-16 items-end justify-center gap-[2px] px-3 pb-1 sm:gap-1">
          {Array.from({ length: PENLIGHT_COUNT }, (_, index) => {
            const color = palette[index % palette.length]!
            const delay = (index % 7) * 0.11
            return (
              <span
                key={`pl-${index}`}
                className="penlight-stick relative block w-[3px] origin-bottom rounded-full sm:w-1"
                style={{
                  height: `${28 + (index % 5) * 3}px`,
                  background: `linear-gradient(180deg, ${color} 0%, ${color}aa 55%, #0f172a 100%)`,
                  boxShadow:
                    tension >= 2
                      ? `0 0 ${10 + tension * 4}px ${color}, 0 -4px ${8 + tension * 3}px ${color}`
                      : `0 0 ${6 + tension * 2}px ${color}99`,
                  opacity: 0.55 + glowStrength * 0.35,
                  animationDuration: `${swayDuration}s`,
                  animationDelay: `${delay}s`,
                }}
              />
            )
          })}
        </div>
      )}

      {/* ハイテンション時の床光彩 */}
      {showPenlights && tension >= 2 && (
        <div
          className="absolute inset-x-0 bottom-0 h-10 opacity-70 blur-xl"
          style={{
            background: `radial-gradient(ellipse 80% 100% at 50% 100%, ${palette[0]}66, transparent 70%)`,
          }}
        />
      )}

      {/* 紙吹雪・金テープ */}
      {confetti.map((piece) => (
        <span
          key={`cf-${piece.id}`}
          className={[
            'stage-confetti absolute top-0 rounded-[1px]',
            piece.gold ? 'stage-confetti-gold' : '',
          ].join(' ')}
          style={{
            left: `${piece.left}%`,
            width: piece.gold ? 10 : piece.size,
            height: piece.gold ? 3 : piece.size,
            backgroundColor: piece.color,
            animationDelay: `${piece.delay}s`,
            transform: `rotate(${piece.rotate}deg)`,
          }}
        />
      ))}
    </div>
  )
}

/** リザルト画面などステージ外でも使える短い紙吹雪バースト */
export function ResultConfettiBurst({
  colors,
  isSS,
  enabled = true,
}: {
  colors?: readonly string[]
  isSS?: boolean
  enabled?: boolean
}) {
  const [active, setActive] = useState(true)
  useEffect(() => {
    if (!enabled) return
    setActive(true)
    const timer = window.setTimeout(() => setActive(false), 1800)
    return () => window.clearTimeout(timer)
  }, [enabled, isSS])

  if (!enabled || !active) return null
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden>
      <StageEffects
        colors={colors ?? ['#fbbf24', '#f472b6', '#38bdf8']}
        voltage={80}
        burst={isSS ? 'ss' : 'clear'}
        enabled
        showPenlights={false}
      />
    </div>
  )
}
