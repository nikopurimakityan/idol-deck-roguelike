import { useMemo, useState } from 'react'
import {
  collectionProgress,
  loadCollection,
} from '../logic/collectionManager.ts'
import type { ProgressSave } from '../logic/progressSave.ts'
import {
  formatAutosaveLabel,
  type AutosaveSummary,
} from '../logic/saveManager.ts'
import { playTap, unlockAudio } from '../logic/soundEngine.ts'
import { LiveStageBackdrop } from './LiveStageBackdrop.tsx'
import { MemberEncyclopediaModal } from './MemberEncyclopediaModal.tsx'

interface TitleScreenProps {
  progress: ProgressSave
  autosave: AutosaveSummary | null
  onResume: () => void
  onSchoolStart: () => void
  onFreeStart: () => void
}

/** タイトル画面。学校選択がメイン導線 */
export function TitleScreen({
  progress,
  autosave,
  onResume,
  onSchoolStart,
  onFreeStart,
}: TitleScreenProps) {
  const [bookOpen, setBookOpen] = useState(false)
  const collection = useMemo(() => {
    const stats = collectionProgress(loadCollection())
    return stats
  }, [bookOpen, progress.clearCount])
  const collectionRate =
    collection.total > 0 ? collection.cleared / collection.total : 0

  const confirmOverwrite = (start: () => void) => {
    unlockAudio()
    playTap()
    if (autosave) {
      const ok = window.confirm(
        '現在の進行中データは上書きされます。新しくツアーを始めてよろしいですか？',
      )
      if (!ok) return
    }
    start()
  }

  return (
    <section className="relative flex min-h-svh flex-col overflow-hidden p-4 pt-16 pb-8">
      <LiveStageBackdrop />
      {/* 右上固定ボタンと重ならないよう上余白を確保 */}
      <div className="relative z-10 flex w-full flex-col gap-5 sm:my-auto">
        <div className="max-w-[calc(100%-7.5rem)] space-y-3">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-400/30 via-fuchsia-400/25 to-amber-300/30 px-3 py-1 text-[11px] font-bold text-pink-100 ring-1 ring-pink-200/40 shadow-[0_0_18px_rgba(244,114,182,0.25)]">
            <span aria-hidden>✦</span>
            異空間ステージを踏破せよ
            <span aria-hidden>♪</span>
          </p>

          <h1 className="title-live-logo text-[1.85rem] leading-[1.15] font-extrabold tracking-wide sm:text-4xl">
            <span className="block">スクールアイドル</span>
            <span className="mt-0.5 block">
              ダンジョン探索
              <span className="ml-1 inline-block text-lg text-amber-200/90" aria-hidden>
                ★
              </span>
            </span>
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="inline-flex min-w-[9.5rem] flex-col gap-1 rounded-2xl bg-white/10 px-3 py-2 text-left ring-1 ring-pink-200/40 backdrop-blur-md transition hover:bg-white/15"
              onClick={() => {
                unlockAudio()
                playTap()
                setBookOpen(true)
              }}
            >
              <span className="flex items-center justify-between gap-2 text-[11px] font-bold text-pink-100">
                <span>図鑑（{collection.cleared}/{collection.total}）</span>
                <span className="rounded-full bg-amber-300/90 px-1.5 py-0.5 text-[9px] font-black text-slate-900">
                  ★{collection.cleared}
                </span>
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-slate-950/50">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-pink-400 to-amber-300"
                  style={{ width: `${Math.round(collectionRate * 100)}%` }}
                />
              </span>
            </button>

            <span className="inline-flex items-center gap-1 rounded-full bg-violet-400/20 px-2.5 py-1 text-[11px] font-bold text-violet-100 ring-1 ring-violet-200/35">
              <span aria-hidden>👑</span>
              Rank {progress.maxUnlockedTourRank ?? 0} 解放
            </span>
          </div>

          <p className="max-w-[22rem] text-sm leading-relaxed text-slate-200/95">
            学校を選んでスタートし、
            <br className="sm:hidden" />
            スカウトと覚醒で控室を育てながら
            <br className="sm:hidden" />
            ライブを突破しよう。
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Record
            label="ハイスコア"
            value={progress.highScore.toLocaleString()}
            icon="🏆"
            accent="pink"
          />
          <Record
            label="最深"
            value={progress.deepestFloor > 0 ? `B${progress.deepestFloor}F` : '-'}
            icon="🚀"
            accent="cyan"
          />
          <Record
            label="クリア"
            value={progress.clearCount.toLocaleString()}
            icon="⭐"
            accent="yellow"
          />
          <Record
            label="累計トキメキ"
            value={progress.totalTokimeki.toLocaleString()}
            icon="💕"
            accent="lavender"
          />
        </dl>

        <div className="space-y-2.5">
          {autosave && (
            <button
              type="button"
              className="btn-live-glass min-h-14 w-full rounded-2xl text-base font-extrabold text-sky-50"
              onClick={() => {
                unlockAudio()
                playTap()
                onResume()
              }}
            >
              {formatAutosaveLabel(autosave)}
            </button>
          )}
          <button
            type="button"
            className="btn-live-main relative min-h-14 w-full overflow-hidden rounded-2xl text-lg font-extrabold text-white"
            onClick={() => confirmOverwrite(onSchoolStart)}
          >
            <span className="btn-live-main-shine pointer-events-none absolute inset-x-3 top-1 h-px" />
            <span className="relative inline-flex items-center justify-center gap-2">
              <span aria-hidden>🎤</span>
              探索スタート（学校選択）
              <span aria-hidden>♪</span>
            </span>
          </button>
          <button
            type="button"
            className="btn-live-sub min-h-12 w-full rounded-2xl text-sm font-bold text-pink-50"
            onClick={() => confirmOverwrite(onFreeStart)}
          >
            フリー編成で開始
          </button>
        </div>
      </div>

      {bookOpen && <MemberEncyclopediaModal onClose={() => setBookOpen(false)} />}
    </section>
  )
}

function Record({
  label,
  value,
  icon,
  accent,
}: {
  label: string
  value: string
  icon: string
  accent: 'pink' | 'cyan' | 'yellow' | 'lavender'
}) {
  const ring =
    accent === 'pink'
      ? 'ring-pink-300/45'
      : accent === 'cyan'
        ? 'ring-cyan-300/45'
        : accent === 'yellow'
          ? 'ring-amber-300/45'
          : 'ring-violet-300/45'
  const glow =
    accent === 'pink'
      ? 'shadow-[0_0_18px_rgba(244,114,182,0.18)]'
      : accent === 'cyan'
        ? 'shadow-[0_0_18px_rgba(34,211,238,0.16)]'
        : accent === 'yellow'
          ? 'shadow-[0_0_18px_rgba(251,191,36,0.16)]'
          : 'shadow-[0_0_18px_rgba(167,139,250,0.18)]'

  return (
    <div
      className={`rounded-2xl bg-white/10 px-2.5 py-3 text-center ring-1 backdrop-blur-md ${ring} ${glow}`}
    >
      <dt className="flex items-center justify-center gap-1 text-[11px] text-slate-200/90">
        <span aria-hidden>{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 text-lg font-extrabold break-all text-white">{value}</dd>
    </div>
  )
}
