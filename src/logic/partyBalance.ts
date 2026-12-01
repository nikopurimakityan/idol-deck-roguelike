import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { synergies } from '../data/index.ts'
import type { ExplorationState, SkillCardInstance, TriggeredSynergy } from '../types/game.ts'
import { resolveMaxHandSize } from './cardOps.ts'

const PARTY = BALANCE_CONFIG.party

export const INITIAL_STAGE_SLOTS = PARTY.INITIAL_STAGE_SLOTS
export const MAX_STAGE_SLOTS = PARTY.MAX_STAGE_SLOTS
export const STAGE_SLOT_BASE_COST = PARTY.STAGE_SLOT_BASE_COST
export const STAGE_SLOT_COST_STEP = PARTY.STAGE_SLOT_COST_STEP
export const MAX_FULL_SYNERGIES = PARTY.MAX_FULL_SYNERGIES
export const OVERFLOW_SYNERGY_RATE = PARTY.OVERFLOW_SYNERGY_RATE
export const SMALL_PARTY_MAX_MEMBERS = PARTY.SMALL_PARTY_MAX_MEMBERS
export const SMALL_PARTY_AWAKENING_MULT = PARTY.SMALL_PARTY_AWAKENING_MULT
export const SMALL_PARTY_BASE_SCORE_MULT = PARTY.SMALL_PARTY_BASE_SCORE_MULT
export const LARGE_PARTY_THRESHOLD = PARTY.LARGE_PARTY_THRESHOLD
export const LARGE_PARTY_EXTRA_STAMINA_PER_MEMBER = PARTY.LARGE_PARTY_EXTRA_STAMINA_PER_MEMBER
export const LARGE_PARTY_UNIQUE_SCALE_STEP = PARTY.LARGE_PARTY_UNIQUE_SCALE_STEP
export const LARGE_PARTY_SYNERGY_FACTOR_STEP = PARTY.LARGE_PARTY_SYNERGY_FACTOR_STEP

/** 旧セーブ互換：未設定なら初期枠を返す */
export function resolveStageSlotLimit(
  state: Pick<ExplorationState, 'stageSlotLimit'> | { stageSlotLimit?: number },
): number {
  const raw = state.stageSlotLimit
  if (typeof raw !== 'number' || raw < 1) return INITIAL_STAGE_SLOTS
  return Math.min(MAX_STAGE_SLOTS, Math.max(INITIAL_STAGE_SLOTS, Math.floor(raw)))
}

/** ステージ拡張の購入価格 */
export function stageSlotExpandCost(currentLimit: number): number {
  const expanded = Math.max(0, currentLimit - INITIAL_STAGE_SLOTS)
  return STAGE_SLOT_BASE_COST + expanded * STAGE_SLOT_COST_STEP
}

export function canExpandStageSlots(currentLimit: number): boolean {
  return currentLimit < MAX_STAGE_SLOTS
}

/** 小数第2位丸め／整数は切り捨て */
export function applyOverflowRate(value: number, rate: number, asInteger: boolean): number {
  if (rate <= 0) return 0
  if (rate >= 1) return value
  const scaled = value * rate
  return asInteger ? Math.floor(scaled) : Math.round(scaled * 100) / 100
}

/** 大所帯時のシナジー効果係数（5人以下は1.0） */
export function largePartySynergyFactor(unitSize: number): number {
  if (unitSize <= LARGE_PARTY_THRESHOLD) return 1
  const extra = unitSize - LARGE_PARTY_THRESHOLD
  // 9人は中程度減衰、14人は下限で止めて極端な弱体化を防ぐ
  return Math.max(0.82, 1 - extra * LARGE_PARTY_SYNERGY_FACTOR_STEP)
}

/** 大所帯時の固有カード基礎スケール（5人以下は1.0） */
export function largePartyUniqueScale(unitSize: number): number {
  if (unitSize <= LARGE_PARTY_THRESHOLD) return 1
  const extra = unitSize - LARGE_PARTY_THRESHOLD
  return Math.max(0.88, 1 - extra * LARGE_PARTY_UNIQUE_SCALE_STEP)
}

function synergyExtraCount(synergy: TriggeredSynergy): number {
  let extras = 0
  if (synergy.turnStartVoltage) extras += 1
  if (synergy.turnStartFocus) extras += 1
  if (synergy.startingApBonus) extras += 1
  if (synergy.startingFocus) extras += 1
  if (synergy.startingVoltage) extras += 1
  const def = synergies.find((item) => item.id === synergy.id)
  if (def?.maxStaminaBonus) extras += 1
  return extras
}

/** 効果の重み（倍率＋付加効果数） */
export function synergyWeight(synergy: TriggeredSynergy): number {
  return synergy.bonusMult + synergyExtraCount(synergy)
}

function scaleSynergy(synergy: TriggeredSynergy, rate: number, overflow: boolean): TriggeredSynergy {
  if (rate <= 0) {
    return {
      ...synergy,
      bonusMult: 0,
      turnStartVoltage: undefined,
      turnStartFocus: undefined,
      startingApBonus: undefined,
      startingFocus: undefined,
      startingVoltage: undefined,
      overflow: true,
      appliedRate: 0,
    }
  }

  const scaleOptInt = (value: number | undefined) =>
    value === undefined ? undefined : applyOverflowRate(value, rate, true)

  return {
    ...synergy,
    bonusMult: applyOverflowRate(synergy.bonusMult, rate, false),
    turnStartVoltage: scaleOptInt(synergy.turnStartVoltage),
    turnStartFocus: scaleOptInt(synergy.turnStartFocus),
    startingApBonus: scaleOptInt(synergy.startingApBonus),
    startingFocus: scaleOptInt(synergy.startingFocus),
    startingVoltage: scaleOptInt(synergy.startingVoltage),
    overflow,
    appliedRate: rate,
  }
}

/**
 * 発動シナジーを重み降順で並べ、上位は100%、超過分は減衰率を掛ける。
 * OVERFLOW_SYNERGY_RATE が 0 のときは超過分を完全無効化する。
 * unitSize 指定時は大所帯係数も乗せる。
 */
export function applySynergyOverflowCap(
  list: readonly TriggeredSynergy[],
  unitSize?: number,
): TriggeredSynergy[] {
  const sorted = [...list].sort(
    (left, right) =>
      synergyWeight(right) - synergyWeight(left) || left.id.localeCompare(right.id),
  )
  const sizeFactor = unitSize === undefined ? 1 : largePartySynergyFactor(unitSize)
  return sorted.map((synergy, index) => {
    const overflow = index >= MAX_FULL_SYNERGIES
    const rate = overflow ? OVERFLOW_SYNERGY_RATE : sizeFactor
    return scaleSynergy(synergy, rate, overflow)
  })
}

/** 減衰適用後の maxStaminaBonus 合計 */
export function scaledMaxStaminaBonus(passives: readonly TriggeredSynergy[]): number {
  return passives.reduce((sum, synergy) => {
    const def = synergies.find((item) => item.id === synergy.id)
    const raw = def?.maxStaminaBonus ?? 0
    if (!raw) return sum
    const rate = synergy.overflow ? OVERFLOW_SYNERGY_RATE : (synergy.appliedRate ?? 1)
    return sum + applyOverflowRate(raw, rate, true)
  }, 0)
}

export type PartySizeBadge =
  | { kind: 'small'; label: string }
  | { kind: 'large'; label: string; staminaCost: number }
  | { kind: 'normal'; label: null }

export function largePartyExtraStamina(unitSize: number): number {
  if (unitSize <= LARGE_PARTY_THRESHOLD) return 0
  return (unitSize - LARGE_PARTY_THRESHOLD) * LARGE_PARTY_EXTRA_STAMINA_PER_MEMBER
}

export function partySizeBadge(unitSize: number): PartySizeBadge {
  if (unitSize <= SMALL_PARTY_MAX_MEMBERS) {
    return {
      kind: 'small',
      label: `少人数特権：覚醒×${SMALL_PARTY_AWAKENING_MULT}＆固有優先ドロー`,
    }
  }
  const drain = largePartyExtraStamina(unitSize)
  if (drain > 0) {
    return {
      kind: 'large',
      label: `大所帯負荷：ライブ後スタミナ -${drain}`,
      staminaCost: drain,
    }
  }
  return { kind: 'normal', label: null }
}

/** UI用：枠超過シナジーの表示ラベル */
export function synergyOverflowBadgeLabel(): string {
  if (OVERFLOW_SYNERGY_RATE <= 0) return '枠超過（発動外）'
  return `枠超過（${Math.round(OVERFLOW_SYNERGY_RATE * 100)}%）`
}

/**
 * 少人数時：ドロー後に固有スキルが手札に無ければ、山札／捨て札から引き上げる。
 * 手札が満杯なら非固有1枚を山札へ戻して入れ替える。
 */
export function ensureSmallPartyUniqueInHand(state: ExplorationState): ExplorationState {
  if (state.unit.length > SMALL_PARTY_MAX_MEMBERS) return state
  if (state.hand.some((card) => Boolean(card.definition.memberId))) return state

  const takeUnique = (
    pile: SkillCardInstance[],
  ): { unique: SkillCardInstance; rest: SkillCardInstance[] } | null => {
    const index = pile.findIndex((card) => Boolean(card.definition.memberId))
    if (index < 0) return null
    const unique = pile[index]!
    return { unique, rest: [...pile.slice(0, index), ...pile.slice(index + 1)] }
  }

  let drawPile = state.drawPile
  let discardPile = state.discardPile
  const fromDraw = takeUnique(drawPile)
  let unique: SkillCardInstance | null = null
  if (fromDraw) {
    unique = fromDraw.unique
    drawPile = fromDraw.rest
  } else {
    const fromDiscard = takeUnique(discardPile)
    if (!fromDiscard) return state
    unique = fromDiscard.unique
    discardPile = fromDiscard.rest
  }

  let hand = [...state.hand]
  if (hand.length < resolveMaxHandSize(state)) {
    return { ...state, hand: [...hand, unique], drawPile, discardPile }
  }

  const nonUniqueIndex = hand.findIndex((card) => !card.definition.memberId)
  if (nonUniqueIndex < 0) {
    // 入れ替え不可なら戻す
    return state
  }
  const removed = hand[nonUniqueIndex]!
  hand = [...hand.slice(0, nonUniqueIndex), ...hand.slice(nonUniqueIndex + 1), unique]
  return {
    ...state,
    hand,
    drawPile: [...drawPile, removed],
    discardPile,
  }
}

/**
 * 大人数ライブ勝利後の追加スタミナ消費。
 * 強制敗北を避けるため最低1は残す。
 */
export function applyLargePartyVictoryStamina(
  state: ExplorationState,
): { state: ExplorationState; drain: number } {
  const drain = largePartyExtraStamina(state.unit.length)
  if (drain <= 0) return { state, drain: 0 }
  const nextStamina = Math.max(1, state.stamina - drain)
  return {
    state: { ...state, stamina: nextStamina },
    drain,
  }
}
