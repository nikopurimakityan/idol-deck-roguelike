/** 実機バトル／メタ進行向けの共通オートAI（純粋関数） */

import type { CostumeId } from '../data/customCostumes.ts'
import type {
  ExplorationState,
  MapNode,
  SkillCardDefinition,
  SkillCardInstance,
  StartBlessingDefinition,
} from '../types/game.ts'
import {
  HAND_SIZE,
  SHOP_UPGRADE_BASE_COST,
  SHOP_UPGRADE_STEP_COST,
  YELL_GAUGE_MAX,
} from '../types/game.ts'
import { previewCardPlay } from './battleEngine.ts'
import { listUpgradeableCards } from './cardUpgrade.ts'
import { resolveSkillRuntime, skillNeedsTarget } from './effectHelpers.ts'
import { listDeck } from './explorationActions.ts'
import { resolveScoutCost, type ScoutKind } from './gachaEngine.ts'
import { currentTurnNumber } from './liveBoosts.ts'
import { canWearCostume } from './costumeOps.ts'
import { scaledShopCost } from './relicPassives.ts'
import { troublesForTurn } from './venueTrouble.ts'
import type { RunState } from './runReducer.ts'
import type { ShopSession } from './runReducer.ts'

export type BattleAutoAction =
  | { type: 'play'; instanceId: string; targetInstanceId?: string }
  | { type: 'center-burst' }
  | { type: 'claim-clear' }
  | { type: 'end-turn' }

export type RestAutoAction =
  | { type: 'stamina' }
  | { type: 'upgrade'; instanceId: string }
  | { type: 'remove'; instanceId: string }
  | { type: 'scout'; memberId: string }

export type ShopAutoAction =
  | { type: 'upgrade'; instanceId: string }
  | { type: 'remove'; instanceId: string }
  | { type: 'costume-roll' }
  | { type: 'costume-apply'; costumeId: CostumeId; instanceId: string }
  | { type: 'clear-costumes' }
  | { type: 'scout'; kind: ScoutKind }
  | { type: 'buy-stage-slot' }
  | { type: 'buy-relic'; offerId: string }
  | { type: 'buy-item'; offerId: string }
  | { type: 'leave' }

/** 1ランあたりのレリック過多を抑えるAI側の購入上限 */
const SHOP_RELIC_SOFT_CAP = 6

function pickTarget(
  state: ExplorationState,
  sourceId: string,
  mode: 'exhaust_other' | 'zero_cost_other',
): string | undefined {
  const others = state.hand.filter((card) => card.instanceId !== sourceId)
  if (others.length === 0) return undefined
  if (mode === 'exhaust_other') {
    const curse = others.find((card) => card.definition.isCurse)
    if (curse) return curse.instanceId
    const basic = others.find((card) => card.definition.rarity === 'N' && !card.definition.memberId)
    return (basic ?? others[0])!.instanceId
  }
  // 0コスト化：高コスト優先
  return [...others].sort((a, b) => b.definition.cost - a.definition.cost)[0]!.instanceId
}

function cardPriorityScore(
  state: ExplorationState,
  card: SkillCardInstance,
  preview: ReturnType<typeof previewCardPlay>,
  turn: number,
): number {
  const cat = card.definition.category
  const troubles = troublesForTurn(state.troubleSchedule, turn)
  const mentalThreat = troubles.some(
    (item) => item.kind === 'mental_damage' || item.kind === 'add_curse',
  )
  let score = preview.scoreDelta * 1.2 + preview.voltageDelta * 0.8 + preview.focusDelta * 0.6

  if (turn <= 2) {
    if (cat === 'anthem') score += 80
    if (cat === 'support' || cat === 'voltage' || cat === 'focus') score += 45
    if (preview.barrierDelta > 0) score += 50
  }
  if (mentalThreat) {
    if (preview.barrierDelta > 0 || preview.mentalDelta > 0) score += 70
  }
  if (turn >= 4) {
    score += preview.scoreDelta * 0.8
  }
  if (cat === 'curse') score -= 999
  return score
}

/** ライブ中の次アクションを選ぶ */
export function chooseNextBattleAction(state: ExplorationState): BattleAutoAction {
  if (state.remainingTurns <= 0) return { type: 'end-turn' }

  const cleared = state.isTargetCleared || state.score >= state.targetScore
  if (cleared) {
    // 目標達成後は即クリア（追加プレイでスタミナ切れ敗北しない）
    return { type: 'claim-clear' }
  }

  if (
    state.yellGauge >= YELL_GAUGE_MAX &&
    !state.centerBurstUsed &&
    (currentTurnNumber(state.remainingTurns) >= 3 || state.score < state.targetScore * 0.7)
  ) {
    return { type: 'center-burst' }
  }

  const turn = currentTurnNumber(state.remainingTurns)
  let best: {
    instanceId: string
    targetInstanceId?: string
    value: number
  } | null = null

  for (const card of state.hand) {
    if (card.definition.isCurse) continue
    const runtime = resolveSkillRuntime(card.definition, card.upgraded)
    let targetInstanceId: string | undefined
    if (skillNeedsTarget(runtime)) {
      targetInstanceId = pickTarget(
        state,
        card.instanceId,
        runtime.exhaustOther ? 'exhaust_other' : 'zero_cost_other',
      )
      if (!targetInstanceId) continue
    }
    const preview = previewCardPlay(state, card.instanceId, { targetInstanceId })
    if (!preview.canPlay) continue
    const value = cardPriorityScore(state, card, preview, turn)
    if (!best || value > best.value) {
      best = { instanceId: card.instanceId, targetInstanceId, value }
    }
  }

  if (!best) {
    if (cleared) return { type: 'claim-clear' }
    return { type: 'end-turn' }
  }
  return {
    type: 'play',
    instanceId: best.instanceId,
    ...(best.targetInstanceId ? { targetInstanceId: best.targetInstanceId } : {}),
  }
}

function nodeScore(node: MapNode, stamina: number, staminaRatio: number): number {
  const lowStamina = stamina <= 40 || staminaRatio < 0.45
  if (node.type === 'rest') return lowStamina ? 120 : 35
  if (node.type === 'shop') return lowStamina ? 15 : 55
  if (node.type === 'elite') return lowStamina ? 10 : 70
  if (node.type === 'boss') return 90
  if (node.type === 'live') return lowStamina ? 40 : 60
  if (node.type === 'event') return lowStamina ? 25 : 40
  return 10
}

/** マップで次に進むノードを選ぶ */
export function chooseNextMapNode(runState: RunState): string | null {
  const map = runState.exploration?.dungeonMap
  if (!map || !runState.exploration) return null
  const stamina = runState.exploration.stamina
  const staminaRatio = stamina / Math.max(1, runState.exploration.maxStamina)
  const available = map.availableNodeIds
    .map((id) => map.nodes.find((node) => node.id === id))
    .filter((node): node is MapNode => Boolean(node))
  if (available.length === 0) return null
  const ranked = [...available].sort(
    (a, b) => nodeScore(b, stamina, staminaRatio) - nodeScore(a, stamina, staminaRatio),
  )
  return ranked[0]!.id
}

function rewardCardScore(card: SkillCardDefinition, state: ExplorationState): number {
  const center = state.unit.find((member) => member.id === state.centerMemberId)
  let score = 0
  if (card.rarity === 'UR') score += 100
  else if (card.rarity === 'SR') score += 70
  else if (card.rarity === 'R') score += 40
  else score += 10
  if (center && card.attribute === center.attribute) score += 35
  if (card.memberId && state.activeMemberIds.includes(card.memberId)) score += 50
  if (card.category === 'appeal') score += 15
  if (card.category === 'anthem') score += 25
  return score
}

/** 報酬カード／ボスレリック選択 */
export function chooseReward(
  options: {
    cards?: readonly SkillCardDefinition[]
    bossRelics?: readonly { id: string }[]
    costumes?: readonly CostumeId[]
  },
  runState: RunState,
):
  | { type: 'card'; cardId: string }
  | { type: 'skip-card' }
  | { type: 'boss-relic'; relicId: string }
  | { type: 'skip-boss-relic' }
  | { type: 'costume'; costumeId: CostumeId; instanceId: string }
  | { type: 'skip-costume' }
  | { type: 'continue' } {
  const state = runState.exploration
  if (!state) return { type: 'continue' }
  const session = runState.rewardSession
  if (!session) return { type: 'continue' }

  if (!session.pickedCard && !session.skippedCard) {
    const cards = options.cards ?? session.bundle.cardCandidates
    if (cards.length === 0) return { type: 'skip-card' }
    const best = [...cards].sort((a, b) => rewardCardScore(b, state) - rewardCardScore(a, state))[0]!
    return { type: 'card', cardId: best.id }
  }

  const bossChoices = options.bossRelics ?? session.bundle.bossRelicCandidates ?? []
  if (bossChoices.length > 0 && !session.bossRelicPicked && !session.bossRelicSkipped) {
    return { type: 'boss-relic', relicId: bossChoices[0]!.id }
  }

  const costumes = options.costumes ?? session.bundle.costumeCandidates ?? []
  if (costumes.length > 0 && !session.costumePicked && !session.costumeSkipped) {
    const costumeId = costumes[0]!
    const target = chooseCostumeTarget(listDeck(state), costumeId)
    if (!target) return { type: 'skip-costume' }
    return { type: 'costume', costumeId, instanceId: target }
  }

  return { type: 'continue' }
}

/** カスタム衣装を付ける主力カードを選ぶ */
export function chooseCostumeTarget(
  deck: readonly SkillCardInstance[],
  _costume: CostumeId,
): string | null {
  const candidates = deck.filter((card) => canWearCostume(card))
  if (candidates.length === 0) return null
  const ranked = [...candidates].sort((a, b) => {
    const score = (card: SkillCardInstance) => {
      let value = 0
      if (card.definition.memberId) value += 50
      if (card.definition.rarity === 'UR') value += 40
      if (card.definition.rarity === 'SR') value += 25
      if (card.upgraded) value += 10
      if (card.costumeId) value -= 20
      return value
    }
    return score(b) - score(a)
  })
  return ranked[0]!.instanceId
}

/** 休憩マスの1択 */
export function chooseRestAction(runState: RunState): RestAutoAction {
  const state = runState.exploration!
  const staminaRatio = state.stamina / Math.max(1, state.maxStamina)
  // 残STA40以下は休養優先（レッスンや勧誘より先）
  if (state.stamina <= 40 || staminaRatio < 0.4 || state.mental < 40) {
    return { type: 'stamina' }
  }

  const upgradeable = listUpgradeableCards(state).filter(
    (card) => card.definition.memberId || card.definition.rarity !== 'N',
  )
  if (upgradeable.length > 0) {
    return { type: 'upgrade', instanceId: upgradeable[0]!.instanceId }
  }

  const deck = listDeck(state)
  if (deck.length > HAND_SIZE) {
    const basic = deck.find(
      (card) =>
        !card.definition.memberId &&
        card.definition.rarity === 'N' &&
        !card.definition.isCurse &&
        !card.isToken,
    )
    if (basic) return { type: 'remove', instanceId: basic.instanceId }
  }

  if (runState.restScoutCandidates.length > 0) {
    return { type: 'scout', memberId: runState.restScoutCandidates[0]!.id }
  }
  return { type: 'stamina' }
}

/** ショップ行動（1アクション） */
export function chooseShopAction(shop: ShopSession, runState: RunState): ShopAutoAction {
  const state = runState.exploration!
  const upgradeCost = scaledShopCost(
    SHOP_UPGRADE_BASE_COST + SHOP_UPGRADE_STEP_COST * (state.shopUpgradeUses ?? 0),
    state.relics,
    state.tourRank ?? 0,
  )

  // 強化を最優先（ハードコード閾値ではなく実価格で判定）
  if (!shop.upgradedThisShop && state.tokimeki >= upgradeCost) {
    const upgradeable = listUpgradeableCards(state)
    const pick =
      upgradeable.find((card) => card.definition.memberId) ??
      upgradeable.find((card) => card.definition.rarity !== 'N') ??
      upgradeable[0]
    if (pick) return { type: 'upgrade', instanceId: pick.instanceId }
  }

  // 少人数なら勧誘を優先（人数1のまま突っ込むのを防ぐ）
  if (!shop.recruitedThisShop && state.activeMemberIds.length < state.stageSlotLimit) {
    const sameCost = resolveScoutCost(state, 'same')
    if (state.tokimeki >= sameCost) return { type: 'scout', kind: 'same' }
  }

  if (shop.costumeCandidates && shop.costumeCandidates.length > 0 && !shop.costumedThisShop) {
    const costumeId = shop.costumeCandidates[0]!
    const target = chooseCostumeTarget(listDeck(state), costumeId)
    if (target) return { type: 'costume-apply', costumeId, instanceId: target }
    // 着られない候補で leave すると強化・勧誘を放棄するため候補を捨てる
    return { type: 'clear-costumes' }
  }

  if (!shop.costumedThisShop && !shop.costumeCandidates && state.tokimeki >= 70) {
    return { type: 'costume-roll' }
  }

  if (!shop.removedThisShop && state.tokimeki >= 50) {
    const deck = listDeck(state)
    if (deck.length > HAND_SIZE) {
      const basic = deck.find(
        (card) =>
          !card.definition.memberId &&
          card.definition.rarity === 'N' &&
          !card.definition.isCurse,
      )
      if (basic) return { type: 'remove', instanceId: basic.instanceId }
    }
  }

  if (state.tokimeki >= 45 && state.activeMemberIds.length >= state.stageSlotLimit) {
    return { type: 'buy-stage-slot' }
  }

  if (
    shop.relicOffers[0] &&
    state.relics.length < SHOP_RELIC_SOFT_CAP &&
    state.tokimeki >= shop.relicOffers[0].relic.cost
  ) {
    return { type: 'buy-relic', offerId: shop.relicOffers[0].offerId }
  }
  if (shop.itemOffers[0] && state.tokimeki >= shop.itemOffers[0].item.cost) {
    return { type: 'buy-item', offerId: shop.itemOffers[0].offerId }
  }

  return { type: 'leave' }
}

/** 初期祝福：高リスク以外の安全寄りを優先 */
export function chooseBlessing(options: readonly StartBlessingDefinition[]): string {
  const safe = options.find((item) => item.tag === 'normal' || item.tag === 'stage_slot')
  return (safe ?? options[0])!.id
}

/** イベントは最初の選択肢 */
export function chooseEventChoice(choiceIds: readonly string[]): string | null {
  return choiceIds[0] ?? null
}
