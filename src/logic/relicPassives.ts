/** 所持レリックのパッシブ合計・獲得処理 */

import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { findSkillCardById } from '../data/index.ts'
import { resolveTourRankEffects } from '../data/tourRanks.ts'
import type { ExplorationState, RelicDefinition } from '../types/game.ts'
import { MAX_LIVE_DECK_CARDS } from '../types/game.ts'
import { liveDeckCount } from './cardOps.ts'
import { normalizeRelicEffects } from './effectHelpers.ts'
import { MAX_STAGE_SLOTS, resolveStageSlotLimit } from './partyBalance.ts'
import { clampStaminaOutsideLive } from './survivalRules.ts'

const MIN_HAND = BALANCE_CONFIG.hand.MIN_HAND_SIZE_FLOOR
const HARD_MAX_HAND = BALANCE_CONFIG.hand.HARD_MAX_HAND_SIZE
const BASE_HAND = BALANCE_CONFIG.hand.MAX_HAND_SIZE

export function sumRelicValue(
  relics: readonly RelicDefinition[],
  type:
    | 'max_ap_bonus'
    | 'hand_size_delta'
    | 'post_live_stamina_loss'
    | 'extra_draw_always'
    | 'stage_slot_bonus',
): number {
  let total = 0
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === type) total += effect.value
    }
  }
  return total
}

/** 休憩回復倍率（複数ある場合は乗算。未所持時1） */
export function restHealMult(relics: readonly RelicDefinition[]): number {
  let mult = 1
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'rest_heal_mult') mult *= effect.value
    }
  }
  return mult
}

/** ショップ価格倍率（複数ある場合は乗算。未所持時1） */
export function shopPriceMult(relics: readonly RelicDefinition[]): number {
  let mult = 1
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'shop_price_mult') mult *= effect.value
    }
  }
  return mult
}

export function scaledShopCost(
  baseCost: number,
  relics: readonly RelicDefinition[],
  tourRank = 0,
): number {
  const tourMult = resolveTourRankEffects(tourRank).shopPriceMult
  return Math.max(0, Math.ceil(baseCost * shopPriceMult(relics) * tourMult))
}

/** レリック補正後のライブ開始手札上限 */
export function resolveLiveHandSizeCap(relics: readonly RelicDefinition[]): number {
  const delta = sumRelicValue(relics, 'hand_size_delta')
  return Math.min(HARD_MAX_HAND, Math.max(MIN_HAND, BASE_HAND + delta))
}

/** 獲得時効果（出場枠など）を適用してレリックを追加 */
export function grantRelic(
  state: ExplorationState,
  relic: RelicDefinition,
): ExplorationState {
  if (state.relics.some((owned) => owned.id === relic.id)) return state
  let next: ExplorationState = {
    ...state,
    relics: [...state.relics, relic],
  }
  const slotBonus = sumRelicValue([relic], 'stage_slot_bonus')
  if (slotBonus > 0) {
    const current = resolveStageSlotLimit(next)
    next = {
      ...next,
      stageSlotLimit: Math.min(MAX_STAGE_SLOTS, current + slotBonus),
    }
  }
  return next
}

function nextCurseInstanceId(state: ExplorationState, definitionId: string): string {
  const used = new Set(
    [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile].map(
      (card) => card.instanceId,
    ),
  )
  let copy = 1
  let instanceId = `${definitionId}#rc${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${definitionId}#rc${copy}`
  }
  return instanceId
}

/** ライブ開始時：レリック由来のお邪魔を山札へ混ぜる */
export function applyStartLiveCurses(
  state: ExplorationState,
  random: () => number,
): ExplorationState {
  let drawPile = [...state.drawPile]
  let working = state
  for (const relic of state.relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type !== 'start_live_add_curse') continue
      const definition = findSkillCardById(effect.curseId)
      if (!definition) continue
      for (let i = 0; i < effect.count; i += 1) {
        if (liveDeckCount({ ...working, drawPile }) >= MAX_LIVE_DECK_CARDS) break
        drawPile.push({
          instanceId: nextCurseInstanceId({ ...working, drawPile }, definition.id),
          definition,
        })
        working = { ...working, drawPile }
      }
    }
  }
  // 簡易シャッフル
  for (let i = drawPile.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const tmp = drawPile[i]!
    drawPile[i] = drawPile[j]!
    drawPile[j] = tmp
  }
  return { ...working, drawPile }
}

/** ライブ終了時の追加スタミナ消費（マップ即死防止のため最低1を残す） */
export function applyPostLiveStaminaLoss(state: ExplorationState): {
  state: ExplorationState
  drain: number
} {
  const drain = sumRelicValue(state.relics, 'post_live_stamina_loss')
  if (drain <= 0) return { state, drain: 0 }
  return {
    state: {
      ...state,
      stamina: clampStaminaOutsideLive(state.stamina - drain, state.maxStamina),
    },
    drain,
  }
}
