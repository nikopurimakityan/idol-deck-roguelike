/** 学校選択ID（ランダムは別フラグ） */
export type SchoolId =
  | 'allstar'
  | 'group_muse'
  | 'group_aqours'
  | 'group_nijigasaki'
  | 'group_liella'
  | 'group_hasunosora'
  | 'group_musical'
  | 'group_ikizulive'

export interface SchoolDefinition {
  id: SchoolId
  label: string
  shortLabel: string
  /** 部室ボーナスの説明文 */
  bonusDescription: string
  /** 初期トキメキ */
  startingTokimeki: number
  /** ライブ開始ボルテージ */
  startingVoltage: number
  /** 1ターン目の追加AP */
  firstTurnApBonus: number
  /** 固有スキル基礎点倍率（0.1 = +10%） */
  uniqueBaseScaleBonus: number
  /** ソロ・デュオ固有カード追加倍率（0.25 = +25%） */
  smallUnitUniqueBonus: number
  /** 余りAP持ち越し上限 */
  carryApMax: number
  /** 輝き獲得倍率（1.25 = +25%） */
  focusGainRate: number
  /** 最大メンタル加算 */
  maxMentalBonus: number
  /** メンタル回復倍率 */
  mentalHealRate: number
  /** スカウト費用割引（初回） */
  scoutCostDiscount: number
  /** 越境シナジー追加倍率 */
  crossoverSynergyBonus: number
}

export const SCHOOLS: readonly SchoolDefinition[] = [
  {
    id: 'group_muse',
    label: "μ's",
    shortLabel: "μ's",
    bonusDescription: '1ターン目AP+1 ＆ 全メンバー固有スキル基礎点 +10%',
    startingTokimeki: 0,
    startingVoltage: 0,
    firstTurnApBonus: 1,
    uniqueBaseScaleBonus: 0.1,
    smallUnitUniqueBonus: 0,
    carryApMax: 0,
    focusGainRate: 1,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'group_aqours',
    label: 'Aqours',
    shortLabel: 'Aqours',
    bonusDescription: '毎ライブ開始時、ボルテージ+10からスタート',
    startingTokimeki: 0,
    startingVoltage: 10,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0,
    carryApMax: 0,
    focusGainRate: 1,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'group_nijigasaki',
    label: '虹ヶ咲学園スクールアイドル同好会',
    shortLabel: '虹ヶ咲',
    bonusDescription: 'ソロ・デュオ時の固有カード基礎効果 +25%',
    startingTokimeki: 0,
    startingVoltage: 0,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0.25,
    carryApMax: 0,
    focusGainRate: 1,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'group_liella',
    label: 'Liella!',
    shortLabel: 'Liella!',
    bonusDescription: 'ターン終了時、余ったAPを次ターンへ最大1持ち越し',
    startingTokimeki: 0,
    startingVoltage: 0,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0,
    carryApMax: 1,
    focusGainRate: 1,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'group_hasunosora',
    label: '蓮ノ空女学院スクールアイドルクラブ',
    shortLabel: '蓮ノ空',
    bonusDescription: 'スキル使用による輝き獲得量 +25%',
    startingTokimeki: 0,
    startingVoltage: 0,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0,
    carryApMax: 0,
    focusGainRate: 1.25,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'group_musical',
    label: 'スクールアイドルミュージカル',
    shortLabel: 'ミュージカル',
    bonusDescription: '最大メンタル +20、メンタル回復効果 +20%',
    startingTokimeki: 0,
    startingVoltage: 0,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0,
    carryApMax: 0,
    focusGainRate: 1,
    maxMentalBonus: 20,
    mentalHealRate: 1.2,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'group_ikizulive',
    label: 'イキヅライブ！',
    shortLabel: 'イキヅライブ',
    bonusDescription: '各休憩エリアでの初回スカウトガチャ費用 -10',
    startingTokimeki: 0,
    startingVoltage: 0,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0,
    carryApMax: 0,
    focusGainRate: 1,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 10,
    crossoverSynergyBonus: 0,
  },
  {
    id: 'allstar',
    label: 'オールスター',
    shortLabel: 'オールスター',
    bonusDescription: '初期トキメキ +30、越境シナジー倍率 +0.5',
    startingTokimeki: 30,
    startingVoltage: 0,
    firstTurnApBonus: 0,
    uniqueBaseScaleBonus: 0,
    smallUnitUniqueBonus: 0,
    carryApMax: 0,
    focusGainRate: 1,
    maxMentalBonus: 0,
    mentalHealRate: 1,
    scoutCostDiscount: 0,
    crossoverSynergyBonus: 0.5,
  },
]

/** ランダム学校スタート時の追加トキメキ */
export const RANDOM_SCHOOL_TOKIMEKI_BONUS = 25

export function findSchool(id: SchoolId): SchoolDefinition {
  const school = SCHOOLS.find((item) => item.id === id)
  if (!school) {
    throw new Error(`未知の学校です: ${id}`)
  }
  return school
}

/** ランダム抽選対象（オールスター以外の7校） */
export function pickRandomSchool(random: () => number = Math.random): SchoolId {
  const pool = SCHOOLS.filter((school) => school.id !== 'allstar')
  const index = Math.floor(random() * pool.length)
  return pool[index]?.id ?? 'group_muse'
}

/** 診断用: オールスター含む全学校を均等抽選 */
export function pickEqualSchoolIncludingAllstar(
  random: () => number = Math.random,
): SchoolId {
  const index = Math.floor(random() * SCHOOLS.length)
  return SCHOOLS[index]?.id ?? 'group_muse'
}
