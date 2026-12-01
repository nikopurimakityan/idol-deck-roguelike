import type { SkillCardInstance } from '../../types/game.ts'
import { UnifiedSkillCard } from '../UnifiedSkillCard.tsx'

interface FanCardProps {
  card: SkillCardInstance
  displayCost: number
  costDiscounted: boolean
  selected: boolean
  dimmed: boolean
  previewScore?: number
  /** 持ち上げ中：幅高さを保ちつつ完全不可視 */
  lifted?: boolean
  onPointerDown: (event: React.PointerEvent) => void
}

/** 手札カード（真っ直ぐ横並び用） */
export function FanCard({
  card,
  displayCost,
  costDiscounted,
  selected,
  dimmed,
  previewScore,
  lifted = false,
  onPointerDown,
}: FanCardProps) {
  return (
    <div
      className={[
        'relative shrink-0 select-none',
        lifted ? 'opacity-0' : selected ? '-translate-y-1.5' : '',
      ].join(' ')}
      style={{
        transition: lifted ? 'none' : 'transform 160ms ease-out',
        touchAction: 'none',
        userSelect: 'none',
      }}
      onPointerDown={onPointerDown}
    >
      {selected && !lifted && previewScore !== undefined && previewScore > 0 && (
        <div className="pointer-events-none absolute -top-4 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
          +{previewScore.toLocaleString('ja-JP')}
        </div>
      )}

      <UnifiedSkillCard
        card={card}
        variant="hand"
        selected={selected && !lifted}
        dimmed={dimmed}
        displayCost={displayCost}
        costDiscounted={costDiscounted}
        className={selected && !lifted ? 'ring-2 ring-amber-300' : ''}
      />
    </div>
  )
}
