import { findTourRank, MAX_TOUR_RANK, type TourRank } from '../data/tourRanks.ts'
import { playTap, unlockAudio } from '../logic/soundEngine.ts'

interface TourRankPickerProps {
  value: number
  maxUnlocked: number
  onChange: (rank: TourRank) => void
  compact?: boolean
}

/** スタート画面用のコンパクトなツアーランク選択バー */
export function TourRankPicker({
  value,
  maxUnlocked,
  onChange,
  compact = false,
}: TourRankPickerProps) {
  const rank = Math.max(0, Math.min(maxUnlocked, value))
  const def = findTourRank(rank)
  const canPrev = rank > 0
  const canNext = rank < maxUnlocked && rank < MAX_TOUR_RANK

  return (
    <div
      className={[
        'rounded-xl bg-slate-900/80 ring-1 ring-violet-400/30',
        compact ? 'px-2 py-1.5' : 'px-3 py-2',
      ].join(' ')}
    >
      <div className="flex items-center gap-2">
        <p className="shrink-0 text-[10px] font-bold text-violet-200">ツアーランク</p>
        <button
          type="button"
          disabled={!canPrev}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-sm font-black disabled:opacity-30"
          onClick={() => {
            if (!canPrev) return
            unlockAudio()
            playTap()
            onChange((rank - 1) as TourRank)
          }}
        >
          ◀
        </button>
        <p className="min-w-[5.5rem] text-center text-sm font-black text-violet-100">
          Rank {rank}
        </p>
        <button
          type="button"
          disabled={!canNext}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-sm font-black disabled:opacity-30"
          onClick={() => {
            if (!canNext) return
            unlockAudio()
            playTap()
            onChange((rank + 1) as TourRank)
          }}
        >
          ▶
        </button>
        <p className="ml-auto truncate text-[10px] text-slate-400">
          解放 {maxUnlocked}/{MAX_TOUR_RANK}
        </p>
      </div>
      <p className="mt-1 truncate text-[11px] font-bold text-violet-100/90">{def.summary}</p>
    </div>
  )
}
