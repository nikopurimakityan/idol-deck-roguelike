import { displayCardName } from '../../logic/effectHelpers.ts'
import type { CardPlayPreview } from '../../logic/battleEngine.ts'
import type { SkillCardInstance } from '../../types/game.ts'
import { buildSkillKeywordNotes, buildSkillSummaryLines } from '../UnifiedSkillCard.tsx'

interface CardDetailTooltipProps {
  card: SkillCardInstance
  displayCost: number
  costDiscounted: boolean
  preview: CardPlayPreview | null
  feedback?: string | null
  canConfirm: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** ステージ帯に収めるスリムな横長吹き出し（ダッシュボードと非重複） */
export function CardDetailTooltip({
  card,
  displayCost,
  costDiscounted,
  preview,
  feedback,
  canConfirm,
  onConfirm,
  onCancel,
}: CardDetailTooltipProps) {
  const notes = buildSkillKeywordNotes(card.definition, card.upgraded, card.costumeId)
  const summary = buildSkillSummaryLines(card.definition, card.upgraded, 6)
  const scoreHint =
    preview && preview.canPlay && preview.scoreDelta > 0
      ? `予想 +${preview.scoreDelta.toLocaleString('ja-JP')}`
      : null

  return (
    <div
      className="pointer-events-auto w-full max-w-lg"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="rounded-xl border border-white/35 bg-white/88 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          <span
            className={[
              'flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full text-xs font-black',
              costDiscounted ? 'bg-emerald-400 text-slate-950' : 'bg-slate-900 text-white',
            ].join(' ')}
          >
            {displayCost}
          </span>
          <p className="min-w-0 flex-1 truncate text-sm font-black text-slate-900">
            {displayCardName(card.definition, card.upgraded)}
          </p>
          {scoreHint && (
            <span className="shrink-0 rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-black text-rose-600">
              {scoreHint}
            </span>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="shrink-0 rounded-md bg-slate-200/90 px-1.5 py-1 text-[10px] font-bold text-slate-600"
          >
            ×
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!canConfirm}
            className={[
              'shrink-0 rounded-md px-2 py-1 text-[10px] font-black',
              canConfirm
                ? 'bg-rose-500 text-white shadow'
                : 'bg-slate-300 text-slate-500',
            ].join(' ')}
          >
            発動
          </button>
        </div>

        <p className="mt-0.5 text-[10px] font-bold leading-snug text-slate-700">
          {summary.join(' / ') || '効果なし'}
        </p>

        <p className="mt-0.5 text-[10px] leading-snug text-slate-700">{card.definition.description}</p>

        <p className="mt-0.5 text-[9px] font-bold text-slate-500">
          {notes.length > 0 ? `${notes.join(' / ')} / ` : ''}
          再タップ／上スワイプで発動
          {feedback ? ` / ${feedback}` : ''}
        </p>
      </div>
    </div>
  )
}
