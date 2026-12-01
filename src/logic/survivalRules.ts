/** サバイバルゲージと状態判定（フェーズA） */

import { BALANCE_CONFIG } from '../data/balanceConfig.ts'

export const MAX_STAMINA = BALANCE_CONFIG.survival.MAX_STAMINA
export const MAX_MENTAL = BALANCE_CONFIG.survival.MAX_MENTAL

/** これ以下で疲労。階層開始の入れ替え回数が -1 */
export const STAMINA_FATIGUE_THRESHOLD = BALANCE_CONFIG.survival.STAMINA_FATIGUE_THRESHOLD

/** これ以上で絶好調。基本倍率にボーナス */
export const MENTAL_PEAK_THRESHOLD = 80

/** これ以下で不安定。階層開始時に「不安」が混入 */
export const MENTAL_UNSTABLE_THRESHOLD = 30

/** 絶好調時に基本倍率へ足す値 */
export const MENTAL_PEAK_MULT = 0.5

/** マップで1マス進むたびに減るスタミナ */
export const FLOOR_STAMINA_COST = BALANCE_CONFIG.survival.FLOOR_STAMINA_COST

/**
 * 入場コストを払い切れず STA1 で入場するときの
 * 未払いスタミナ1あたりのメンタル代償。
 */
export const ENTRY_SHORTFALL_MENTAL_PENALTY = 8

/** @deprecated FLOOR_STAMINA_COST と同義 */
export const MAP_STEP_STAMINA_COST = FLOOR_STAMINA_COST

/** 休憩エリアでの回復 */
export const GAUGE_RECOVER_COST = 15
export const GAUGE_RECOVER_AMOUNT = 30

/** お邪魔カード「不安」の定義ID */
export const ANXIETY_CARD_ID = 'curse_anxiety'

/** お邪魔カード「疲労」の定義ID */
export const FATIGUE_CARD_ID = 'curse_fatigue'

export type SurvivalStatusId = 'peak' | 'stable' | 'fatigue' | 'unstable' | 'exhausted'

export interface SurvivalStatus {
  id: SurvivalStatusId
  label: string
}

/** 0〜max に収める */
export function clampGauge(value: number, max: number): number {
  return Math.min(max, Math.max(0, value))
}

/**
 * ライブ外（マップ移動・イベント・クリア後処理）では
 * スタミナを最低1残し、移動コスト等でゲームオーバーにしない。
 */
export function clampStaminaOutsideLive(value: number, max: number): number {
  return Math.min(max, Math.max(1, value))
}

/** ライブ外のスタミナ増減。減少時も最低1を残す */
export function applyStaminaDeltaOutsideLive(
  stamina: number,
  delta: number,
  max: number,
): number {
  if (delta >= 0) return clampGauge(stamina + delta, max)
  return clampStaminaOutsideLive(stamina + delta, max)
}

/** メンタルダメージ適用に必要な最小状態 */
export interface MentalDamageState {
  mental: number
  mentalBarrier: number
  beliefThisTurn: boolean
}

export interface MentalDamageResult {
  mental: number
  mentalBarrier: number
  /** ビリーフで全無効化したか */
  preventedByBelief: boolean
  /** バリアが吸収した量 */
  absorbedByBarrier: number
  /** メンタル本体に通った量 */
  dealtToMental: number
  logs: string[]
}

/**
 * メンタルダメージ。ビリーフ → メンタルバリア → メンタル本体の順で処理する。
 */
export function applyMentalDamage(
  state: MentalDamageState,
  amount: number,
): MentalDamageResult {
  if (amount <= 0) {
    return {
      mental: state.mental,
      mentalBarrier: state.mentalBarrier,
      preventedByBelief: false,
      absorbedByBarrier: 0,
      dealtToMental: 0,
      logs: [],
    }
  }
  if (state.beliefThisTurn) {
    return {
      mental: state.mental,
      mentalBarrier: state.mentalBarrier,
      preventedByBelief: true,
      absorbedByBarrier: 0,
      dealtToMental: 0,
      logs: ['ビリーフでダメージ無効！'],
    }
  }
  const absorbedByBarrier = Math.min(state.mentalBarrier, amount)
  const dealtToMental = amount - absorbedByBarrier
  const logs: string[] = []
  if (absorbedByBarrier > 0) {
    logs.push(`メンタルバリアで${absorbedByBarrier}軽減`)
  }
  return {
    mental: Math.max(0, state.mental - dealtToMental),
    mentalBarrier: state.mentalBarrier - absorbedByBarrier,
    preventedByBelief: false,
    absorbedByBarrier,
    dealtToMental,
    logs,
  }
}

/** 疲労時は -1、最低1回 */
export function redrawsForStamina(stamina: number, baseRedraws: number): number {
  const reduced = stamina <= STAMINA_FATIGUE_THRESHOLD ? baseRedraws - 1 : baseRedraws
  return Math.max(1, reduced)
}

/** メンタル絶好調なら基本倍率への加算。それ以外は 0 */
export function mentalMultiplierBonus(mental: number): number {
  return mental >= MENTAL_PEAK_THRESHOLD ? MENTAL_PEAK_MULT : 0
}

export function isUnstableMental(mental: number): boolean {
  return mental <= MENTAL_UNSTABLE_THRESHOLD
}

export function isFatigued(stamina: number): boolean {
  return stamina > 0 && stamina <= STAMINA_FATIGUE_THRESHOLD
}

export function isExhausted(stamina: number): boolean {
  return stamina <= 0
}

/** 画面上部に出す短い状態バッジ */
export function survivalStatuses(stamina: number, mental: number): SurvivalStatus[] {
  const statuses: SurvivalStatus[] = []
  if (isExhausted(stamina)) {
    statuses.push({ id: 'exhausted', label: '限界' })
  } else if (isFatigued(stamina)) {
    statuses.push({ id: 'fatigue', label: '疲労' })
  }
  if (mental >= MENTAL_PEAK_THRESHOLD) {
    statuses.push({ id: 'peak', label: '絶好調' })
  } else if (isUnstableMental(mental)) {
    statuses.push({ id: 'unstable', label: '不安定' })
  }
  if (statuses.length === 0) {
    statuses.push({ id: 'stable', label: '安定' })
  }
  return statuses
}
