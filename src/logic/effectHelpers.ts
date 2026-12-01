import type {
  RelicDefinition,
  RelicEffect,
  RelicEffectType,
  SkillCardDefinition,
  SkillCardInstance,
  SkillEffect,
  SkillUpgradeStyle,
} from '../types/game.ts'

/** コスト1以上の +化スケール */
export const UPGRADE_SCALE_COSTED = 1.4
/** 0コストの +化スケール */
export const UPGRADE_SCALE_FREE = 1.5

/** プレイ時に使う正規化済みスキル数値 */
export interface SkillRuntime {
  cost: number
  baseScore: number
  voltageGain: number
  focusGain: number
  drawCount: number
  apGain: number
  mentalGain: number
  staminaCost: number
  exhaustSelf: boolean
  scorePerCardsPlayed: number
  multPerCardsPlayed: number
  zeroCostOtherHand: boolean
  exhaustOther: { reward: 'score' | 'ap'; value: number } | null
  scorePerExhausted: number
  multPerExhausted: number
  multPerCurse: number
  scorePerCurse: number
  nextTurnAp: number
  nextTurnDraw: number
  nextAppealMult: number
  spawnTokens: Array<{
    tokenId: 'token_sparkle' | 'token_cheer' | 'token_step'
    count: number
    destination: 'hand' | 'deck'
  }>
  reshuffleHand: { drawMode: 'same' | 'base' } | null
  extendHand: number
  blessingHand: {
    value: number
    targetAttribute: 'vocal' | 'dance' | 'visual' | 'all'
  } | null
  changePart: 'vocal' | 'dance' | 'visual' | 'all' | null
  turnMultBonus: number
  nextVoltageMult: number
  nextFocusMult: number
  calmDown: number
  mentalCost: number
  nextTurnApLoss: number
  mentalBarrier: number
  belief: boolean
  stageMode: 'high_tension' | 'cool' | 'toggle' | 'none' | null
  imitation: {
    trigger: 'next_turn' | 'final_turn'
    absorbRate: number
    releaseMult: number
  } | null
}

function scaleInt(value: number, scale: number): number {
  return Math.round(value * scale)
}

function scaleEffect(effect: SkillEffect, scale: number): SkillEffect {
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
    return { ...effect, value: scaleInt(effect.value, scale) }
  }
  if (effect.type === 'spawn_token') {
    return { ...effect, count: Math.max(1, scaleInt(effect.count, scale)) }
  }
  if (
    effect.type === 'turn_mult_bonus' ||
    effect.type === 'next_voltage_mult' ||
    effect.type === 'next_focus_mult'
  ) {
    return { ...effect, value: Math.round(effect.value * scale * 100) / 100 }
  }
  if ('value' in effect) {
    return { ...effect, value: scaleInt(effect.value, scale) }
  }
  return effect
}

/** +化後の定義（表示・コスト計算用） */
export function resolveUpgradedDefinition(
  definition: SkillCardDefinition,
  upgraded?: boolean,
): SkillCardDefinition {
  if (!upgraded) return definition

  const style: SkillUpgradeStyle = definition.upgradeStyle ?? 'scale'
  if (style === 'cost_down' && definition.cost >= 1) {
    return {
      ...definition,
      cost: Math.max(0, definition.cost - 1),
      name: `${definition.name}+`,
    }
  }

  const scale = definition.cost === 0 ? UPGRADE_SCALE_FREE : UPGRADE_SCALE_COSTED
  const scaleOpt = (value?: number) => (value === undefined ? undefined : scaleInt(value, scale))

  return {
    ...definition,
    name: `${definition.name}+`,
    baseScore: scaleOpt(definition.baseScore),
    voltageGain: scaleOpt(definition.voltageGain),
    focusGain: scaleOpt(definition.focusGain),
    drawCount: scaleOpt(definition.drawCount),
    apGain: scaleOpt(definition.apGain),
    mentalGain: scaleOpt(definition.mentalGain),
    staminaCost: scaleOpt(definition.staminaCost),
    effects: definition.effects?.map((effect) => scaleEffect(effect, scale)),
  }
}

/** 表示名（+付き） */
export function displayCardName(card: SkillCardInstance | SkillCardDefinition, upgraded?: boolean): string {
  if ('definition' in card) {
    const flag = card.upgraded ?? upgraded
    return flag ? `${card.definition.name}+` : card.definition.name
  }
  return upgraded ? `${card.name}+` : card.name
}

function applySkillEffect(runtime: SkillRuntime, effect: SkillEffect): void {
  switch (effect.type) {
    case 'base_score':
      runtime.baseScore += effect.value
      break
    case 'voltage':
      runtime.voltageGain += effect.value
      break
    case 'focus':
      runtime.focusGain += effect.value
      break
    case 'draw':
      runtime.drawCount += effect.value
      break
    case 'ap':
      runtime.apGain += effect.value
      break
    case 'mental':
      runtime.mentalGain += effect.value
      break
    case 'stamina_cost':
      runtime.staminaCost += effect.value
      break
    case 'exhaust_self':
      runtime.exhaustSelf = true
      break
    case 'score_per_cards_played':
      runtime.scorePerCardsPlayed += effect.value
      break
    case 'mult_per_cards_played':
      runtime.multPerCardsPlayed += effect.value
      break
    case 'zero_cost_other_hand':
      runtime.zeroCostOtherHand = true
      break
    case 'exhaust_other':
      runtime.exhaustOther = { reward: effect.reward, value: effect.value }
      break
    case 'score_per_exhausted':
      runtime.scorePerExhausted += effect.value
      break
    case 'mult_per_exhausted':
      runtime.multPerExhausted += effect.value
      break
    case 'mult_per_curse':
      runtime.multPerCurse += effect.value
      break
    case 'score_per_curse':
      runtime.scorePerCurse += effect.value
      break
    case 'next_turn_ap':
      runtime.nextTurnAp += effect.value
      break
    case 'next_turn_draw':
      runtime.nextTurnDraw += effect.value
      break
    case 'next_appeal_mult':
      runtime.nextAppealMult = Math.max(runtime.nextAppealMult, effect.value)
      break
    case 'spawn_token':
      runtime.spawnTokens.push({
        tokenId: effect.tokenId,
        count: effect.count,
        destination: effect.destination,
      })
      break
    case 'reshuffle_hand':
      runtime.reshuffleHand = { drawMode: effect.drawMode ?? 'same' }
      break
    case 'extend_hand':
      runtime.extendHand += effect.value
      break
    case 'blessing_hand':
      runtime.blessingHand = {
        value: (runtime.blessingHand?.value ?? 0) + effect.value,
        targetAttribute: effect.targetAttribute ?? 'all',
      }
      break
    case 'change_part':
      runtime.changePart = effect.part
      break
    case 'turn_mult_bonus':
      runtime.turnMultBonus += effect.value
      break
    case 'next_voltage_mult':
      runtime.nextVoltageMult = Math.max(runtime.nextVoltageMult, effect.value)
      break
    case 'next_focus_mult':
      runtime.nextFocusMult = Math.max(runtime.nextFocusMult, effect.value)
      break
    case 'calm_down':
      runtime.calmDown += effect.value
      break
    case 'mental_cost':
      runtime.mentalCost += effect.value
      break
    case 'next_turn_ap_loss':
      runtime.nextTurnApLoss += effect.value
      break
    case 'mental_barrier':
      runtime.mentalBarrier += effect.value
      break
    case 'belief':
      runtime.belief = true
      break
    case 'stage_mode':
      runtime.stageMode = effect.mode
      break
    case 'imitation':
      runtime.imitation = {
        trigger: effect.trigger,
        absorbRate: effect.absorbRate,
        releaseMult: effect.releaseMult,
      }
      break
    default:
      break
  }
}

/** レガシーフィールド + effects を正規化（+化込み） */
export function resolveSkillRuntime(
  definition: SkillCardDefinition,
  upgraded?: boolean,
): SkillRuntime {
  const resolved = resolveUpgradedDefinition(definition, upgraded)
  const runtime: SkillRuntime = {
    cost: resolved.cost,
    baseScore: resolved.baseScore ?? 0,
    voltageGain: resolved.voltageGain ?? 0,
    focusGain: resolved.focusGain ?? 0,
    drawCount: resolved.drawCount ?? 0,
    apGain: resolved.apGain ?? 0,
    mentalGain: resolved.mentalGain ?? 0,
    staminaCost: resolved.staminaCost ?? 0,
    exhaustSelf: Boolean(
      resolved.exhaust ||
        resolved.isToken ||
        resolved.id.startsWith('token_') ||
        (resolved.effects ?? []).some((effect) => effect.type === 'exhaust_self'),
    ),
    scorePerCardsPlayed: 0,
    multPerCardsPlayed: 0,
    zeroCostOtherHand: false,
    exhaustOther: null,
    scorePerExhausted: 0,
    multPerExhausted: 0,
    multPerCurse: 0,
    scorePerCurse: 0,
    nextTurnAp: 0,
    nextTurnDraw: 0,
    nextAppealMult: 1,
    spawnTokens: [],
    reshuffleHand: null,
    extendHand: 0,
    blessingHand: null,
    changePart: null,
    turnMultBonus: 0,
    nextVoltageMult: 1,
    nextFocusMult: 1,
    calmDown: 0,
    mentalCost: 0,
    nextTurnApLoss: 0,
    mentalBarrier: 0,
    belief: false,
    stageMode: null,
    imitation: null,
  }

  for (const effect of resolved.effects ?? []) {
    applySkillEffect(runtime, effect)
  }

  return runtime
}

/** レリックを RelicEffect[] に正規化 */
export function normalizeRelicEffects(relic: RelicDefinition): RelicEffect[] {
  if (relic.effects && relic.effects.length > 0) {
    return relic.effects
  }

  const effectType = relic.effectType
  const value = relic.value ?? 0
  if (!effectType) return []

  return legacyRelicToEffects(effectType, value, relic.targetTag, relic.threshold)
}

function legacyRelicToEffects(
  effectType: RelicEffectType,
  value: number,
  targetTag?: string,
  threshold?: number,
): RelicEffect[] {
  switch (effectType) {
    case 'add_score':
      return [{ type: 'add_score', value }]
    case 'add_mult':
      return [{ type: 'add_mult', value }]
    case 'tag_bonus':
      return targetTag ? [{ type: 'tag_bonus', tag: targetTag, value }] : []
    case 'voltage_when_cards_played':
      return [{ type: 'voltage_when_cards_played', threshold: threshold ?? 4, value }]
    case 'focus_when_exhausted':
      return [{ type: 'focus_when_exhausted', value }]
    case 'zero_cost_score_bonus':
      return [{ type: 'zero_cost_score_bonus', value }]
    case 'mult_per_curse_in_deck':
      return [{ type: 'mult_per_curse_in_deck', value }]
    case 'retrigger_first_if_unit_le':
      return [{ type: 'retrigger_first_if_unit_le', maxUnit: threshold ?? value }]
    case 'extra_draw_if_unit_ge':
      return [{ type: 'extra_draw_if_unit_ge', minUnit: threshold ?? 6, value }]
    case 'first_turn_ap':
      return [{ type: 'first_turn_ap', value }]
    case 'final_score_mult':
      return [{ type: 'final_score_mult', value }]
    default:
      return []
  }
}

/** ターゲット選択が必要なスキルか */
export function skillNeedsTarget(runtime: SkillRuntime): boolean {
  return runtime.zeroCostOtherHand || runtime.exhaustOther != null
}
