import bossesJson from './bosses.json' with { type: 'json' }
import type { BossDefinition, BossEffect, BossEffectType } from '../types/game.ts'

const EFFECT_TYPES: readonly BossEffectType[] = [
  'tag_base_penalty',
  'max_play_cards',
  'fixed_redraws',
  'action_stamina_cost',
  'target_score_rate',
  'clear_tokimeki_bonus',
]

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

function parseEffect(value: unknown, label: string): BossEffect {
  if (!isRecord(value)) {
    throw new Error(`${label}の効果がオブジェクトではありません`)
  }
  const type = value.type
  if (typeof type !== 'string' || !EFFECT_TYPES.includes(type as BossEffectType)) {
    throw new Error(`${label}のeffect typeが不正です`)
  }
  const effectType = type as BossEffectType
  if (effectType === 'tag_base_penalty') {
    return {
      type: effectType,
      tag: readString(value, 'tag', label),
      value: readNumber(value, 'value', label),
    }
  }
  return {
    type: effectType,
    value: readNumber(value, 'value', label),
  }
}

function parseBoss(value: unknown): BossDefinition {
  if (!isRecord(value)) {
    throw new Error('ボス定義がオブジェクトではありません')
  }
  const id = readString(value, 'id', 'ボス')
  const effectsRaw = value.effects
  if (!Array.isArray(effectsRaw) || effectsRaw.length === 0) {
    throw new Error(`${id}のeffectsが不正です`)
  }
  return {
    id,
    name: readString(value, 'name', id),
    description: readString(value, 'description', id),
    effects: effectsRaw.map((effect, index) => parseEffect(effect, `${id}[${index}]`)),
  }
}

if (!Array.isArray(bossesJson)) {
  throw new Error('bosses.json は配列です')
}

/** bosses.json から読み込んだボスカタログ */
export const bosses: readonly BossDefinition[] = bossesJson.map((item) => parseBoss(item))

const ids = new Set<string>()
for (const boss of bosses) {
  if (ids.has(boss.id)) {
    throw new Error(`ボスidが重複しています: ${boss.id}`)
  }
  ids.add(boss.id)
}

if (bosses.length < 5) {
  throw new Error(`ボスは5種類以上必要です（現在 ${bosses.length}）`)
}

export function findBossById(id: string): BossDefinition | undefined {
  return bosses.find((boss) => boss.id === id)
}
