import {
  findCostumeById,
  type CostumeId,
  type CustomCostumeDefinition,
} from '../data/customCostumes.ts'
import type { ExplorationState, SkillCardInstance } from '../types/game.ts'
import { listDeck } from './explorationActions.ts'
import { isLiveTokenCard } from '../data/tokenCards.ts'

/** お邪魔・トークンには衣装不可 */
export function canWearCostume(card: SkillCardInstance): boolean {
  if (card.definition.isCurse) return false
  if (card.isToken || card.definition.isToken) return false
  if (isLiveTokenCard(card)) return false
  return true
}

export function costumeOf(card: SkillCardInstance): CustomCostumeDefinition | null {
  return findCostumeById(card.costumeId)
}

export function cardHasOpening(card: SkillCardInstance): boolean {
  return Boolean(card.definition.opening) || card.costumeId === 'opening'
}

export function cardHasStandby(card: SkillCardInstance): boolean {
  return Boolean(card.definition.standby) || card.costumeId === 'standby'
}

export function cardHasQuickCostume(card: SkillCardInstance): boolean {
  return card.costumeId === 'quick'
}

/** 山札・手札・捨て札・除外の対象 instance に衣装を付与（上書き） */
export function applyCostumeToCard(
  state: ExplorationState,
  instanceId: string,
  costumeId: CostumeId,
): ExplorationState | null {
  const target = listDeck(state).find((card) => card.instanceId === instanceId)
  if (!target || !canWearCostume(target)) return null

  const patch = (pile: SkillCardInstance[]): SkillCardInstance[] =>
    pile.map((card) =>
      card.instanceId === instanceId ? { ...card, costumeId } : card,
    )

  return {
    ...state,
    hand: patch(state.hand),
    drawPile: patch(state.drawPile),
    discardPile: patch(state.discardPile),
    exhaustedPile: patch(state.exhaustedPile),
  }
}
