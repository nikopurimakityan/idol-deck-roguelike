import { rewardSkillCards, relics } from '../data/index.ts'
import type {
  ExplorationState,
  RelicDefinition,
  SkillCardDefinition,
  SkillCardInstance,
  TriggeredSynergy,
} from '../types/game.ts'
import { HAND_SIZE, MAX_HAND_SIZE, MAX_PLAY_CARDS } from '../types/game.ts'
import { stripLiveTokens } from '../data/tokenCards.ts'
import { shuffle } from './deckManager.ts'
import { baseTargetScoreForFloor } from './floorRules.ts'
import { createItemOffers, type ItemOffer } from './itemEngine.ts'
import { grantRelic, scaledShopCost } from './relicPassives.ts'
import {
  FLOOR_STAMINA_COST,
  GAUGE_RECOVER_AMOUNT,
  GAUGE_RECOVER_COST,
  clampGauge,
  isExhausted,
} from './survivalRules.ts'
/** 安全地帯での回復量 */
export const REST_RECOVER_AMOUNT = 40

export interface CardOffer {
  offerId: string
  card: SkillCardDefinition
}

export interface RelicOffer {
  offerId: string
  relic: RelicDefinition
}

/** 手札・山札・捨て札・除外を通した所持カード */
export function listDeck(state: ExplorationState): SkillCardInstance[] {
  return [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile]
}

function nextInstanceId(state: ExplorationState, definitionId: string): string {
  const used = new Set(listDeck(state).map((card) => card.instanceId))
  let copy = 1
  let instanceId = `${definitionId}#${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${definitionId}#${copy}`
  }
  return instanceId
}

/** 汎用スキルを1枚捨て札へ加える（強敵報酬・イベント用） */
export function grantRandomSkillCard(
  state: ExplorationState,
  random: () => number = Math.random,
): { state: ExplorationState; cardId: string | null } {
  if (rewardSkillCards.length === 0) return { state, cardId: null }
  const picked = shuffle([...rewardSkillCards], random)[0]
  if (!picked) return { state, cardId: null }
  return {
    cardId: picked.id,
    state: {
      ...state,
      discardPile: [
        ...state.discardPile,
        { instanceId: nextInstanceId(state, picked.id), definition: picked },
      ],
    },
  }
}

/** @deprecated grantRandomSkillCard を使う */
export const grantRandomMemberCard = grantRandomSkillCard

export interface NextFloorOutcome {
  state: ExplorationState
  exhausted: boolean
}

/**
 * 探索の消耗でスタミナを減らし、次の階層へ進む。
 * 手札配りはルート選択後の startLive で行う。
 */
export function beginNextFloor(state: ExplorationState): NextFloorOutcome {
  const stamina = clampGauge(state.stamina - FLOOR_STAMINA_COST, state.maxStamina)
  if (isExhausted(stamina)) {
    return {
      exhausted: true,
      state: { ...state, stamina },
    }
  }

  const floor = state.floor + 1
  const pooled = stripLiveTokens(listDeck(state))

  return {
    exhausted: false,
    state: {
      ...state,
      drawPile: pooled,
      hand: [],
      discardPile: [],
      exhaustedPile: [],
      floor,
      targetScore: baseTargetScoreForFloor(floor),
      score: 0,
      isTargetCleared: false,
      remainingTurns: 0,
      partForecast: [],
      activeAnthems: [],
      yellGauge: 0,
      centerBurstUsed: false,
      encoreDrawsThisTurn: 0,
      mulliganUsesThisTurn: 0,
      ap: 0,
      turnAp: 0,
      voltage: 0,
      focus: 0,
      cardsPlayedThisTurn: 0,
      stamina,
      routeType: null,
      bossId: null,
      stageTitle: '',
      stageDetail: '',
      maxPlayCards: MAX_PLAY_CARDS,
      fixedOpeningAp: null,
      actionStaminaCost: 0,
      tagBasePenalties: {},
      rewardTokimekiRate: 1,
      eliteCardReward: false,
      clearTokimekiBonus: 0,
      lastPlayedColor: null,
      lastPlayedMemberId: null,
      cardsExhaustedThisLive: 0,
      nextTurnApBonus: 0,
      nextTurnDrawBonus: 0,
      nextTurnApPenalty: 0,
      nextAppealMult: 1,
      turnScoreMult: 1,
      turnMultBonus: 0,
      nextVoltageMult: 1,
      nextFocusMult: 1,
      partJacked: false,
      mentalBarrier: 0,
      beliefThisTurn: false,
      stageMode: 'none',
      activeImitations: [],
      troubleSchedule: [],
      lastBattleLog: [],
      zeroCostInstanceIds: [],
      turnCostBlessings: [],
      currentMaxHandSize: MAX_HAND_SIZE,
      isFirstTurnOfLive: false,
      retriggerArmed: false,
    },
  }
}

export function restRecoverStamina(state: ExplorationState): ExplorationState {
  return {
    ...state,
    stamina: clampGauge(state.stamina + REST_RECOVER_AMOUNT, state.maxStamina),
  }
}

export function restRecoverMental(state: ExplorationState): ExplorationState {
  const amount = Math.round(REST_RECOVER_AMOUNT * state.schoolMentalHealRate)
  return {
    ...state,
    mental: clampGauge(state.mental + amount, state.maxMental),
  }
}

export function restRemoveCurse(state: ExplorationState): ExplorationState {
  const piles: Array<'discardPile' | 'hand' | 'drawPile' | 'exhaustedPile'> = [
    'discardPile',
    'hand',
    'drawPile',
    'exhaustedPile',
  ]
  for (const pile of piles) {
    const index = state[pile].findIndex((card) => card.definition.isCurse)
    if (index < 0) continue
    const nextPile = [...state[pile]]
    nextPile.splice(index, 1)
    return { ...state, [pile]: nextPile }
  }
  return state
}

export function createShopOffers(
  ownedRelicIds: readonly string[],
  _poolTag: string,
  random: () => number = Math.random,
  ownedItemCount = 0,
): { cardOffers: CardOffer[]; relicOffers: RelicOffer[]; itemOffers: ItemOffer[] } {
  const cardOffers = shuffle([...rewardSkillCards], random)
    .slice(0, 3)
    .map((card) => ({ offerId: crypto.randomUUID(), card }))
  // 1ランのレリック過多を防ぐため、ショップ提示は1個まで
  const relicOffers = shuffle(
    relics.filter(
      (relic) => !ownedRelicIds.includes(relic.id) && (relic.tier ?? 'normal') !== 'boss',
    ),
    random,
  )
    .slice(0, 1)
    .map((relic) => ({ offerId: crypto.randomUUID(), relic }))
  const itemOffers = createItemOffers(ownedItemCount, random)
  return { cardOffers, relicOffers, itemOffers }
}

export function tryAddCard(
  state: ExplorationState,
  definition: SkillCardDefinition,
  cost: number,
): ExplorationState | null {
  if (definition.isCurse) return null
  const paid = scaledShopCost(cost, state.relics, state.tourRank ?? 0)
  if (state.tokimeki < paid) return null
  const instance: SkillCardInstance = {
    instanceId: nextInstanceId(state, definition.id),
    definition,
  }
  return {
    ...state,
    tokimeki: state.tokimeki - paid,
    discardPile: [...state.discardPile, instance],
  }
}

export function tryBuyRelic(state: ExplorationState, relic: RelicDefinition): ExplorationState | null {
  const cost = scaledShopCost(relic.cost, state.relics, state.tourRank ?? 0)
  if (state.tokimeki < cost) return null
  if (state.relics.some((owned) => owned.id === relic.id)) return null
  const granted = grantRelic(state, relic)
  return {
    ...granted,
    tokimeki: granted.tokimeki - cost,
  }
}

export function tryRemoveCard(
  state: ExplorationState,
  instanceId: string,
  cost: number,
): ExplorationState | null {
  const deck = listDeck(state)
  const paid = scaledShopCost(cost, state.relics, state.tourRank ?? 0)
  if (deck.length <= HAND_SIZE) return null
  if (!deck.some((card) => card.instanceId === instanceId)) return null
  if (state.tokimeki < paid) return null
  return {
    ...state,
    tokimeki: state.tokimeki - paid,
    hand: state.hand.filter((card) => card.instanceId !== instanceId),
    drawPile: state.drawPile.filter((card) => card.instanceId !== instanceId),
    discardPile: state.discardPile.filter((card) => card.instanceId !== instanceId),
    exhaustedPile: state.exhaustedPile.filter((card) => card.instanceId !== instanceId),
  }
}

export function tryRecoverStamina(state: ExplorationState): ExplorationState | null {
  const paid = scaledShopCost(GAUGE_RECOVER_COST, state.relics, state.tourRank ?? 0)
  if (state.tokimeki < paid) return null
  if (state.stamina >= state.maxStamina) return null
  return {
    ...state,
    tokimeki: state.tokimeki - paid,
    stamina: clampGauge(state.stamina + GAUGE_RECOVER_AMOUNT, state.maxStamina),
  }
}

export function tryRecoverMental(state: ExplorationState): ExplorationState | null {
  const paid = scaledShopCost(GAUGE_RECOVER_COST, state.relics, state.tourRank ?? 0)
  if (state.tokimeki < paid) return null
  if (state.mental >= state.maxMental) return null
  const amount = Math.round(GAUGE_RECOVER_AMOUNT * state.schoolMentalHealRate)
  return {
    ...state,
    tokimeki: state.tokimeki - paid,
    mental: clampGauge(state.mental + amount, state.maxMental),
  }
}

export function topSynergies(history: readonly TriggeredSynergy[], limit = 3): TriggeredSynergy[] {
  const counts = new Map<string, { synergy: TriggeredSynergy; count: number }>()
  for (const synergy of history) {
    const current = counts.get(synergy.id)
    if (current) current.count += 1
    else counts.set(synergy.id, { synergy, count: 1 })
  }
  return [...counts.values()]
    .sort((left, right) => right.count - left.count || right.synergy.bonusMult - left.synergy.bonusMult)
    .slice(0, limit)
    .map((entry) => entry.synergy)
}
