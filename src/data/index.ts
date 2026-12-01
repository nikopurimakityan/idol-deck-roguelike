import itemsJson from './items.json' with { type: 'json' }
import membersJson from './members.json' with { type: 'json' }
import relicsJson from './relics.json' with { type: 'json' }
import skillCardsJson from './skillCards.json' with { type: 'json' }
import startBlessingsJson from './startBlessings.json' with { type: 'json' }
import synergiesJson from './synergies.json' with { type: 'json' }
import type {
  AnthemEffect,
  AnthemEffectType,
  IdolAttribute,
  ItemDefinition,
  ItemEffect,
  MemberDefinition,
  MemberGrade,
  RelicDefinition,
  RelicEffect,
  RelicEffectType,
  RelicTier,
  SkillAttribute,
  SkillCardDefinition,
  SkillCategory,
  SkillEffect,
  SkillRarity,
  SkillUpgradeStyle,
  StartBlessingDefinition,
  StartBlessingEffect,
  StartBlessingTag,
  SynergyCondition,
  SynergyDefinition,
  UniqueSkillDefinition,
} from '../types/game.ts'
import { ANTHEM_EFFECT_TYPES, MEMBER_GRADES } from '../types/game.ts'
import { readingOf } from './memberReadings.ts'

const RELIC_EFFECT_TYPES: readonly RelicEffectType[] = [
  'add_score',
  'add_mult',
  'tag_bonus',
  'voltage_when_cards_played',
  'focus_when_exhausted',
  'zero_cost_score_bonus',
  'mult_per_curse_in_deck',
  'retrigger_first_if_unit_le',
  'extra_draw_if_unit_ge',
  'first_turn_ap',
  'final_score_mult',
  'max_ap_bonus',
  'hand_size_delta',
  'rest_heal_mult',
  'shop_price_mult',
  'start_live_add_curse',
  'post_live_stamina_loss',
  'stage_slot_bonus',
  'extra_draw_always',
]

const RELIC_TIERS = ['normal', 'boss'] as const
const START_BLESSING_TAGS = ['normal', 'high_risk', 'stage_slot'] as const
const CURSE_IDS = ['curse_anxiety', 'curse_fatigue'] as const

const SYNERGY_CONDITIONS: readonly SynergyCondition[] = [
  'tags',
  'distinct_prefix',
  'any_prefix_count',
]

const SKILL_CATEGORIES: readonly SkillCategory[] = [
  'appeal',
  'voltage',
  'focus',
  'support',
  'curse',
  'anthem',
]

const SKILL_RARITIES: readonly SkillRarity[] = ['N', 'R', 'SR', 'UR']
const SKILL_UPGRADE_STYLES: readonly SkillUpgradeStyle[] = ['scale', 'cost_down']

const SKILL_ATTRIBUTES: readonly SkillAttribute[] = ['vocal', 'dance', 'visual', 'free']
const IDOL_ATTRIBUTES: readonly IdolAttribute[] = ['vocal', 'dance', 'visual']

const SKILL_EFFECT_TYPES = [
  'base_score',
  'voltage',
  'focus',
  'draw',
  'ap',
  'mental',
  'stamina_cost',
  'exhaust_self',
  'score_per_cards_played',
  'mult_per_cards_played',
  'zero_cost_other_hand',
  'exhaust_other',
  'score_per_exhausted',
  'mult_per_exhausted',
  'mult_per_curse',
  'score_per_curse',
  'next_turn_ap',
  'next_turn_draw',
  'next_appeal_mult',
  'spawn_token',
  'reshuffle_hand',
  'extend_hand',
  'blessing_hand',
  'change_part',
  'turn_mult_bonus',
  'next_voltage_mult',
  'next_focus_mult',
  'calm_down',
  'mental_cost',
  'next_turn_ap_loss',
  'mental_barrier',
  'belief',
  'stage_mode',
  'imitation',
] as const

const TOKEN_IDS = ['token_sparkle', 'token_cheer', 'token_step'] as const
const BLESSING_ATTRS = ['vocal', 'dance', 'visual', 'all'] as const
const SPOTLIGHT_PARTS = ['vocal', 'dance', 'visual', 'all'] as const
const STAGE_MODES = ['high_tension', 'cool', 'toggle', 'none'] as const
const IMITATION_TRIGGERS = ['next_turn', 'final_turn'] as const

const ITEM_EFFECT_TYPES = [
  'ap',
  'voltage',
  'mental',
  'stamina',
  'draw',
  'exhaust_all_curses_in_hand',
  'turn_score_mult',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label}の${key}が不正です`)
  }
  return value
}

function readNumber(record: Record<string, unknown>, key: string, label: string): number {
  const value = record[key]
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new Error(`${label}の${key}が不正です`)
  }
  return value
}

function readOptionalNumber(
  record: Record<string, unknown>,
  key: string,
  label: string,
): number | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new Error(`${label}の${key}が不正です`)
  }
  return value
}

function assertUniqueIds(items: readonly { id: string }[], label: string): void {
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) {
      throw new Error(`${label}のidが重複しています: ${item.id}`)
    }
    seen.add(item.id)
  }
}

function parseAnthemEffect(value: unknown, label: string): AnthemEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}のanthemEffectが不正です`)
  }
  const type = value.type
  if (typeof type !== 'string' || !(ANTHEM_EFFECT_TYPES as readonly string[]).includes(type)) {
    throw new Error(`${label}のanthemEffect.typeが不正です`)
  }
  return { type: type as AnthemEffectType, value: readNumber(value, 'value', label) }
}

function parseFlag(value: unknown, label: string, key: string): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') {
    throw new Error(`${label}の${key}が不正です`)
  }
  return value
}

function parseUniqueSkill(value: unknown, label: string): UniqueSkillDefinition {
  if (!isRecord(value)) {
    throw new Error(`${label}のuniqueSkillが不正です`)
  }
  const category = readString(value, 'category', label)
  if (!SKILL_CATEGORIES.includes(category as SkillCategory)) {
    throw new Error(`${label}のuniqueSkill.categoryが不正です`)
  }
  const attributeRaw = value.attribute
  let attribute: SkillAttribute | undefined
  if (attributeRaw !== undefined) {
    if (typeof attributeRaw !== 'string' || !SKILL_ATTRIBUTES.includes(attributeRaw as SkillAttribute)) {
      throw new Error(`${label}のuniqueSkill.attributeが不正です`)
    }
    attribute = attributeRaw as SkillAttribute
  }
  const upgradeStyleRaw = value.upgradeStyle
  let upgradeStyle: SkillUpgradeStyle | undefined
  if (upgradeStyleRaw !== undefined) {
    if (
      typeof upgradeStyleRaw !== 'string' ||
      !SKILL_UPGRADE_STYLES.includes(upgradeStyleRaw as SkillUpgradeStyle)
    ) {
      throw new Error(`${label}のuniqueSkill.upgradeStyleが不正です`)
    }
    upgradeStyle = upgradeStyleRaw as SkillUpgradeStyle
  }
  let effects: SkillEffect[] | undefined
  if (value.effects !== undefined) {
    if (!Array.isArray(value.effects)) {
      throw new Error(`${label}のuniqueSkill.effectsが不正です`)
    }
    effects = value.effects.map((effect, index) =>
      parseSkillEffect(effect, `${label}.uniqueSkill.effects[${index}]`),
    )
  }
  const exhaust = parseFlag(value.exhaust, label, 'uniqueSkill.exhaust')
  const standby = parseFlag(value.standby, label, 'uniqueSkill.standby')
  const opening = parseFlag(value.opening, label, 'uniqueSkill.opening')
  const anthemEffect =
    value.anthemEffect !== undefined
      ? parseAnthemEffect(value.anthemEffect, `${label}.uniqueSkill`)
      : undefined
  if (category === 'anthem' && !anthemEffect) {
    throw new Error(`${label}のuniqueSkill（anthem）には anthemEffect が必要です`)
  }
  const name = value.name
  if (name !== undefined && (typeof name !== 'string' || name.length === 0)) {
    throw new Error(`${label}のuniqueSkill.nameが不正です`)
  }
  return {
    ...(typeof name === 'string' ? { name } : {}),
    cost: readNumber(value, 'cost', label),
    category: category as SkillCategory,
    ...(attribute ? { attribute } : {}),
    baseScore: readOptionalNumber(value, 'baseScore', label),
    voltageGain: readOptionalNumber(value, 'voltageGain', label),
    focusGain: readOptionalNumber(value, 'focusGain', label),
    drawCount: readOptionalNumber(value, 'drawCount', label),
    apGain: readOptionalNumber(value, 'apGain', label),
    mentalGain: readOptionalNumber(value, 'mentalGain', label),
    staminaCost: readOptionalNumber(value, 'staminaCost', label),
    ...(exhaust ? { exhaust: true } : {}),
    ...(standby ? { standby: true } : {}),
    ...(opening ? { opening: true } : {}),
    ...(anthemEffect ? { anthemEffect } : {}),
    description: readString(value, 'description', label),
    ...(effects ? { effects } : {}),
    ...(upgradeStyle ? { upgradeStyle } : {}),
  }
}

function parseMember(value: unknown): MemberDefinition {
  if (!isRecord(value)) {
    throw new Error('メンバー定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'メンバー')
  const color = readString(value, 'color', id)
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
    throw new Error(`${id}のcolorは#RRGGBB形式です`)
  }
  const attribute = readString(value, 'attribute', id)
  if (!IDOL_ATTRIBUTES.includes(attribute as IdolAttribute)) {
    throw new Error(`${id}のattributeが不正です`)
  }
  const group = readString(value, 'group', id)
  if (!group.startsWith('group_')) {
    throw new Error(`${id}のgroupが不正です`)
  }

  const unit = value.unit
  if (unit !== undefined && (typeof unit !== 'string' || unit.length === 0)) {
    throw new Error(`${id}のunitが不正です`)
  }
  const gradeRaw = value.grade
  let grade: MemberGrade | undefined
  if (gradeRaw !== undefined) {
    if (typeof gradeRaw !== 'string' || !MEMBER_GRADES.includes(gradeRaw as MemberGrade)) {
      throw new Error(`${id}のgradeが不正です`)
    }
    grade = gradeRaw as MemberGrade
  }
  const generation = value.generation
  if (generation !== undefined && (typeof generation !== 'string' || generation.length === 0)) {
    throw new Error(`${id}のgenerationが不正です`)
  }
  const tagline = value.tagline
  if (tagline !== undefined && typeof tagline !== 'string') {
    throw new Error(`${id}のtaglineが不正です`)
  }
  const uniqueSkill =
    value.uniqueSkill !== undefined ? parseUniqueSkill(value.uniqueSkill, id) : undefined
  const name = readString(value, 'name', id)
  const readingRaw = value.reading
  if (readingRaw !== undefined && (typeof readingRaw !== 'string' || readingRaw.length === 0)) {
    throw new Error(`${id}のreadingが不正です`)
  }
  const reading =
    typeof readingRaw === 'string' ? readingRaw : readingOf(id, name)

  return {
    id,
    name,
    color,
    group,
    attribute: attribute as IdolAttribute,
    description: readString(value, 'description', id),
    reading,
    ...(typeof unit === 'string' ? { unit } : {}),
    ...(grade ? { grade } : {}),
    ...(typeof generation === 'string' ? { generation } : {}),
    ...(typeof tagline === 'string' ? { tagline } : {}),
    ...(uniqueSkill ? { uniqueSkill } : {}),
  }
}

function parseSkillEffect(value: unknown, label: string): SkillEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}のeffects要素が不正です`)
  }
  const type = value.type
  if (typeof type !== 'string' || !(SKILL_EFFECT_TYPES as readonly string[]).includes(type)) {
    throw new Error(`${label}のeffect typeが不正です`)
  }
  if (type === 'exhaust_self' || type === 'zero_cost_other_hand' || type === 'belief') {
    return { type }
  }
  if (type === 'exhaust_other') {
    const reward = value.reward
    if (reward !== 'score' && reward !== 'ap') {
      throw new Error(`${label}のexhaust_other.rewardが不正です`)
    }
    return { type, reward, value: readNumber(value, 'value', label) }
  }
  if (type === 'spawn_token') {
    const tokenId = value.tokenId
    if (typeof tokenId !== 'string' || !(TOKEN_IDS as readonly string[]).includes(tokenId)) {
      throw new Error(`${label}のspawn_token.tokenIdが不正です`)
    }
    const destination = value.destination
    if (destination !== 'hand' && destination !== 'deck') {
      throw new Error(`${label}のspawn_token.destinationが不正です`)
    }
    return {
      type,
      tokenId: tokenId as (typeof TOKEN_IDS)[number],
      count: readNumber(value, 'count', label),
      destination,
    }
  }
  if (type === 'reshuffle_hand') {
    const drawMode = value.drawMode
    if (drawMode === undefined) return { type }
    if (drawMode !== 'same' && drawMode !== 'base') {
      throw new Error(`${label}のreshuffle_hand.drawModeが不正です`)
    }
    return { type, drawMode }
  }
  if (type === 'extend_hand') {
    return { type, value: readNumber(value, 'value', label) }
  }
  if (type === 'blessing_hand') {
    const targetAttribute = value.targetAttribute
    if (targetAttribute === undefined) {
      return { type, value: readNumber(value, 'value', label) }
    }
    if (
      typeof targetAttribute !== 'string' ||
      !(BLESSING_ATTRS as readonly string[]).includes(targetAttribute)
    ) {
      throw new Error(`${label}のblessing_hand.targetAttributeが不正です`)
    }
    return {
      type,
      value: readNumber(value, 'value', label),
      targetAttribute: targetAttribute as (typeof BLESSING_ATTRS)[number],
    }
  }
  if (type === 'change_part') {
    const part = value.part
    if (typeof part !== 'string' || !(SPOTLIGHT_PARTS as readonly string[]).includes(part)) {
      throw new Error(`${label}のchange_part.partが不正です`)
    }
    return { type, part: part as (typeof SPOTLIGHT_PARTS)[number] }
  }
  if (type === 'stage_mode') {
    const mode = value.mode
    if (typeof mode !== 'string' || !(STAGE_MODES as readonly string[]).includes(mode)) {
      throw new Error(`${label}のstage_mode.modeが不正です`)
    }
    return { type, mode: mode as (typeof STAGE_MODES)[number] }
  }
  if (type === 'imitation') {
    const trigger = value.trigger
    if (
      typeof trigger !== 'string' ||
      !(IMITATION_TRIGGERS as readonly string[]).includes(trigger)
    ) {
      throw new Error(`${label}のimitation.triggerが不正です`)
    }
    return {
      type,
      trigger: trigger as (typeof IMITATION_TRIGGERS)[number],
      absorbRate: readNumber(value, 'absorbRate', label),
      releaseMult: readNumber(value, 'releaseMult', label),
    }
  }
  return { type, value: readNumber(value, 'value', label) } as SkillEffect
}

function parseSkillCard(value: unknown): SkillCardDefinition {
  if (!isRecord(value)) {
    throw new Error('スキルカード定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'スキル')
  const category = readString(value, 'category', id)
  if (!SKILL_CATEGORIES.includes(category as SkillCategory)) {
    throw new Error(`${id}のcategoryが不正です`)
  }
  const attribute = readString(value, 'attribute', id)
  if (!SKILL_ATTRIBUTES.includes(attribute as SkillAttribute)) {
    throw new Error(`${id}のattributeが不正です`)
  }
  const color = value.color
  if (color !== undefined && (typeof color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(color))) {
    throw new Error(`${id}のcolorは#RRGGBB形式です`)
  }
  const isCurse = value.isCurse
  if (isCurse !== undefined && typeof isCurse !== 'boolean') {
    throw new Error(`${id}のisCurseが不正です`)
  }
  const exhaust = parseFlag(value.exhaust, id, 'exhaust')
  const standby = parseFlag(value.standby, id, 'standby')
  const opening = parseFlag(value.opening, id, 'opening')
  const anthemEffect =
    value.anthemEffect !== undefined ? parseAnthemEffect(value.anthemEffect, id) : undefined
  if (category === 'anthem' && !anthemEffect) {
    throw new Error(`${id}（anthem）には anthemEffect が必要です`)
  }
  const memberId = value.memberId
  if (memberId !== undefined && typeof memberId !== 'string') {
    throw new Error(`${id}のmemberIdが不正です`)
  }
  const rarityRaw = value.rarity
  let rarity: SkillRarity | undefined
  if (rarityRaw !== undefined) {
    if (typeof rarityRaw !== 'string' || !SKILL_RARITIES.includes(rarityRaw as SkillRarity)) {
      throw new Error(`${id}のrarityが不正です`)
    }
    rarity = rarityRaw as SkillRarity
  }
  const upgradeStyleRaw = value.upgradeStyle
  let upgradeStyle: SkillUpgradeStyle | undefined
  if (upgradeStyleRaw !== undefined) {
    if (
      typeof upgradeStyleRaw !== 'string' ||
      !SKILL_UPGRADE_STYLES.includes(upgradeStyleRaw as SkillUpgradeStyle)
    ) {
      throw new Error(`${id}のupgradeStyleが不正です`)
    }
    upgradeStyle = upgradeStyleRaw as SkillUpgradeStyle
  }

  let effects: SkillEffect[] | undefined
  if (value.effects !== undefined) {
    if (!Array.isArray(value.effects)) {
      throw new Error(`${id}のeffectsが不正です`)
    }
    effects = value.effects.map((effect, index) => parseSkillEffect(effect, `${id}.effects[${index}]`))
  }

  return {
    id,
    name: readString(value, 'name', id),
    cost: readNumber(value, 'cost', id),
    category: category as SkillCategory,
    attribute: attribute as SkillAttribute,
    baseScore: readOptionalNumber(value, 'baseScore', id),
    voltageGain: readOptionalNumber(value, 'voltageGain', id),
    focusGain: readOptionalNumber(value, 'focusGain', id),
    drawCount: readOptionalNumber(value, 'drawCount', id),
    apGain: readOptionalNumber(value, 'apGain', id),
    mentalGain: readOptionalNumber(value, 'mentalGain', id),
    staminaCost: readOptionalNumber(value, 'staminaCost', id),
    description: readString(value, 'description', id),
    ...(exhaust ? { exhaust: true } : {}),
    ...(standby ? { standby: true } : {}),
    ...(opening ? { opening: true } : {}),
    ...(anthemEffect ? { anthemEffect } : {}),
    ...(isCurse ? { isCurse: true } : {}),
    ...(typeof memberId === 'string' ? { memberId } : {}),
    ...(typeof color === 'string' ? { color } : {}),
    ...(rarity ? { rarity } : {}),
    ...(effects ? { effects } : {}),
    ...(upgradeStyle ? { upgradeStyle } : {}),
  }
}

function parseRequiredTags(value: unknown, label: string): Record<string, number> {
  if (!isRecord(value)) {
    throw new Error(`${label}のrequiredTagsが不正です`)
  }
  const requiredTags: Record<string, number> = {}
  for (const [tag, count] of Object.entries(value)) {
    if (tag.length === 0 || typeof count !== 'number' || count < 1) {
      throw new Error(`${label}のrequiredTagsが不正です`)
    }
    requiredTags[tag] = count
  }
  if (Object.keys(requiredTags).length === 0) {
    throw new Error(`${label}のrequiredTagsが空です`)
  }
  return requiredTags
}

function parseSynergy(value: unknown): SynergyDefinition {
  if (!isRecord(value)) {
    throw new Error('シナジー定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'シナジー')
  const conditionRaw = value.condition
  const condition =
    conditionRaw === undefined
      ? 'tags'
      : typeof conditionRaw === 'string' && SYNERGY_CONDITIONS.includes(conditionRaw as SynergyCondition)
        ? (conditionRaw as SynergyCondition)
        : null
  if (condition === null) {
    throw new Error(`${id}のconditionが不正です`)
  }

  const maxStaminaBonus = value.maxStaminaBonus
  if (maxStaminaBonus !== undefined && typeof maxStaminaBonus !== 'number') {
    throw new Error(`${id}のmaxStaminaBonusが不正です`)
  }
  const turnStartVoltage = readOptionalNumber(value, 'turnStartVoltage', id)
  const turnStartFocus = readOptionalNumber(value, 'turnStartFocus', id)
  const startingApBonus = readOptionalNumber(value, 'startingApBonus', id)
  const startingFocus = readOptionalNumber(value, 'startingFocus', id)
  const startingVoltage = readOptionalNumber(value, 'startingVoltage', id)
  const excludedTagsRaw = value.excludedTags
  let excludedTags: string[] | undefined
  if (excludedTagsRaw !== undefined) {
    if (!Array.isArray(excludedTagsRaw) || excludedTagsRaw.some((tag) => typeof tag !== 'string')) {
      throw new Error(`${id}のexcludedTagsが不正です`)
    }
    excludedTags = excludedTagsRaw as string[]
  }
  const prefixCountMaxRaw = value.prefixCountMax
  let prefixCountMax: Record<string, number> | undefined
  if (prefixCountMaxRaw !== undefined) {
    if (!isRecord(prefixCountMaxRaw)) {
      throw new Error(`${id}のprefixCountMaxが不正です`)
    }
    prefixCountMax = {}
    for (const [tag, count] of Object.entries(prefixCountMaxRaw)) {
      if (typeof count !== 'number' || !Number.isFinite(count)) {
        throw new Error(`${id}のprefixCountMax[${tag}]が不正です`)
      }
      prefixCountMax[tag] = count
    }
  }
  const extraFields = {
    ...(typeof maxStaminaBonus === 'number' ? { maxStaminaBonus } : {}),
    ...(turnStartVoltage !== undefined ? { turnStartVoltage } : {}),
    ...(turnStartFocus !== undefined ? { turnStartFocus } : {}),
    ...(startingApBonus !== undefined ? { startingApBonus } : {}),
    ...(startingFocus !== undefined ? { startingFocus } : {}),
    ...(startingVoltage !== undefined ? { startingVoltage } : {}),
    ...(excludedTags ? { excludedTags } : {}),
    ...(prefixCountMax ? { prefixCountMax } : {}),
  }

  if (condition === 'distinct_prefix' || condition === 'any_prefix_count') {
    return {
      id,
      name: readString(value, 'name', id),
      condition,
      distinctPrefix: readString(value, 'distinctPrefix', id),
      minDistinct: readNumber(value, 'minDistinct', id),
      bonusMult: readNumber(value, 'bonusMult', id),
      description: readString(value, 'description', id),
      ...extraFields,
    }
  }

  return {
    id,
    name: readString(value, 'name', id),
    condition: 'tags',
    requiredTags: parseRequiredTags(value.requiredTags, id),
    bonusMult: readNumber(value, 'bonusMult', id),
    description: readString(value, 'description', id),
    ...extraFields,
  }
}

function parseRelicEffect(value: unknown, label: string): RelicEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}のeffects要素が不正です`)
  }
  const type = value.type
  if (typeof type !== 'string' || !RELIC_EFFECT_TYPES.includes(type as RelicEffectType)) {
    throw new Error(`${label}のeffect typeが不正です`)
  }
  switch (type as RelicEffectType) {
    case 'add_score':
    case 'add_mult':
    case 'focus_when_exhausted':
    case 'zero_cost_score_bonus':
    case 'mult_per_curse_in_deck':
    case 'first_turn_ap':
    case 'final_score_mult':
      return { type, value: readNumber(value, 'value', label) } as RelicEffect
    case 'tag_bonus':
      return {
        type: 'tag_bonus',
        tag: readString(value, 'tag', label),
        value: readNumber(value, 'value', label),
      }
    case 'voltage_when_cards_played':
      return {
        type: 'voltage_when_cards_played',
        threshold: readNumber(value, 'threshold', label),
        value: readNumber(value, 'value', label),
      }
    case 'retrigger_first_if_unit_le':
      return {
        type: 'retrigger_first_if_unit_le',
        maxUnit: readNumber(value, 'maxUnit', label),
      }
    case 'extra_draw_if_unit_ge':
      return {
        type: 'extra_draw_if_unit_ge',
        minUnit: readNumber(value, 'minUnit', label),
        value: readNumber(value, 'value', label),
      }
    case 'max_ap_bonus':
    case 'hand_size_delta':
    case 'rest_heal_mult':
    case 'shop_price_mult':
    case 'post_live_stamina_loss':
    case 'stage_slot_bonus':
    case 'extra_draw_always':
      return { type, value: readNumber(value, 'value', label) } as RelicEffect
    case 'start_live_add_curse': {
      const curseId = value.curseId
      if (typeof curseId !== 'string' || !(CURSE_IDS as readonly string[]).includes(curseId)) {
        throw new Error(`${label}のstart_live_add_curse.curseIdが不正です`)
      }
      return {
        type: 'start_live_add_curse',
        curseId: curseId as (typeof CURSE_IDS)[number],
        count: readNumber(value, 'count', label),
      }
    }
    default:
      throw new Error(`${label}のeffect typeが不正です`)
  }
}

function parseRelic(value: unknown): RelicDefinition {
  if (!isRecord(value)) {
    throw new Error('レリック定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'レリック')

  let effects: RelicEffect[] | undefined
  if (value.effects !== undefined) {
    if (!Array.isArray(value.effects) || value.effects.length === 0) {
      throw new Error(`${id}のeffectsが不正です`)
    }
    effects = value.effects.map((effect, index) => parseRelicEffect(effect, `${id}.effects[${index}]`))
  }

  const effectTypeRaw = value.effectType
  let effectType: RelicEffectType | undefined
  if (effectTypeRaw !== undefined) {
    if (typeof effectTypeRaw !== 'string' || !RELIC_EFFECT_TYPES.includes(effectTypeRaw as RelicEffectType)) {
      throw new Error(`${id}のeffectTypeが不正です`)
    }
    effectType = effectTypeRaw as RelicEffectType
  }

  if (!effects && !effectType) {
    throw new Error(`${id}にはeffectsまたはeffectTypeが必要です`)
  }

  const targetTag = value.targetTag
  if (targetTag !== undefined && typeof targetTag !== 'string') {
    throw new Error(`${id}のtargetTagが不正です`)
  }
  if (effectType === 'tag_bonus' && (typeof targetTag !== 'string' || targetTag.length === 0)) {
    throw new Error(`${id}のtag_bonusにはtargetTagが必要です`)
  }

  const tierRaw = value.tier
  let tier: RelicTier | undefined
  if (tierRaw !== undefined) {
    if (typeof tierRaw !== 'string' || !(RELIC_TIERS as readonly string[]).includes(tierRaw)) {
      throw new Error(`${id}のtierが不正です`)
    }
    tier = tierRaw as RelicTier
  }

  return {
    id,
    name: readString(value, 'name', id),
    cost: readNumber(value, 'cost', id),
    description: readString(value, 'description', id),
    ...(tier ? { tier } : {}),
    ...(effects ? { effects } : {}),
    ...(effectType ? { effectType } : {}),
    ...(typeof targetTag === 'string' ? { targetTag } : {}),
    value: readOptionalNumber(value, 'value', id),
    threshold: readOptionalNumber(value, 'threshold', id),
  }
}

function parseStartBlessingEffect(value: unknown, label: string): StartBlessingEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}が不正です`)
  }
  const type = value.type
  if (typeof type !== 'string') {
    throw new Error(`${label}のtypeが不正です`)
  }
  switch (type) {
    case 'tokimeki':
    case 'stage_slot':
    case 'awaken_random':
    case 'max_gauge_bonus':
    case 'first_turn_ap':
      return { type, value: readNumber(value, 'value', label) }
    case 'grant_random_item':
    case 'grant_random_normal_relic':
      return { type, count: readNumber(value, 'count', label) }
    case 'add_curse_to_deck': {
      const curseId = value.curseId
      if (typeof curseId !== 'string' || !(CURSE_IDS as readonly string[]).includes(curseId)) {
        throw new Error(`${label}のcurseIdが不正です`)
      }
      return {
        type,
        curseId: curseId as (typeof CURSE_IDS)[number],
        count: readNumber(value, 'count', label),
      }
    }
    default:
      throw new Error(`${label}のtypeが不正です`)
  }
}

function parseStartBlessing(value: unknown): StartBlessingDefinition {
  if (!isRecord(value)) {
    throw new Error('初期祝福定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', '初期祝福')
  const tagRaw = readString(value, 'tag', id)
  if (!(START_BLESSING_TAGS as readonly string[]).includes(tagRaw)) {
    throw new Error(`${id}のtagが不正です`)
  }
  if (!Array.isArray(value.effects) || value.effects.length === 0) {
    throw new Error(`${id}のeffectsが不正です`)
  }
  return {
    id,
    name: readString(value, 'name', id),
    description: readString(value, 'description', id),
    tag: tagRaw as StartBlessingTag,
    effects: value.effects.map((effect, index) =>
      parseStartBlessingEffect(effect, `${id}.effects[${index}]`),
    ),
  }
}

function parseItemEffect(value: unknown, label: string): ItemEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}のeffects要素が不正です`)
  }
  const type = value.type
  if (typeof type !== 'string' || !(ITEM_EFFECT_TYPES as readonly string[]).includes(type)) {
    throw new Error(`${label}のeffect typeが不正です`)
  }
  if (type === 'exhaust_all_curses_in_hand') {
    return { type }
  }
  return { type, value: readNumber(value, 'value', label) } as ItemEffect
}

function parseItem(value: unknown): ItemDefinition {
  if (!isRecord(value)) {
    throw new Error('アイテム定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'アイテム')
  if (!Array.isArray(value.effects) || value.effects.length === 0) {
    throw new Error(`${id}のeffectsが不正です`)
  }
  const usableOutsideLive = value.usableOutsideLive
  if (usableOutsideLive !== undefined && typeof usableOutsideLive !== 'boolean') {
    throw new Error(`${id}のusableOutsideLiveが不正です`)
  }
  return {
    id,
    name: readString(value, 'name', id),
    cost: readNumber(value, 'cost', id),
    description: readString(value, 'description', id),
    effects: value.effects.map((effect, index) => parseItemEffect(effect, `${id}.effects[${index}]`)),
    ...(usableOutsideLive ? { usableOutsideLive: true } : {}),
  }
}

function parseList<T>(value: unknown, parseItem: (item: unknown) => T, label: string): T[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label}は配列です`)
  }
  return value.map((item) => parseItem(item))
}

/** 全76名のメンバーカタログ */
export const members: readonly MemberDefinition[] = parseList(membersJson, parseMember, 'メンバー')

/** 汎用＋お邪魔スキルカード */
export const skillCards: readonly SkillCardDefinition[] = parseList(
  skillCardsJson,
  parseSkillCard,
  'スキル',
)

/** ショップや初期デッキ向けの汎用スキル（お邪魔除外） */
export const rewardSkillCards: readonly SkillCardDefinition[] = skillCards.filter(
  (card) => !card.isCurse,
)

/** @deprecated rewardSkillCards を使う */
export const rewardCards = rewardSkillCards

/** @deprecated skillCards を使う */
export const cards = skillCards

export const synergies: readonly SynergyDefinition[] = parseList(
  synergiesJson,
  parseSynergy,
  'シナジー',
)

export const relics: readonly RelicDefinition[] = parseList(relicsJson, parseRelic, 'レリック')

export const items: readonly ItemDefinition[] = parseList(itemsJson, parseItem, 'アイテム')

export const startBlessings: readonly StartBlessingDefinition[] = parseList(
  startBlessingsJson,
  parseStartBlessing,
  '初期祝福',
)

assertUniqueIds(members, 'メンバー')
assertUniqueIds(skillCards, 'スキル')
assertUniqueIds(synergies, 'シナジー')
assertUniqueIds(relics, 'レリック')
assertUniqueIds(items, 'アイテム')
assertUniqueIds(startBlessings, '初期祝福')

if (members.length !== 76) {
  throw new Error(`メンバーは76名である必要があります（現在 ${members.length}）`)
}

if (rewardSkillCards.length < 30) {
  throw new Error(`汎用スキルは30種以上である必要があります（現在 ${rewardSkillCards.length}）`)
}

if (relics.length < 18) {
  throw new Error(`レリックは18種以上である必要があります（現在 ${relics.length}）`)
}

if (startBlessings.length < 6) {
  throw new Error(`初期祝福は6種以上である必要があります（現在 ${startBlessings.length}）`)
}

export function isBossRelic(relic: RelicDefinition): boolean {
  return (relic.tier ?? 'normal') === 'boss'
}

export function listNormalRelics(): RelicDefinition[] {
  return relics.filter((relic) => !isBossRelic(relic))
}

export function listBossRelics(): RelicDefinition[] {
  return relics.filter((relic) => isBossRelic(relic))
}

export function findMemberById(id: string): MemberDefinition | undefined {
  return members.find((member) => member.id === id)
}

export function findSkillCardById(id: string): SkillCardDefinition | undefined {
  return skillCards.find((card) => card.id === id)
}

export function findItemById(id: string): ItemDefinition | undefined {
  return items.find((item) => item.id === id)
}

export function findRelicById(id: string): RelicDefinition | undefined {
  return relics.find((relic) => relic.id === id)
}

/** @deprecated findSkillCardById を使う */
export function findCardById(id: string): SkillCardDefinition | undefined {
  return findSkillCardById(id)
}
