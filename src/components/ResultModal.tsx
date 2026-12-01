import { useState } from 'react'
import { collectionProgress, loadCollection } from '../logic/collectionManager.ts'
import { playTap, unlockAudio } from '../logic/soundEngine.ts'
import type { ExplorationState } from '../types/game.ts'
import { MemberEncyclopediaModal } from './MemberEncyclopediaModal.tsx'
import { ResultSharePanel } from './ResultSharePanel.tsx'

interface ResultModalProps {
  floor: number
  score: number
  synergyNames: readonly string[]
  isNewHighScore: boolean
  isNewDepth: boolean
  isClear: boolean
  clearCount: number
  tourRank: number
  exploration: ExplorationState | null
  onTitle: () => void
}

/** 探索終了時の記録とXシェア */
export function ResultModal({
  floor,
  score,
  synergyNames,
  isNewHighScore,
  isNewDepth,
  isClear,
  clearCount,
  tourRank,
  exploration,
  onTitle,
}: ResultModalProps) {
  const [bookOpen, setBookOpen] = useState(false)
  const bookLabel = (() => {
    const stats = collectionProgress(loadCollection())
    return `図鑑（${stats.cleared}/${stats.total}）`
  })()

  return (
    <section
      className="relative mx-auto flex min-h-svh w-full max-w-lg flex-col justify-center gap-4 overflow-hidden p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-title"
    >
      <div className="rounded-2xl bg-slate-900 p-4">
        <div className="flex items-start justify-between gap-2">
          <h1 id="result-title" className="text-2xl font-black">
            {isClear ? 'ダンジョン踏破' : '探索終了'}
          </h1>
          <button
            type="button"
            className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-black ring-1 ring-pink-300/40"
            onClick={() => {
              unlockAudio()
              playTap()
              setBookOpen(true)
            }}
          >
            {bookLabel}
          </button>
        </div>
        <p className="mt-4 text-sm text-slate-400">到達階層</p>
        <p className="text-3xl font-black">B{floor}F</p>
        <p className="mt-3 text-sm text-slate-400">ツアーランク</p>
        <p className="text-xl font-black text-violet-200">Rank {tourRank}</p>
        <p className="mt-3 text-sm text-slate-400">最終スコア</p>
        <p className="text-3xl font-black text-amber-300">{score} pt</p>
        <p className="mt-3 text-sm text-slate-400">通算クリア</p>
        <p className="text-xl font-black">{clearCount} 回</p>
        {isNewHighScore && <p className="mt-2 text-sm font-bold text-pink-300">ハイスコア更新</p>}
        {isNewDepth && <p className="text-sm font-bold text-pink-300">最深階層を更新</p>}
        <h2 className="mt-4 font-bold">主なシナジー</h2>
        {synergyNames.length === 0 ? (
          <p className="mt-1 text-sm text-slate-400">発動したシナジーはありません</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {synergyNames.map((name) => (
              <li key={name} className="rounded-full bg-pink-500/20 px-3 py-1 text-sm">
                {name}
              </li>
            ))}
          </ul>
        )}
      </div>

      {exploration && (
        <ResultSharePanel
          exploration={exploration}
          runScore={score}
          isClear={isClear}
        />
      )}

      <button
        type="button"
        className="min-h-12 rounded-xl bg-pink-500 font-bold text-white"
        onClick={() => {
          unlockAudio()
          playTap()
          onTitle()
        }}
      >
        タイトルへ戻る
      </button>

      {bookOpen && <MemberEncyclopediaModal onClose={() => setBookOpen(false)} />}
    </section>
  )
}
