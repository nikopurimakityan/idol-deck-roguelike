import { useEffect, useState } from 'react'
import { isStageFxEnabled } from '../logic/fxSettings.ts'
import { playClear, playTap, unlockAudio } from '../logic/soundEngine.ts'
import type { ExplorationState } from '../types/game.ts'
import { MemberEncyclopediaModal } from './MemberEncyclopediaModal.tsx'
import { ResultConfettiBurst } from './StageEffects.tsx'
import { ResultSharePanel } from './ResultSharePanel.tsx'
import { collectionProgress, loadCollection } from '../logic/collectionManager.ts'

interface ClearModalProps {
  floor: number
  score: number
  exploration: ExplorationState | null
  onReturn: () => void
  onEndless: () => void
}

/** B9F突破時のクリア／エンドレス選択 */
export function ClearModal({
  floor,
  score,
  exploration,
  onReturn,
  onEndless,
}: ClearModalProps) {
  const [bookOpen, setBookOpen] = useState(false)
  const bookLabel = (() => {
    const stats = collectionProgress(loadCollection())
    return `図鑑（${stats.cleared}/${stats.total}）`
  })()

  useEffect(() => {
    unlockAudio()
    playClear(true)
  }, [])

  return (
    <section
      className="relative mx-auto flex min-h-svh w-full max-w-lg flex-col justify-center gap-4 overflow-hidden p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-title"
    >
      <ResultConfettiBurst isSS enabled={isStageFxEnabled()} />
      <div className="rounded-2xl bg-gradient-to-br from-amber-500/20 via-pink-500/10 to-violet-500/20 p-5 ring-1 ring-amber-300/40">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-amber-200">DUNGEON CLEAR</p>
            <h1 id="clear-title" className="mt-1 text-3xl font-black text-amber-100">
              ダンジョン踏破！
            </h1>
          </div>
          <button
            type="button"
            className="rounded-lg bg-slate-950/60 px-2 py-1 text-[10px] font-black ring-1 ring-pink-300/40"
            onClick={() => {
              unlockAudio()
              playTap()
              setBookOpen(true)
            }}
          >
            {bookLabel}
          </button>
        </div>
        <p className="mt-3 text-sm text-slate-200">
          B{floor}F のボスを突破した。ここで帰還するか、さらに深い階層へ挑むかを選ぼう。
        </p>
        {exploration && (
          <p className="mt-2 text-xs font-bold text-violet-200">
            TOUR RANK {exploration.tourRank ?? 0}
          </p>
        )}
        <p className="mt-4 text-sm text-slate-400">現在の累計スコア</p>
        <p className="text-3xl font-black text-amber-300">{score} pt</p>
      </div>

      {exploration && (
        <ResultSharePanel exploration={exploration} runScore={score} isClear />
      )}

      <button
        type="button"
        className="min-h-12 rounded-xl bg-slate-100 font-black text-slate-950"
        onClick={onReturn}
      >
        ここで帰還する（クリア記録）
      </button>
      <button
        type="button"
        className="min-h-12 rounded-xl bg-pink-500 font-black text-white"
        onClick={onEndless}
      >
        エンドレスモードへ挑む
      </button>

      {bookOpen && <MemberEncyclopediaModal onClose={() => setBookOpen(false)} />}
    </section>
  )
}
