import type { StartBlessingDefinition } from '../types/game.ts'
import { LiveStageBackdrop } from './LiveStageBackdrop.tsx'

interface StartBlessingModalProps {
  options: readonly StartBlessingDefinition[]
  onPick: (blessingId: string) => void
}

/** ラン開始直後の初期祝福3択（スキップ不可） */
export function StartBlessingModal({ options, onPick }: StartBlessingModalProps) {
  return (
    <section
      className="relative flex h-[100dvh] max-h-[100dvh] flex-col gap-3 overflow-hidden px-3 pb-4 pt-12"
      role="dialog"
      aria-modal="true"
    >
      <LiveStageBackdrop />
      <header className="relative z-10 space-y-2">
        <div className="start-flow-chip rounded-xl px-3 py-1.5 text-[11px] font-bold text-slate-100">
          <span className="text-slate-400">1. 設定</span>
          <span className="mx-1.5 text-slate-500">→</span>
          <span className="text-slate-400">2. ガチャ</span>
          <span className="mx-1.5 text-slate-500">→</span>
          <span className="text-pink-300">3. 祝福</span>
        </div>
        <p className="text-sm font-bold tracking-wide text-amber-200">✦ START BLESSING</p>
        <h1 className="text-xl font-extrabold text-pink-50 sm:text-2xl">初期祝福を選ぼう</h1>
        <p className="text-sm text-slate-200/95">
          ラン開始の後押しを1つ選んでください。選択後、マップへ進みます。
        </p>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onPick(option.id)}
            className={[
              'min-h-24 rounded-2xl p-4 text-left ring-1 backdrop-blur-md transition hover:brightness-110',
              option.tag === 'high_risk'
                ? 'bg-rose-500/20 ring-rose-300/55'
                : option.tag === 'stage_slot'
                  ? 'bg-violet-500/20 ring-violet-300/55'
                  : 'bg-white/10 ring-pink-200/35',
            ].join(' ')}
          >
            <div className="flex items-center gap-2">
              <p className="text-lg font-extrabold text-white">{option.name}</p>
              {option.tag === 'high_risk' && (
                <span className="rounded-md bg-rose-500/30 px-1.5 py-0.5 text-[10px] font-black text-rose-100">
                  ハイリスク
                </span>
              )}
              {option.tag === 'stage_slot' && (
                <span className="rounded-md bg-violet-500/30 px-1.5 py-0.5 text-[10px] font-black text-violet-100">
                  枠拡張
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-100">{option.description}</p>
          </button>
        ))}
      </div>
    </section>
  )
}
