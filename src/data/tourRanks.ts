/** ツアーランク（アセンション）0〜10 の定義 */

export const MAX_TOUR_RANK = 10 as const
export type TourRank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export interface TourRankDefinition {
  rank: TourRank
  name: string
  /** UI用の短い効果要約（累積を含む） */
  summary: string
  /** このランクで新たに追加されるルール説明 */
  unlockRule: string
}

export const TOUR_RANKS: readonly TourRankDefinition[] = [
  {
    rank: 0,
    name: '通常ツアー',
    summary: '標準バランス',
    unlockRule: '通常ツアー（標準バランス）',
  },
  {
    rank: 1,
    name: '強敵増殖',
    summary: '強敵出現↑・強敵目標+12%',
    unlockRule: '強敵ライブの出現率アップ＆目標スコア +12%',
  },
  {
    rank: 2,
    name: '高難度ライブ',
    summary: '全ライブ目標+15%／強敵+12%',
    unlockRule: '全ライブの目標スコア +15%',
  },
  {
    rank: 3,
    name: 'スタミナ制限',
    summary: '初期最大スタミナ-10／目標強化',
    unlockRule: '初期最大スタミナ -10',
  },
  {
    rank: 4,
    name: 'ボス圧迫',
    summary: 'ボス目標+22%／スタミナ-10',
    unlockRule: 'ボスライブの目標スコアさらに +22%',
  },
  {
    rank: 5,
    name: '会場トラブル',
    summary: 'B4F以降の通常ライブに軽微トラブル',
    unlockRule: '通常ライブでも中盤（B4F以降）に軽微な会場トラブルが1回発生',
  },
  {
    rank: 6,
    name: '物価高騰',
    summary: 'ショップ価格+12%／トラブルあり',
    unlockRule: 'ショップ価格 +12%',
  },
  {
    rank: 7,
    name: '回復減少',
    summary: '休憩回復-15%／ショップ高騰',
    unlockRule: '休憩マスの回復量 -15%',
  },
  {
    rank: 8,
    name: '過密スケジュール',
    summary: 'ライブ後スタミナ消費+2',
    unlockRule: 'ライブ後のスタミナ消費 +2',
  },
  {
    rank: 9,
    name: '不安混入',
    summary: '開始時にお邪魔1枚混入',
    unlockRule: '開始時にお邪魔カード1枚が初期デッキに混入',
  },
  {
    rank: 10,
    name: 'グランドファイナル',
    summary: '全目標さらに+15%・最終ボス強化',
    unlockRule: 'グランドファイナル（全ライブ目標さらに +15%・最終ボス強化）',
  },
]

export function clampTourRank(value: number): TourRank {
  const n = Math.max(0, Math.min(MAX_TOUR_RANK, Math.floor(value)))
  return n as TourRank
}

export function findTourRank(rank: number): TourRankDefinition {
  const clamped = clampTourRank(rank)
  return TOUR_RANKS[clamped]!
}

/** 累積適用後の実効効果 */
export interface TourRankEffects {
  /** マップ生成の elite 重み加算（追加スロット数） */
  eliteWeightBonus: number
  /** 強敵目標倍率（乗算） */
  eliteTargetMult: number
  /** 全ライブ目標倍率 */
  allLiveTargetMult: number
  /** ボス目標追加倍率 */
  bossTargetMult: number
  /** Rank10 最終ボス追加倍率 */
  finalBossTargetMult: number
  /** 初期最大スタミナ差分 */
  maxStaminaDelta: number
  /** B4F以降の通常ライブに軽微トラブル */
  midLiveTrouble: boolean
  /** ショップ価格倍率 */
  shopPriceMult: number
  /** 休憩回復倍率 */
  restHealMult: number
  /** ライブ後追加スタミナ消費 */
  postLiveStaminaExtra: number
  /** 開始時お邪魔枚数 */
  startCurseCount: number
  /** 最終ボスの行動スタミナ追加 */
  finalBossActionStaminaExtra: number
}

export function resolveTourRankEffects(rank: number): TourRankEffects {
  const r = clampTourRank(rank)
  return {
    eliteWeightBonus: r >= 1 ? 2 : 0,
    eliteTargetMult: r >= 1 ? 1.12 : 1,
    allLiveTargetMult: (r >= 2 ? 1.15 : 1) * (r >= 10 ? 1.15 : 1),
    bossTargetMult: r >= 4 ? 1.22 : 1,
    finalBossTargetMult: r >= 10 ? 1.25 : 1,
    maxStaminaDelta: r >= 3 ? -10 : 0,
    midLiveTrouble: r >= 5,
    shopPriceMult: r >= 6 ? 1.12 : 1,
    restHealMult: r >= 7 ? 0.85 : 1,
    postLiveStaminaExtra: r >= 8 ? 2 : 0,
    startCurseCount: r >= 9 ? 1 : 0,
    finalBossActionStaminaExtra: r >= 10 ? 2 : 0,
  }
}
