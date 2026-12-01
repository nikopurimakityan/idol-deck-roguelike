import { useEffect, useState, type ReactNode } from 'react'
import type { GachaTier } from '../logic/soundEngine.ts'
import { playGachaCharge, playGachaReveal, unlockAudio } from '../logic/soundEngine.ts'

interface GachaRevealModalProps {
  tier: GachaTier
  onDone: () => void
  children?: ReactNode
  title?: string
}

const TIER_CLASS: Record<GachaTier, string> = {
  normal: 'gacha-charge-normal',
  gold: 'gacha-charge-gold',
  rainbow: 'gacha-charge-rainbow',
}

/**
 * ガチャ開封の溜め演出（約0.45秒）。タップで即スキップ可。
 */
export function GachaRevealModal({ tier, onDone, children, title }: GachaRevealModalProps) {
  const [phase, setPhase] = useState<'charge' | 'reveal'>('charge')

  useEffect(() => {
    unlockAudio()
    playGachaCharge(tier)
    const timer = window.setTimeout(() => {
      setPhase('reveal')
      playGachaReveal(tier)
    }, 450)
    return () => window.clearTimeout(timer)
  }, [tier])

  const skip = () => {
    if (phase === 'charge') {
      setPhase('reveal')
      playGachaReveal(tier)
      return
    }
    onDone()
  }

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      onClick={skip}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') skip()
      }}
    >
      {phase === 'charge' ? (
        <div className="flex w-full max-w-sm flex-col items-center gap-3">
          <div className={`gacha-orb ${TIER_CLASS[tier]}`} />
          <p className="text-sm font-bold text-white/80">光が集まっている…</p>
          <p className="text-[11px] text-slate-400">タップでスキップ</p>
        </div>
      ) : (
        <div
          className="gacha-flash w-full max-w-sm rounded-2xl bg-slate-900 p-4 ring-1 ring-white/20"
          onClick={(event) => event.stopPropagation()}
        >
          {title && <p className="mb-2 text-center text-xs font-black tracking-widest text-amber-200">{title}</p>}
          {children}
          <button
            type="button"
            className="mt-3 min-h-11 w-full rounded-xl bg-pink-500 font-bold text-white"
            onClick={onDone}
          >
            OK
          </button>
        </div>
      )}
    </div>
  )
}

export function resolveScoutTier(kind: 'new' | 'awaken', awakeningLv: number): GachaTier {
  if (kind === 'awaken' && awakeningLv >= 3) return 'rainbow'
  if (kind === 'awaken') return 'gold'
  return 'normal'
}

export function resolvePackTier(
  rarities: readonly ('N' | 'R' | 'SR' | 'UR' | undefined)[],
): GachaTier {
  if (rarities.some((rarity) => rarity === 'UR')) return 'rainbow'
  if (rarities.some((rarity) => rarity === 'SR')) return 'gold'
  return 'normal'
}
