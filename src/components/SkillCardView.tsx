import type { SkillCardDefinition, SkillCardInstance } from '../types/game.ts'
import { UnifiedSkillCard } from './UnifiedSkillCard.tsx'

interface SkillCardViewProps {
  card: SkillCardDefinition | SkillCardInstance
  disabled?: boolean
  dimmed?: boolean
  highlight?: boolean
  /** 実効コスト（ブレッシング等反映）。未指定なら定義コスト */
  displayCost?: number
  /** コストが軽減されているとき色を変える */
  costDiscounted?: boolean
  /** ライブ手札向けのコンパクト表示 */
  compact?: boolean
  onClick?: () => void
}

/** 互換ラッパー。既存呼び出しを共通カードへ接続する */
export function SkillCardView({
  card,
  disabled = false,
  dimmed = false,
  highlight = false,
  displayCost,
  costDiscounted = false,
  compact = false,
  onClick,
}: SkillCardViewProps) {
  return (
    <UnifiedSkillCard
      card={card}
      variant={compact ? 'hand' : 'full'}
      disabled={disabled}
      dimmed={dimmed}
      highlight={highlight}
      displayCost={displayCost}
      costDiscounted={costDiscounted}
      onClick={onClick}
      className={compact ? 'shrink-0' : 'w-[12rem] shrink-0'}
    />
  )
}
