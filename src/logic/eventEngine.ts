import { events } from '../data/events.ts'
import { findSkillCardById, rewardSkillCards } from '../data/index.ts'
import type {
  DiceOutcome,
  DiceRollResult,
  EventChoice,
  EventDefinition,
  EventDiceTag,
  EventEffect,
  ExplorationState,
  SkillCardInstance,
} from '../types/game.ts'
import { shuffle } from './deckManager.ts'
import { listDeck } from './explorationActions.ts'
import { grantRandomItem, tryGainItem } from './itemEngine.ts'
import {
  applyStaminaDeltaOutsideLive,
  clampGauge,
  isExhausted,
} from './survivalRules.ts'

/** 属性1つあたりの成功率加算（%）。編成人数＋デッキ内カードで加算 */
export const DICE_TAG_BONUS_PERCENT = 8

export const DICE_RATE_MIN = 5
export const DICE_RATE_MAX = 95
export const GREAT_SUCCESS_ROLL_MAX = 10
export const GREAT_SUCCESS_TOKIMEKI = 15

export interface SuccessRateBreakdown {
  baseRate: number
  tag: EventDiceTag
  tagCount: number
  successRate: number
}

export interface EventEffectDelta {
  stamina: number
  mental: number
  tokimeki: number
  gainedMemberNames: string[]
  addedCurseNames: string[]
  removedCurseCount: number
}

export interface EventChoiceResolution {
  state: ExplorationState
  dice: DiceRollResult
  effects: EventEffect[]
  resultText: string
  exhausted: boolean
  delta: EventEffectDelta
  earnedTokimeki: number
  unlockedCardIds: string[]
}

export function pickExplorationEvent(
  lastEventId: string | null,
  random: () => number = Math.random,
): EventDefinition {
  const pool = lastEventId ? events.filter((event) => event.id !== lastEventId) : [...events]
  const candidates = pool.length > 0 ? pool : [...events]
  const index = Math.floor(random() * candidates.length)
  return candidates[index] ?? candidates[0]
}

/**
 * ダイス補正用の属性カウント。
 * 編成メンバーの該当属性数 ＋ デッキ内の該当属性スキル数。
 */
export function countAttributePower(state: ExplorationState, tag: EventDiceTag): number {
  const unitCount = state.unit.filter((member) => member.attribute === tag).length
  const deckCount = listDeck(state).filter((card) => card.definition.attribute === tag).length
  return unitCount + deckCount
}

/** @deprecated countAttributePower を使う */
export function countDeckTag(state: ExplorationState, tag: EventDiceTag): number {
  return countAttributePower(state, tag)
}

export function calculateSuccessRate(
  state: ExplorationState,
  tag: EventDiceTag,
  baseRate: number,
): SuccessRateBreakdown {
  const tagCount = countAttributePower(state, tag)
  const successRate = Math.min(
    DICE_RATE_MAX,
    Math.max(DICE_RATE_MIN, baseRate + tagCount * DICE_TAG_BONUS_PERCENT),
  )
  return { baseRate, tag, tagCount, successRate }
}

export function rollDice(
  successRate: number,
  random: () => number = Math.random,
): { roll: number; outcome: Exclude<DiceOutcome, 'guaranteed'> } {
  const roll = Math.floor(random() * 100) + 1
  if (roll <= successRate) {
    const outcome = roll <= GREAT_SUCCESS_ROLL_MAX ? 'great_success' : 'success'
    return { roll, outcome }
  }
  return { roll, outcome: 'failure' }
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

function appendToDiscard(state: ExplorationState, instance: SkillCardInstance): ExplorationState {
  return { ...state, discardPile: [...state.discardPile, instance] }
}

function removeOneCurse(state: ExplorationState): { state: ExplorationState; removed: boolean } {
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
    return { state: { ...state, [pile]: nextPile }, removed: true }
  }
  return { state, removed: false }
}

function applySingleEffect(
  state: ExplorationState,
  effect: EventEffect,
  random: () => number,
  delta: EventEffectDelta,
  unlockedCardIds: string[],
): ExplorationState {
  if (effect.type === 'stamina') {
    const before = state.stamina
    // イベントのスタミナ減少でも即死させず最低1を残す（選択肢の警告代わりの安全設計）
    const stamina = applyStaminaDeltaOutsideLive(
      state.stamina,
      effect.value ?? 0,
      state.maxStamina,
    )
    delta.stamina += stamina - before
    return { ...state, stamina }
  }
  if (effect.type === 'mental') {
    const before = state.mental
    const deltaMental = Math.round((effect.value ?? 0) * (effect.value && effect.value > 0 ? state.schoolMentalHealRate : 1))
    const mental = clampGauge(state.mental + deltaMental, state.maxMental)
    delta.mental += mental - before
    return { ...state, mental }
  }
  if (effect.type === 'tokimeki') {
    const before = state.tokimeki
    const tokimeki = Math.max(0, state.tokimeki + (effect.value ?? 0))
    delta.tokimeki += tokimeki - before
    return { ...state, tokimeki }
  }
  if (effect.type === 'add_curse') {
    const curseId = effect.curseId
    if (!curseId) return state
    const definition = findSkillCardById(curseId)
    if (!definition?.isCurse) return state
    const instance: SkillCardInstance = {
      instanceId: nextInstanceId(state, definition.id),
      definition,
    }
    delta.addedCurseNames.push(definition.name)
    return appendToDiscard(state, instance)
  }
  if (effect.type === 'remove_curse') {
    const removed = removeOneCurse(state)
    if (removed.removed) delta.removedCurseCount += 1
    return removed.state
  }
  if (effect.type === 'gain_member') {
    // 仕様互換の効果ID。実際は汎用スキルカードを1枚獲得する
    if (rewardSkillCards.length === 0) return state
    const picked = shuffle([...rewardSkillCards], random)[0]
    if (!picked) return state
    const instance: SkillCardInstance = {
      instanceId: nextInstanceId(state, picked.id),
      definition: picked,
    }
    delta.gainedMemberNames.push(picked.name)
    unlockedCardIds.push(picked.id)
    return appendToDiscard(state, instance)
  }
  if (effect.type === 'gain_item') {
    if (effect.itemId) {
      const next = tryGainItem(state, effect.itemId)
      return next ?? state
    }
    return grantRandomItem(state, random).state
  }
  return state
}

function applyEffects(
  state: ExplorationState,
  effects: readonly EventEffect[],
  random: () => number,
): { state: ExplorationState; delta: EventEffectDelta; unlockedCardIds: string[] } {
  const delta: EventEffectDelta = {
    stamina: 0,
    mental: 0,
    tokimeki: 0,
    gainedMemberNames: [],
    addedCurseNames: [],
    removedCurseCount: 0,
  }
  const unlockedCardIds: string[] = []
  let next = state
  for (const effect of effects) {
    next = applySingleEffect(next, effect, random, delta, unlockedCardIds)
  }
  return { state: next, delta, unlockedCardIds }
}

export function previewChoiceRate(
  state: ExplorationState,
  choice: EventChoice,
): SuccessRateBreakdown | null {
  if (choice.kind !== 'dice' || !choice.diceTag || choice.baseSuccessRate === undefined) {
    return null
  }
  return calculateSuccessRate(state, choice.diceTag, choice.baseSuccessRate)
}

export function resolveEventChoice(
  state: ExplorationState,
  event: EventDefinition,
  choiceId: string,
  random: () => number = Math.random,
): EventChoiceResolution | null {
  const choice = event.choices.find((candidate) => candidate.id === choiceId)
  if (!choice) return null

  if (choice.kind === 'guaranteed') {
    const applied = applyEffects(state, choice.successEffects, random)
    return {
      state: applied.state,
      dice: {
        roll: 0,
        successRate: 100,
        baseRate: 100,
        tagCount: 0,
        tag: null,
        outcome: 'guaranteed',
      },
      effects: choice.successEffects,
      resultText: choice.successText,
      exhausted: isExhausted(applied.state.stamina),
      delta: applied.delta,
      earnedTokimeki: Math.max(0, applied.delta.tokimeki),
      unlockedCardIds: applied.unlockedCardIds,
    }
  }

  if (!choice.diceTag || choice.baseSuccessRate === undefined) return null
  const rate = calculateSuccessRate(state, choice.diceTag, choice.baseSuccessRate)
  const { roll, outcome } = rollDice(rate.successRate, random)
  const success = outcome === 'success' || outcome === 'great_success'
  const baseEffects = success ? choice.successEffects : (choice.failureEffects ?? [])
  const effects: EventEffect[] =
    outcome === 'great_success'
      ? [...baseEffects, { type: 'tokimeki', value: GREAT_SUCCESS_TOKIMEKI }]
      : [...baseEffects]
  const applied = applyEffects(state, effects, random)
  const resultText = success
    ? outcome === 'great_success'
      ? `${choice.successText} 大成功ボーナスでトキメキ+${GREAT_SUCCESS_TOKIMEKI}！`
      : choice.successText
    : (choice.failureText ?? '失敗した…')

  return {
    state: applied.state,
    dice: {
      roll,
      successRate: rate.successRate,
      baseRate: rate.baseRate,
      tagCount: rate.tagCount,
      tag: rate.tag,
      outcome,
    },
    effects,
    resultText,
    exhausted: isExhausted(applied.state.stamina),
    delta: applied.delta,
    earnedTokimeki: Math.max(0, applied.delta.tokimeki),
    unlockedCardIds: applied.unlockedCardIds,
  }
}

export function summarizeEffects(effects: readonly EventEffect[]): string {
  if (effects.length === 0) return '変化なし'
  return effects
    .map((effect) => {
      if (effect.type === 'stamina') return `スタミナ${formatSigned(effect.value ?? 0)}`
      if (effect.type === 'mental') return `メンタル${formatSigned(effect.value ?? 0)}`
      if (effect.type === 'tokimeki') return `トキメキ${formatSigned(effect.value ?? 0)}`
      if (effect.type === 'add_curse') {
        return effect.curseId === 'curse_fatigue' ? 'お邪魔「疲労」追加' : 'お邪魔「不安」追加'
      }
      if (effect.type === 'remove_curse') return 'お邪魔1枚除去'
      return 'スキルカード獲得'
    })
    .join(' / ')
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}
