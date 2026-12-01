import eventsJson from './events.json' with { type: 'json' }
import type {
  EventChoice,
  EventChoiceKind,
  EventDefinition,
  EventDiceTag,
  EventEffect,
  EventEffectType,
} from '../types/game.ts'
import { ANXIETY_CARD_ID, FATIGUE_CARD_ID } from '../logic/survivalRules.ts'

const EFFECT_TYPES: readonly EventEffectType[] = [
  'stamina',
  'mental',
  'tokimeki',
  'add_curse',
  'remove_curse',
  'gain_member',
  'gain_item',
]

const CHOICE_KINDS: readonly EventChoiceKind[] = ['guaranteed', 'dice']
const DICE_TAGS: readonly EventDiceTag[] = ['vocal', 'dance', 'visual']
const CURSE_IDS = new Set([ANXIETY_CARD_ID, FATIGUE_CARD_ID])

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

function parseEffect(value: unknown, label: string): EventEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}の効果がオブジェクトではありません`)
  }
  const type = value.type
  if (typeof type !== 'string' || !EFFECT_TYPES.includes(type as EventEffectType)) {
    throw new Error(`${label}のeffectTypeが不正です`)
  }
  const effectType = type as EventEffectType
  if (effectType === 'stamina' || effectType === 'mental' || effectType === 'tokimeki') {
    return { type: effectType, value: readNumber(value, 'value', label) }
  }
  if (effectType === 'add_curse') {
    const curseId = readString(value, 'curseId', label)
    if (!CURSE_IDS.has(curseId)) {
      throw new Error(`${label}のcurseIdが不正です`)
    }
    return { type: effectType, curseId }
  }
  if (effectType === 'gain_item') {
    const itemId = value.itemId
    if (itemId !== undefined && typeof itemId !== 'string') {
      throw new Error(`${label}のitemIdが不正です`)
    }
    return typeof itemId === 'string' ? { type: effectType, itemId } : { type: effectType }
  }
  return { type: effectType }
}

function parseChoice(value: unknown, eventId: string): EventChoice {
  if (!isRecord(value)) {
    throw new Error(`${eventId}の選択肢がオブジェクトではありません`)
  }
  const id = readString(value, 'id', eventId)
  const kindRaw = value.kind
  if (typeof kindRaw !== 'string' || !CHOICE_KINDS.includes(kindRaw as EventChoiceKind)) {
    throw new Error(`${id}のkindが不正です`)
  }
  const kind = kindRaw as EventChoiceKind
  const successEffectsRaw = value.successEffects
  if (!Array.isArray(successEffectsRaw)) {
    throw new Error(`${id}のsuccessEffectsが不正です`)
  }
  const successEffects = successEffectsRaw.map((effect, index) =>
    parseEffect(effect, `${id}.successEffects[${index}]`),
  )

  if (kind === 'guaranteed') {
    return {
      id,
      label: readString(value, 'label', id),
      description: readString(value, 'description', id),
      kind,
      successEffects,
      successText: readString(value, 'successText', id),
    }
  }

  const diceTagRaw = value.diceTag
  if (typeof diceTagRaw !== 'string' || !DICE_TAGS.includes(diceTagRaw as EventDiceTag)) {
    throw new Error(`${id}のdiceTagが不正です`)
  }
  const failureEffectsRaw = value.failureEffects
  if (!Array.isArray(failureEffectsRaw)) {
    throw new Error(`${id}のfailureEffectsが不正です`)
  }

  return {
    id,
    label: readString(value, 'label', id),
    description: readString(value, 'description', id),
    kind,
    diceTag: diceTagRaw as EventDiceTag,
    baseSuccessRate: readNumber(value, 'baseSuccessRate', id),
    successEffects,
    failureEffects: failureEffectsRaw.map((effect, index) =>
      parseEffect(effect, `${id}.failureEffects[${index}]`),
    ),
    successText: readString(value, 'successText', id),
    failureText: readString(value, 'failureText', id),
  }
}

function parseEvent(value: unknown): EventDefinition {
  if (!isRecord(value)) {
    throw new Error('イベント定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'イベント')
  const choicesRaw = value.choices
  if (!Array.isArray(choicesRaw) || choicesRaw.length < 2) {
    throw new Error(`${id}のchoicesは2件以上必要です`)
  }
  return {
    id,
    title: readString(value, 'title', id),
    description: readString(value, 'description', id),
    choices: choicesRaw.map((choice) => parseChoice(choice, id)),
  }
}

if (!Array.isArray(eventsJson)) {
  throw new Error('events.json は配列です')
}

/** events.json から読み込んだ探索イベント */
export const events: readonly EventDefinition[] = eventsJson.map((item) => parseEvent(item))

const eventIds = new Set<string>()
for (const event of events) {
  if (eventIds.has(event.id)) {
    throw new Error(`イベントidが重複しています: ${event.id}`)
  }
  eventIds.add(event.id)
}

if (events.length < 10) {
  throw new Error(`探索イベントは10種類以上必要です（現在 ${events.length}）`)
}
