import { partySizeBadge, resolveStageSlotLimit } from '../logic/partyBalance.ts'
import type { ExplorationState } from '../types/game.ts'

interface PartySizeBadgesProps {
  unitSize: number
  stageSlotLimit?: number
  showSlotCount?: boolean
  /** ライブトップバー向けの短縮表示 */
  compact?: boolean
}

/** ステージ枠・少人数特権・大所帯負荷のバッジ群 */
export function PartySizeBadges({
  unitSize,
  stageSlotLimit,
  showSlotCount = true,
  compact = false,
}: PartySizeBadgesProps) {
  const badge = partySizeBadge(unitSize)
  const limit =
    typeof stageSlotLimit === 'number'
      ? resolveStageSlotLimit({ stageSlotLimit } as ExplorationState)
      : null

  const smallLabel = compact ? '少人数' : badge.label
  const largeLabel =
    badge.kind === 'large'
      ? compact
        ? `大所帯${badge.staminaCost ? ` -${badge.staminaCost}` : ''}`
        : badge.label
      : badge.label

  return (
    <div className="flex max-w-full flex-wrap justify-end gap-1">
      {showSlotCount && limit !== null && (
        <span
          title={`出場中: ${unitSize} / ${limit}枠`}
          className="max-w-[7.5rem] truncate rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-100"
        >
          {compact ? `${unitSize}/${limit}` : `出場中: ${unitSize} / ${limit}枠`}
        </span>
      )}
      {badge.kind === 'small' && (
        <span
          title={badge.label ?? undefined}
          className="max-w-[6.5rem] truncate rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
        >
          {smallLabel}
        </span>
      )}
      {badge.kind === 'large' && (
        <span
          title={badge.label ?? undefined}
          className="max-w-[7rem] truncate rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200"
        >
          {largeLabel}
        </span>
      )}
    </div>
  )
}
