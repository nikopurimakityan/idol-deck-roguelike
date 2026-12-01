import type {
  AppealResult,
  RelicDefinition,
  SkillAttribute,
  SkillCardDefinition,
  SynergyDefinition,
  TriggeredSynergy,
} from '../types/game.ts'
import { normalizeRelicEffects } from './effectHelpers.ts'
import { mentalMultiplierBonus } from './survivalRules.ts'
import { synergies as allSynergies } from '../data/index.ts'

/** ボルテージ10ごとに加算される倍率 */
export const VOLTAGE_BONUS_PER_10 = 0.2

function countTagsFromSets(tagSets: readonly string[][]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const tags of tagSets) {
    for (const tag of tags) {
      counts[tag] = (counts[tag] ?? 0) + 1
    }
  }
  return counts
}

/**
 * タグ集合（メンバー単位のタグ配列）からシナジーを評価する。
 * unitBuilder は string[][] を渡す。
 */
export function evaluateTriggeredSynergies(
  tagSets: readonly string[][],
  synergies: readonly SynergyDefinition[] = allSynergies,
): TriggeredSynergy[] {
  const counts = countTagsFromSets(tagSets)
  const triggered: TriggeredSynergy[] = []

  for (const synergy of synergies) {
    let matched = false
    if (synergy.condition === 'distinct_prefix') {
      const prefix = synergy.distinctPrefix ?? ''
      const distinct = new Set(
        Object.keys(counts).filter((tag) => tag.startsWith(prefix)),
      ).size
      matched = distinct >= (synergy.minDistinct ?? 0)
    } else if (synergy.condition === 'any_prefix_count') {
      // 同一プレフィックス付きタグの最大所持数（例: 同ユニット3人）
      const prefix = synergy.distinctPrefix ?? ''
      const excluded = new Set(synergy.excludedTags ?? [])
      const countCaps = synergy.prefixCountMax ?? {}
      let maxCount = 0
      for (const [tag, count] of Object.entries(counts)) {
        if (!tag.startsWith(prefix) || excluded.has(tag)) continue
        const cap = countCaps[tag]
        // 人数が上限を超えるタグは上位シナジー向けとして本判定から除外
        if (cap !== undefined && count > cap) continue
        maxCount = Math.max(maxCount, count)
      }
      matched = maxCount >= (synergy.minDistinct ?? 0)
    } else {
      const required = synergy.requiredTags ?? {}
      matched = Object.entries(required).every(([tag, need]) => (counts[tag] ?? 0) >= need)
    }

    if (!matched) continue
    triggered.push({
      id: synergy.id,
      name: synergy.name,
      bonusMult: synergy.bonusMult,
      description: synergy.description,
      ...(synergy.turnStartVoltage ? { turnStartVoltage: synergy.turnStartVoltage } : {}),
      ...(synergy.turnStartFocus ? { turnStartFocus: synergy.turnStartFocus } : {}),
      ...(synergy.startingApBonus ? { startingApBonus: synergy.startingApBonus } : {}),
      ...(synergy.startingFocus ? { startingFocus: synergy.startingFocus } : {}),
      ...(synergy.startingVoltage ? { startingVoltage: synergy.startingVoltage } : {}),
    })
  }

  return triggered
}

function skillTags(card: SkillCardDefinition): string[] {
  return card.attribute === 'free' ? [] : [card.attribute]
}

function attributePenalty(
  attribute: SkillAttribute,
  penalties: Record<string, number>,
): number {
  if (attribute === 'free') return 0
  return penalties[attribute] ?? 0
}

function relicScoreForCard(
  card: SkillCardDefinition,
  relics: readonly RelicDefinition[],
  effectiveCost: number,
): number {
  let total = 0
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'add_score') {
        total += effect.value
      } else if (effect.type === 'tag_bonus') {
        if (skillTags(card).includes(effect.tag)) {
          total += effect.value
        }
      } else if (effect.type === 'zero_cost_score_bonus' && effectiveCost === 0) {
        total += effect.value
      }
    }
  }
  return total
}

function relicAddMult(relics: readonly RelicDefinition[]): number {
  let total = 0
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'add_mult') total += effect.value
    }
  }
  return total
}

function relicFinalScoreMult(relics: readonly RelicDefinition[]): number {
  let mult = 1
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'final_score_mult') mult *= effect.value
    }
  }
  return mult
}

export function curseCountInDeck(
  cards: readonly { definition: SkillCardDefinition }[],
): number {
  return cards.filter((card) => card.definition.isCurse).length
}

export function relicCurseMult(
  relics: readonly RelicDefinition[],
  curseCount: number,
): number {
  let total = 0
  for (const relic of relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'mult_per_curse_in_deck') {
        total += effect.value * curseCount
      }
    }
  }
  return total
}

export interface AppealOptions {
  focus: number
  voltage: number
  unitPassiveMult: number
  mental: number
  tagBasePenalties?: Record<string, number>
  unitPassives?: readonly TriggeredSynergy[]
  /** 実行時の基礎点（アーキタイプ加算込み） */
  baseScoreOverride?: number
  /** 実行時コスト（0コストボーナス判定用） */
  effectiveCost?: number
  /** 追加倍率（コンボ・除外・お邪魔など） */
  extraMult?: number
  /** 次アピール乗算 */
  nextAppealMult?: number
  /** ターン乗算（メガホン） */
  turnScoreMult?: number
  /** デッキ内お邪魔枚数 */
  curseCount?: number
  /** 注目パート・センターリードなどの最終スコア乗算 */
  spotlightMult?: number
}

/**
 * 1枚のスキルカードによるアピール得点を計算する。
 */
export function calculateAppeal(
  card: SkillCardDefinition,
  relics: readonly RelicDefinition[],
  options: AppealOptions,
): AppealResult {
  const penalties = options.tagBasePenalties ?? {}
  const rawBase = options.baseScoreOverride ?? card.baseScore ?? 0
  const baseScore = Math.max(0, rawBase - attributePenalty(card.attribute, penalties))
  const focus = Math.max(0, options.focus)
  const effectiveCost = options.effectiveCost ?? card.cost
  const relicScore = relicScoreForCard(card, relics, effectiveCost)
  const scorePart = baseScore + focus + relicScore

  const voltageBonus = Math.floor(Math.max(0, options.voltage) / 10) * VOLTAGE_BONUS_PER_10
  const mentalMult = mentalMultiplierBonus(options.mental)
  const unitPassiveMult = options.unitPassiveMult
  const curseMult = relicCurseMult(relics, options.curseCount ?? 0)
  const extraMult = options.extraMult ?? 0
  const multiplier = 1 + voltageBonus + unitPassiveMult + mentalMult + curseMult + extraMult
  const relicFactor = 1 + relicAddMult(relics)
  const finalMult =
    (options.nextAppealMult ?? 1) *
    (options.turnScoreMult ?? 1) *
    (options.spotlightMult ?? 1) *
    relicFinalScoreMult(relics)
  const exactScore = scorePart * multiplier * relicFactor * finalMult
  const finalScore = Math.floor(exactScore)

  return {
    baseScore,
    focus,
    relicScore,
    scorePart,
    voltageBonus,
    unitPassiveMult,
    mentalMult,
    multiplier,
    relicMultFactor: relicFactor * finalMult,
    exactScore,
    finalScore,
    triggeredSynergies: [...(options.unitPassives ?? [])],
  }
}

/** @deprecated calculateAppeal を使う */
export function calculateScore(
  cards: readonly SkillCardDefinition[],
  _synergies: readonly SynergyDefinition[],
  relics: readonly RelicDefinition[],
  options: { mental?: number; tagBasePenalties?: Record<string, number> } = {},
): AppealResult {
  const card = cards[0]
  if (!card) {
    return {
      baseScore: 0,
      focus: 0,
      relicScore: 0,
      scorePart: 0,
      voltageBonus: 0,
      unitPassiveMult: 0,
      mentalMult: 0,
      multiplier: 1,
      relicMultFactor: 1,
      exactScore: 0,
      finalScore: 0,
      triggeredSynergies: [],
    }
  }
  return calculateAppeal(card, relics, {
    focus: 0,
    voltage: 0,
    unitPassiveMult: 0,
    mental: options.mental ?? 0,
    tagBasePenalties: options.tagBasePenalties,
  })
}

export function countTags(cards: readonly SkillCardDefinition[]): Record<string, number> {
  return countTagsFromSets(cards.map(skillTags))
}
