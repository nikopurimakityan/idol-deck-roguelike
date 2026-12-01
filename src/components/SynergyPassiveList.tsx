import type { TriggeredSynergy } from '../types/game.ts'
import { synergyOverflowBadgeLabel } from '../logic/partyBalance.ts'
import { formatMult } from './format.ts'

interface SynergyPassiveListProps {
  passives: readonly TriggeredSynergy[]
  /** コンパクト1行表示（マップ用） */
  compact?: boolean
}

/** 編成シナジー一覧（枠超過は半透明＋バッジ） */
export function SynergyPassiveList({ passives, compact = false }: SynergyPassiveListProps) {
  if (passives.length === 0) return null
  const overflowLabel = synergyOverflowBadgeLabel()
  const overflowMark = overflowLabel.includes('発動外') ? '〔発動外〕' : '〔枠超過〕'

  if (compact) {
    return (
      <p className="mb-2 text-xs text-slate-300">
        {passives
          .map((passive) => {
            const mark = passive.overflow ? overflowMark : ''
            return `${passive.name}${mark}${formatMult(passive.bonusMult)}`
          })
          .join(' / ')}
      </p>
    )
  }

  return (
    <ul className="space-y-1">
      {passives.map((passive) => (
        <li
          key={passive.id}
          className={[
            'text-sm',
            passive.overflow ? 'opacity-55' : '',
          ].join(' ')}
        >
          <span className="font-bold text-amber-200">{passive.name}</span>
          {passive.overflow && (
            <span className="ml-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
              {overflowLabel}
            </span>
          )}
          <span className="ml-2 text-slate-300">{formatMult(passive.bonusMult)}</span>
          {passive.description && (
            <span className="ml-2 text-xs text-slate-400">{passive.description}</span>
          )}
        </li>
      ))}
    </ul>
  )
}
