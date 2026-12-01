import type { SkillCardDefinition } from '../types/game.ts'
import { SkillCardView } from './SkillCardView.tsx'

interface CardViewProps {
  card: SkillCardDefinition
  selected?: boolean
  disabled?: boolean
  onClick?: () => void
}

/** 互換用ラッパー。新規UIは SkillCardView を直接使う */
export function CardView({ card, disabled = false, onClick }: CardViewProps) {
  return <SkillCardView card={card} disabled={disabled} onClick={onClick} />
}
