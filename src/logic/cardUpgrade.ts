import type { ExplorationState, SkillCardInstance } from '../types/game.ts'
import { LESSON_UPGRADE_COST } from '../types/game.ts'
import { listDeck } from './explorationActions.ts'

/** レッスン強化可能な未強化カード一覧 */
export function listUpgradeableCards(state: ExplorationState): SkillCardInstance[] {
  return listDeck(state).filter((card) => !card.upgraded && !card.definition.isCurse)
}

/** デッキ内の1枚を +化（トキメキ消費） */
export function tryUpgradeCard(
  state: ExplorationState,
  instanceId: string,
  cost: number = LESSON_UPGRADE_COST,
): ExplorationState | null {
  if (cost > 0 && state.tokimeki < cost) return null
  const deck = listDeck(state)
  const target = deck.find((card) => card.instanceId === instanceId)
  if (!target || target.upgraded || target.definition.isCurse) return null

  const upgradeInPile = (pile: SkillCardInstance[]): SkillCardInstance[] =>
    pile.map((card) =>
      card.instanceId === instanceId ? { ...card, upgraded: true } : card,
    )

  return {
    ...state,
    tokimeki: state.tokimeki - cost,
    hand: upgradeInPile(state.hand),
    drawPile: upgradeInPile(state.drawPile),
    discardPile: upgradeInPile(state.discardPile),
    exhaustedPile: upgradeInPile(state.exhaustedPile),
  }
}
