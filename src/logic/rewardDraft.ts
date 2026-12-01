import { rewardSkillCards } from '../data/index.ts'
import type {
  ExplorationState,
  IdolAttribute,
  SkillCardDefinition,
  SkillCardInstance,
  SkillEffect,
} from '../types/game.ts'
import { listDeck } from './explorationActions.ts'
import { shuffle } from './deckManager.ts'
import { centerMember } from './unitBuilder.ts'

/** デッキに現れるビルド軸タグ */
export type RewardArchetypeTag =
  | 'spawn_token'
  | 'exhaust'
  | 'stage_mode'
  | 'imitation'
  | 'mental_barrier'
  | 'curse'
  | 'anthem'

function effectTypes(card: SkillCardDefinition): SkillEffect['type'][] {
  return (card.effects ?? []).map((effect) => effect.type)
}

/** カードが持つアーキタイプタグ */
export function archetypeTagsOf(card: SkillCardDefinition): RewardArchetypeTag[] {
  const tags = new Set<RewardArchetypeTag>()
  const types = effectTypes(card)
  if (types.includes('spawn_token') || card.isToken) tags.add('spawn_token')
  if (card.exhaust || types.includes('exhaust_self') || types.includes('exhaust_other')) {
    tags.add('exhaust')
  }
  if (types.includes('stage_mode')) tags.add('stage_mode')
  if (types.includes('imitation')) tags.add('imitation')
  if (types.includes('mental_barrier') || types.includes('belief')) tags.add('mental_barrier')
  if (
    card.isCurse ||
    types.includes('score_per_curse') ||
    types.includes('mult_per_curse')
  ) {
    tags.add('curse')
  }
  if (card.category === 'anthem' || Boolean(card.anthemEffect)) tags.add('anthem')
  return [...tags]
}

function cardMatchesArchetype(
  card: SkillCardDefinition,
  tag: RewardArchetypeTag,
): boolean {
  return archetypeTagsOf(card).includes(tag)
}

/** パーティ最多属性（同数ならセンター優先） */
export function dominantUnitAttribute(state: ExplorationState): IdolAttribute {
  const counts: Record<IdolAttribute, number> = { vocal: 0, dance: 0, visual: 0 }
  for (const member of state.unit) {
    counts[member.attribute] += 1
  }
  const center = centerMember(state.unit, state.centerMemberId)
  let best: IdolAttribute = center.attribute
  let bestCount = -1
  for (const attr of ['vocal', 'dance', 'visual'] as const) {
    const count = counts[attr]
    if (count > bestCount || (count === bestCount && attr === center.attribute)) {
      best = attr
      bestCount = count
    }
  }
  return best
}

/** 現在デッキから検出したビルド軸（出現数多い順） */
export function detectDeckArchetypes(
  cards: readonly SkillCardInstance[],
): RewardArchetypeTag[] {
  const scores = new Map<RewardArchetypeTag, number>()
  for (const card of cards) {
    for (const tag of archetypeTagsOf(card.definition)) {
      scores.set(tag, (scores.get(tag) ?? 0) + 1)
    }
  }
  return [...scores.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([tag]) => tag)
}

function pickFromPool(
  pool: readonly SkillCardDefinition[],
  used: Set<string>,
  random: () => number,
  predicate: (card: SkillCardDefinition) => boolean,
): SkillCardDefinition | null {
  const candidates = pool.filter((card) => !used.has(card.id) && predicate(card))
  if (candidates.length === 0) return null
  const shuffled = shuffle(candidates, random)
  return shuffled[0] ?? null
}

/**
 * 報酬3択：属性シナジー枠／アーキタイプ継続枠／ワイルド枠。
 */
export function pickBiasedRewardCards(
  state: ExplorationState,
  count = 3,
  random: () => number = Math.random,
): SkillCardDefinition[] {
  const pool = rewardSkillCards.filter((card) => !card.isCurse)
  const used = new Set<string>()
  const picked: SkillCardDefinition[] = []
  const attr = dominantUnitAttribute(state)
  const archetypes = detectDeckArchetypes(listDeck(state))

  const take = (card: SkillCardDefinition | null) => {
    if (!card || used.has(card.id)) return false
    used.add(card.id)
    picked.push(card)
    return true
  }

  // 枠1：属性シナジー
  if (
    !take(
      pickFromPool(
        pool,
        used,
        random,
        (card) => card.attribute === attr || card.attribute === 'free',
      ),
    )
  ) {
    take(pickFromPool(pool, used, random, () => true))
  }

  // 枠2：アーキタイプ継続（無ければ汎用良カード＝低コストアピール／サポート）
  if (picked.length < count) {
    let got = false
    for (const tag of archetypes) {
      if (
        take(
          pickFromPool(pool, used, random, (card) => cardMatchesArchetype(card, tag)),
        )
      ) {
        got = true
        break
      }
    }
    if (!got) {
      take(
        pickFromPool(
          pool,
          used,
          random,
          (card) =>
            (card.category === 'appeal' && card.cost <= 1) ||
            card.category === 'support' ||
            card.category === 'voltage' ||
            card.category === 'focus',
        ),
      )
    }
  }

  // 枠3：ワイルド
  while (picked.length < count) {
    if (!take(pickFromPool(pool, used, random, () => true))) break
  }

  return picked
}
