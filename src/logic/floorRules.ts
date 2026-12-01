import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { FIRST_FLOOR_TARGET_SCORE } from '../types/game.ts'

/** 休憩エリアでカードを1枚加えるときのトキメキ */
export const CARD_ACQUIRE_COST = BALANCE_CONFIG.shop.CARD_ACQUIRE_COST

/** 休憩エリアでカードを1枚除外するときのトキメキ */
export const CARD_REMOVE_COST = BALANCE_CONFIG.shop.CARD_REMOVE_COST

/** 階層が1つ深くなるごとの目標スコア増加 */
const FLOOR_TARGET_STEP = BALANCE_CONFIG.floor.FLOOR_TARGET_STEP

/** オーバーキル評価ランク */
export type ClearRank = 'B' | 'A' | 'S' | 'SS'

export interface FloorReward {
  /** 階層に応じた基本報酬 */
  base: number
  /** 残っていた行動回数ぶんの加算 */
  actionBonus: number
  /** ルート・ボス由来の追加 */
  bonus: number
  /** ランク倍率適用前の小計 */
  preRankTotal: number
  /** 達成率（%） */
  scorePercent: number
  /** クリアランク */
  rank: ClearRank
  /** ランクによるトキメキ倍率 */
  rankRate: number
  /** ランクボーナスで増えたトキメキ */
  rankBonus: number
  total: number
}

/** 達成率からクリアランクを算出 */
export function calcClearRank(score: number, targetScore: number): ClearRank {
  const percent = calcScorePercent(score, targetScore)
  const { SS, S, A } = BALANCE_CONFIG.overkill.ranks
  if (percent >= SS.minPercent) return 'SS'
  if (percent >= S.minPercent) return 'S'
  if (percent >= A.minPercent) return 'A'
  return 'B'
}

/** 達成率（切り捨て%） */
export function calcScorePercent(score: number, targetScore: number): number {
  return Math.floor((score / Math.max(1, targetScore)) * 100)
}

/** ランクごとのトキメキ倍率 */
export function clearRankMultiplier(rank: ClearRank): number {
  return BALANCE_CONFIG.overkill.ranks[rank].rate
}

/** 次のランク閾値（達成率%）。SS到達済みなら null */
export function nextRankGoal(scorePercent: number): { rank: ClearRank; percent: number } | null {
  const { A, S, SS } = BALANCE_CONFIG.overkill.ranks
  if (scorePercent < A.minPercent) return { rank: 'A', percent: A.minPercent }
  if (scorePercent < S.minPercent) return { rank: 'S', percent: S.minPercent }
  if (scorePercent < SS.minPercent) return { rank: 'SS', percent: SS.minPercent }
  return null
}

/** 3の倍数階層をボスとする */
export function isBossFloor(floor: number): boolean {
  return floor > 0 && floor % 3 === 0
}

/** ルート倍率を掛ける前の基礎目標スコア */
export function baseTargetScoreForFloor(floor: number): number {
  return FIRST_FLOOR_TARGET_SCORE + (floor - 1) * FLOOR_TARGET_STEP
}

/** 互換用。基礎目標を返す（ボス倍率はルート適用側で行う） */
export function targetScoreForFloor(floor: number): number {
  return baseTargetScoreForFloor(floor)
}

/** クリア報酬 = ((基本 + 行動ボーナス) × 倍率 + 追加ボーナス) × ランク倍率 */
export function rewardForClear(
  floor: number,
  remainingActions: number,
  options: {
    rate?: number
    bonus?: number
    score?: number
    targetScore?: number
  } = {},
): FloorReward {
  const rate = options.rate ?? 1
  const bonus = options.bonus ?? 0
  const base =
    BALANCE_CONFIG.floor.REWARD_BASE + floor * BALANCE_CONFIG.floor.REWARD_PER_FLOOR
  const actionBonus =
    Math.max(0, remainingActions) * BALANCE_CONFIG.floor.REWARD_ACTION_BONUS
  const scaled = Math.floor((base + actionBonus) * rate)
  const preRankTotal = scaled + bonus
  const score = options.score ?? 0
  const targetScore = options.targetScore ?? 1
  const scorePercent = calcScorePercent(score, targetScore)
  const rank = calcClearRank(score, targetScore)
  const rankRate = clearRankMultiplier(rank)
  const total = Math.floor(preRankTotal * rankRate)
  return {
    base: Math.floor(base * rate),
    actionBonus: Math.floor(actionBonus * rate),
    bonus,
    preRankTotal,
    scorePercent,
    rank,
    rankRate,
    rankBonus: total - preRankTotal,
    total,
  }
}
