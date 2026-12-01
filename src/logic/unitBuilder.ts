import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { findSkillCardById, rewardSkillCards, synergies } from '../data/index.ts'
import type {
  IdolAttribute,
  MemberDefinition,
  SkillCardDefinition,
  SkillEffect,
  TriggeredSynergy,
  UniqueSkillDefinition,
} from '../types/game.ts'
import { MAX_UNIT_SIZE, MIN_UNIT_SIZE } from '../types/game.ts'
import {
  applySynergyOverflowCap,
  largePartyUniqueScale,
  scaledMaxStaminaBonus,
  SMALL_PARTY_AWAKENING_MULT,
  SMALL_PARTY_BASE_SCORE_MULT,
  SMALL_PARTY_MAX_MEMBERS,
} from './partyBalance.ts'
import { evaluateTriggeredSynergies } from './scoreEngine.ts'
import { MAX_STAMINA } from './survivalRules.ts'
import { shuffle } from './deckManager.ts'

/** 固定スターターの汎用カード枚数（属性アピール×4＋Volt×2＋輝き×2＋ケア＋手数） */
export const STARTER_GENERIC_COUNT = 10

/** センター属性に対応する基本アピールN札 */
const STARTER_APPEAL_BY_ATTR: Record<IdolAttribute, string> = {
  vocal: 'skill_vocal_flash',
  dance: 'skill_dance_step',
  visual: 'skill_visual_shine',
}

const STARTER_VOLTAGE_ID = 'skill_voltage_up'
const STARTER_FOCUS_ID = 'skill_focus_light'
const STARTER_MENTAL_ID = 'skill_mental_heal'
const STARTER_ROTATION_ID = 'skill_quick_tap'

/** センター属性に合わせた固定汎用5枚を返す */
export function buildFixedStarterGenerics(
  centerAttribute: IdolAttribute,
): SkillCardDefinition[] {
  const appealId = STARTER_APPEAL_BY_ATTR[centerAttribute] ?? 'skill_vocal_flash'
  const ids = [
    appealId,
    appealId,
    appealId,
    appealId,
    STARTER_VOLTAGE_ID,
    STARTER_VOLTAGE_ID,
    STARTER_FOCUS_ID,
    STARTER_FOCUS_ID,
    STARTER_MENTAL_ID,
    STARTER_ROTATION_ID,
  ]
  const cards: SkillCardDefinition[] = []
  for (const id of ids) {
    const found = findSkillCardById(id)
    if (!found) {
      throw new Error(`スターターカードが見つかりません: ${id}`)
    }
    cards.push(found)
  }
  return cards
}

/** 属性ごとの固有アピール基礎点 */
const UNIQUE_BASE_SCORE: Record<MemberDefinition['attribute'], number> = {
  vocal: 42,
  dance: 40,
  visual: 44,
}

/** おすすめ自動編成の人数プリセット */
export type UnitRecommendPreset = 'solo' | 'trio' | 'standard' | 'full'

export interface UnitStyleBonus {
  id: string
  label: string
  /** 固有カード全体への基礎倍率（CENTER以外にも適用しうる） */
  uniqueScale: number
  /** CENTER固有カードの基礎倍率（ソロは2.0、通常は1.5） */
  centerScale: number
  /** アピール倍率への加算 */
  appealMult: number
  /** 毎ターン初期APへの加算 */
  apBonus: number
  description: string
}

/** 人数に応じたスポットライト補正 */
export function getUnitStyleBonus(unitSize: number): UnitStyleBonus {
  const styles = BALANCE_CONFIG.unitStyles
  if (unitSize <= 1) {
    return {
      id: 'style_solo',
      label: 'ソロ・スポットライト',
      ...styles.solo,
      description: '固有カード強化＋アピール補正 / 毎ターンAP+1（AP4）',
    }
  }
  if (unitSize === 2) {
    return {
      id: 'style_duo',
      label: 'デュオ・スポットライト',
      ...styles.duo,
      description: '固有カード基礎効果1.5倍 / アピール倍率+0.4',
    }
  }
  if (unitSize === 3) {
    return {
      id: 'style_trio',
      label: 'トリオ・スポットライト',
      ...styles.trio,
      description: 'アピール倍率+0.2 / CENTER固有は1.5倍',
    }
  }
  return {
    id: 'style_standard',
    label: unitSize >= 6 ? '大型ステージ' : 'スタンダード編成',
    ...styles.standard,
    description:
      unitSize >= 6
        ? '大人数フォーメーション。グループシナジーを狙おう'
        : 'CENTER固有カードは基礎効果1.5倍',
  }
}

/** 覚醒Lv1ごとに基礎効果へ加算する割合 */
export const AWAKENING_BONUS_PER_LV = 0.3

export interface UniqueCardOptions {
  awakeningLv?: number
  /** 虹ヶ咲など：ソロ・デュオ時の追加倍率 */
  schoolSmallUnitBonus?: number
  /** 学校パッシブ：固有カード基礎点 +% */
  schoolUniqueBaseScaleBonus?: number
}

function scaleOptional(value: number | undefined, scale: number): number | undefined {
  if (value === undefined) return undefined
  return Math.round(value * scale)
}

function scaleUniqueEffects(
  effects: readonly SkillEffect[] | undefined,
  scale: number,
): SkillEffect[] | undefined {
  if (!effects || effects.length === 0) return effects ? [...effects] : undefined
  return effects.map((effect) => {
    if (
      effect.type === 'exhaust_self' ||
      effect.type === 'zero_cost_other_hand' ||
      effect.type === 'reshuffle_hand' ||
      effect.type === 'change_part' ||
      effect.type === 'belief' ||
      effect.type === 'stage_mode' ||
      effect.type === 'imitation'
    ) {
      return effect
    }
    if (effect.type === 'exhaust_other') {
      return { ...effect, value: Math.round(effect.value * scale) }
    }
    if (effect.type === 'spawn_token') {
      return { ...effect, count: Math.max(1, Math.round(effect.count * scale)) }
    }
    if (
      effect.type === 'turn_mult_bonus' ||
      effect.type === 'next_voltage_mult' ||
      effect.type === 'next_focus_mult' ||
      effect.type === 'mult_per_cards_played' ||
      effect.type === 'mult_per_exhausted' ||
      effect.type === 'mult_per_curse' ||
      effect.type === 'next_appeal_mult'
    ) {
      // 倍率系は覚醒スケールの平方根で抑え、指数爆発を防ぐ
      const soft = Math.sqrt(Math.max(0.25, scale))
      return { ...effect, value: Math.round(effect.value * soft * 100) / 100 }
    }
    if ('value' in effect) {
      return { ...effect, value: Math.round(effect.value * scale) }
    }
    return effect
  })
}

/** 人数・覚醒・少人数／大所帯補正をまとめた固有スケール */
function resolveUniqueScale(
  isCenter: boolean,
  unitSize: number,
  options: UniqueCardOptions,
): number {
  const style = getUnitStyleBonus(unitSize)
  let scale = isCenter ? style.centerScale : style.uniqueScale
  const awakeningLv = Math.max(0, options.awakeningLv ?? 0)
  const awakeningMult =
    unitSize <= SMALL_PARTY_MAX_MEMBERS ? SMALL_PARTY_AWAKENING_MULT : 1
  scale *= 1 + AWAKENING_BONUS_PER_LV * awakeningLv * awakeningMult
  if (unitSize <= SMALL_PARTY_MAX_MEMBERS) {
    scale *= SMALL_PARTY_BASE_SCORE_MULT
  }
  scale *= largePartyUniqueScale(unitSize)
  if ((unitSize === 1 || unitSize === 2) && (options.schoolSmallUnitBonus ?? 0) > 0) {
    scale *= 1 + (options.schoolSmallUnitBonus ?? 0)
  }
  if ((options.schoolUniqueBaseScaleBonus ?? 0) > 0) {
    scale *= 1 + (options.schoolUniqueBaseScaleBonus ?? 0)
  }
  return scale
}

/** JSON固有スキル定義へ覚醒・編成スケールを適用する */
function applyUniqueSkillOverride(
  member: MemberDefinition,
  unique: UniqueSkillDefinition,
  isCenter: boolean,
  unitSize: number,
  options: UniqueCardOptions,
): SkillCardDefinition {
  const awakeningLv = Math.max(0, options.awakeningLv ?? 0)
  const scale = resolveUniqueScale(isCenter, unitSize, options)
  const starText = awakeningLv > 0 ? ` ★${awakeningLv}` : ''
  const baseName = unique.name ?? `${member.name}の固有スキル`
  return {
    id: `unique_${member.id}`,
    name: `${baseName}${starText}`,
    cost: unique.cost,
    category: unique.category,
    attribute: unique.attribute ?? member.attribute,
    baseScore: scaleOptional(unique.baseScore, scale),
    voltageGain: scaleOptional(unique.voltageGain, scale),
    focusGain: scaleOptional(unique.focusGain, scale),
    drawCount: unique.drawCount,
    apGain: unique.apGain,
    mentalGain: scaleOptional(unique.mentalGain, scale),
    staminaCost: unique.staminaCost,
    ...(unique.exhaust ? { exhaust: true } : {}),
    ...(unique.standby ? { standby: true } : {}),
    ...(unique.opening ? { opening: true } : {}),
    ...(unique.anthemEffect ? { anthemEffect: unique.anthemEffect } : {}),
    description: unique.description,
    effects: scaleUniqueEffects(unique.effects, scale),
    ...(unique.upgradeStyle ? { upgradeStyle: unique.upgradeStyle } : {}),
    memberId: member.id,
    color: member.color,
  }
}

/**
 * メンバーの名前・カラー・属性を反映した固有スキルを生成する。
 * uniqueSkill がある場合はそれを優先し、覚醒・編成スケールのみ乗せる。
 */
export function createUniqueSkillCard(
  member: MemberDefinition,
  isCenter: boolean,
  unitSize: number,
  options: UniqueCardOptions = {},
): SkillCardDefinition {
  if (member.uniqueSkill) {
    return applyUniqueSkillOverride(member, member.uniqueSkill, isCenter, unitSize, options)
  }

  const awakeningLv = Math.max(0, options.awakeningLv ?? 0)
  const awakeningMult =
    unitSize <= SMALL_PARTY_MAX_MEMBERS ? SMALL_PARTY_AWAKENING_MULT : 1
  const scale = resolveUniqueScale(isCenter, unitSize, options)
  const baseScore = Math.round(UNIQUE_BASE_SCORE[member.attribute] * scale)
  const voltageGain = Math.max(1, Math.round((isCenter ? 2 : 1) * scale))
  const focusGain =
    awakeningLv > 0
      ? Math.max(
          1,
          Math.round(2 * AWAKENING_BONUS_PER_LV * awakeningLv * awakeningMult * scale),
        )
      : undefined
  const cost = isCenter ? 2 : 1
  const starText = awakeningLv > 0 ? ` ★${awakeningLv}` : ''
  return {
    id: `unique_${member.id}`,
    name: isCenter
      ? `${member.name}のセンターアピール${starText}`
      : `${member.name}のアピール${starText}`,
    cost,
    category: 'appeal',
    attribute: member.attribute,
    baseScore,
    voltageGain,
    ...(focusGain ? { focusGain } : {}),
    description: isCenter
      ? `CENTER専用。基礎効果×${scale.toFixed(2)}の${member.name}固有アピール。`
      : `基礎効果×${scale.toFixed(2)}の${member.name}固有アピール。`,
    memberId: member.id,
    color: member.color,
  }
}

/** UI表示用の固有スキル要約 */
export function summarizeUniqueSkill(member: MemberDefinition): string {
  const card = createUniqueSkillCard(member, false, 5)
  const parts: string[] = [`コスト${card.cost}`]
  if (card.baseScore) parts.push(`基礎点${card.baseScore}`)
  if (card.voltageGain) parts.push(`Volt+${card.voltageGain}`)
  if (card.focusGain) parts.push(`輝き+${card.focusGain}`)
  if (card.drawCount) parts.push(`ドロー${card.drawCount}`)
  if (card.apGain) parts.push(`AP+${card.apGain}`)
  if (card.effects && card.effects.length > 0) {
    parts.push(card.effects.map((effect) => effect.type).join(','))
  }
  return `${card.name}（${parts.join(' / ')}）`
}

/** 編成メンバー分の固有スキルを作る */
export function createUnitUniqueSkills(
  unit: readonly MemberDefinition[],
  centerMemberId: string,
  optionsByMember: ReadonlyMap<string, UniqueCardOptions> = new Map(),
): SkillCardDefinition[] {
  assertValidUnit(unit, centerMemberId)
  return unit.map((member) =>
    createUniqueSkillCard(
      member,
      member.id === centerMemberId,
      unit.length,
      optionsByMember.get(member.id) ?? {},
    ),
  )
}

/** アピール枠を最低限確保した汎用カード抽選（スコア0事故防止） */
export function pickBalancedGenerics(
  count: number,
  random: () => number = Math.random,
  options: { rarities?: ReadonlyArray<'N' | 'R' | 'SR' | 'UR'>; minAppeal?: number } = {},
): SkillCardDefinition[] {
  const rarities = options.rarities ?? ['N', 'R', 'SR']
  const minAppeal = Math.min(count, Math.max(1, options.minAppeal ?? 2))
  const pool = rewardSkillCards.filter(
    (card) => !card.isCurse && rarities.includes((card.rarity ?? 'N') as 'N' | 'R' | 'SR' | 'UR'),
  )
  const appeals = shuffle(
    pool.filter((card) => card.category === 'appeal' && (card.baseScore ?? 0) > 0),
    random,
  )
  const others = shuffle(
    pool.filter((card) => !(card.category === 'appeal' && (card.baseScore ?? 0) > 0)),
    random,
  )
  const picked: SkillCardDefinition[] = []
  const used = new Set<string>()
  // 0コスト→1コストの順で低コストアピールを最低1枚確保（スコア0事故対策）
  const lowCostAppeal =
    appeals.find((card) => card.cost === 0) ?? appeals.find((card) => card.cost <= 1)
  if (lowCostAppeal) {
    picked.push(lowCostAppeal)
    used.add(lowCostAppeal.id)
  }
  for (const card of appeals) {
    if (picked.length >= minAppeal) break
    if (used.has(card.id)) continue
    picked.push(card)
    used.add(card.id)
  }
  for (const card of [...appeals, ...others]) {
    if (picked.length >= count) break
    if (used.has(card.id)) continue
    picked.push(card)
    used.add(card.id)
  }
  return picked
}

/** 固有カード＋汎用基本カードで初期デッキ定義を作る */
export function buildStarterSkillDefinitions(
  unit: readonly MemberDefinition[],
  centerMemberId: string,
  _random: () => number = Math.random,
  optionsByMember: ReadonlyMap<string, UniqueCardOptions> = new Map(),
): SkillCardDefinition[] {
  const uniques = createUnitUniqueSkills(unit, centerMemberId, optionsByMember)
  const center = unit.find((member) => member.id === centerMemberId) ?? unit[0]
  const generics = buildFixedStarterGenerics(center?.attribute ?? 'vocal')
  return [...uniques, ...generics]
}

/** 非アピール単騎向けのライブスコア補正 */
export const SOLO_SUPPORT_SCORE_MULT = 1.25

/** 出場1人かつ固有がアピール以外ならソロ応援補正が有効 */
export function isSoloSupportScoreBoostActive(state: {
  unit: readonly MemberDefinition[]
}): boolean {
  if (state.unit.length !== 1) return false
  const member = state.unit[0]
  return Boolean(member?.uniqueSkill && member.uniqueSkill.category !== 'appeal')
}

/**
 * 1人スタートかつ固有がアピール以外のとき、
 * センター属性の基本アピールを最大2枚強化済みにして序盤火力を補う。
 */
export function applySoloSupportStarterUpgrade<
  T extends {
    activeMemberIds: readonly string[]
    unit: readonly MemberDefinition[]
    drawPile: Array<{
      instanceId: string
      definition: SkillCardDefinition
      upgraded?: boolean
    }>
  },
>(state: T): T {
  if (state.activeMemberIds.length !== 1) return state
  const soloId = state.activeMemberIds[0]
  const member =
    state.unit.find((entry) => entry.id === soloId) ?? state.unit[0]
  if (!member?.uniqueSkill || member.uniqueSkill.category === 'appeal') {
    return state
  }

  const preferredId = STARTER_APPEAL_BY_ATTR[member.attribute]
  const drawPile = [...state.drawPile]
  let remaining = 2

  for (let index = 0; index < drawPile.length && remaining > 0; index += 1) {
    const card = drawPile[index]!
    if (
      card.definition.id === preferredId &&
      !card.definition.memberId &&
      !card.upgraded
    ) {
      drawPile[index] = { ...card, upgraded: true }
      remaining -= 1
    }
  }

  for (let index = 0; index < drawPile.length && remaining > 0; index += 1) {
    const card = drawPile[index]!
    if (
      card.definition.category === 'appeal' &&
      !card.definition.memberId &&
      !card.upgraded
    ) {
      drawPile[index] = { ...card, upgraded: true }
      remaining -= 1
    }
  }

  return { ...state, drawPile }
}

export function memberTags(member: MemberDefinition): string[] {
  const tags = [member.group, member.attribute]
  if (member.unit) tags.push(`unit_${member.unit}`)
  if (member.grade) tags.push(`grade_${member.grade}`)
  if (member.generation) tags.push(`generation_${member.generation}`)
  return tags
}

export function evaluateUnitPassives(unit: readonly MemberDefinition[]): TriggeredSynergy[] {
  const tagSets = unit.map(memberTags)
  return applySynergyOverflowCap(evaluateTriggeredSynergies(tagSets, synergies), unit.length)
}

/** シナジー倍率 + スタイルのアピール倍率 */
export function unitPassiveMultiplier(unit: readonly MemberDefinition[]): number {
  const style = getUnitStyleBonus(unit.length)
  const synergyMult = evaluateUnitPassives(unit).reduce((sum, synergy) => sum + synergy.bonusMult, 0)
  return synergyMult + style.appealMult
}

/** シナジー由来の毎ターンAP加算 */
export function unitSynergyApBonus(unit: readonly MemberDefinition[]): number {
  return evaluateUnitPassives(unit).reduce(
    (sum, synergy) => sum + (synergy.startingApBonus ?? 0),
    0,
  )
}

/** シナジー由来の毎ターン開始ボルテージ */
export function unitSynergyTurnStartVoltage(unit: readonly MemberDefinition[]): number {
  return evaluateUnitPassives(unit).reduce(
    (sum, synergy) => sum + (synergy.turnStartVoltage ?? 0),
    0,
  )
}

/** シナジー由来の毎ターン開始輝き */
export function unitSynergyTurnStartFocus(unit: readonly MemberDefinition[]): number {
  return evaluateUnitPassives(unit).reduce(
    (sum, synergy) => sum + (synergy.turnStartFocus ?? 0),
    0,
  )
}

/** シナジー由来のライブ開始輝き */
export function unitSynergyStartingFocus(unit: readonly MemberDefinition[]): number {
  return evaluateUnitPassives(unit).reduce(
    (sum, synergy) => sum + (synergy.startingFocus ?? 0),
    0,
  )
}

/** シナジー由来のライブ開始ボルテージ（毎ターン分とは別） */
export function unitSynergyStartingVoltage(unit: readonly MemberDefinition[]): number {
  return evaluateUnitPassives(unit).reduce(
    (sum, synergy) => sum + (synergy.startingVoltage ?? 0),
    0,
  )
}

/** フルメンバー等の最大スタミナボーナス合計（枠超過減衰込み） */
export function unitMaxStaminaBonus(unit: readonly MemberDefinition[]): number {
  return scaledMaxStaminaBonus(evaluateUnitPassives(unit))
}

export function resolveUnitMaxStamina(unit: readonly MemberDefinition[]): number {
  return MAX_STAMINA + unitMaxStaminaBonus(unit)
}

export function recommendUnit(
  pool: readonly MemberDefinition[],
  preset: UnitRecommendPreset = 'standard',
  random: () => number = Math.random,
): MemberDefinition[] {
  if (pool.length === 0) {
    throw new Error('メンバープールが空です')
  }

  let target =
    preset === 'solo' ? 1 : preset === 'trio' ? 3 : preset === 'standard' ? 5 : pool.length
  target = Math.min(MAX_UNIT_SIZE, Math.max(MIN_UNIT_SIZE, target))
  target = Math.min(target, pool.length)

  const shuffled = shuffle([...pool], random)
  const unit: MemberDefinition[] = []
  for (const member of shuffled) {
    if (unit.length >= target) break
    if (!unit.some((item) => item.id === member.id)) {
      unit.push(member)
    }
  }
  return unit
}

export function centerMember(
  unit: readonly MemberDefinition[],
  centerMemberId: string,
): MemberDefinition {
  const center = unit.find((member) => member.id === centerMemberId)
  if (!center) {
    throw new Error('CENTERメンバーが未設定です')
  }
  return center
}

export function assertValidUnit(unit: readonly MemberDefinition[], centerMemberId: string): void {
  if (unit.length < MIN_UNIT_SIZE || unit.length > MAX_UNIT_SIZE) {
    throw new Error(`編成は${MIN_UNIT_SIZE}〜${MAX_UNIT_SIZE}人です`)
  }
  const ids = new Set(unit.map((member) => member.id))
  if (ids.size !== unit.length) {
    throw new Error('編成メンバーが重複しています')
  }
  if (!ids.has(centerMemberId)) {
    throw new Error('CENTERは編成内のメンバーである必要があります')
  }
}

export function pickDefaultCenterId(unit: readonly MemberDefinition[]): string {
  if (unit.length === 0) {
    throw new Error('編成が空です')
  }
  return unit[Math.floor((unit.length - 1) / 2)]!.id
}
