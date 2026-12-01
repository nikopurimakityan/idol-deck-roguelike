import type {
  ExplorationState,
  SkillCardDefinition,
  SkillCardInstance,
} from '../types/game.ts'

/** トークンカードID */
export type TokenCardId = 'token_sparkle' | 'token_cheer' | 'token_step'

/** 0コスト使い切りトークン定義（JSONではなくコード定義） */
export const TOKEN_CARDS: Record<TokenCardId, SkillCardDefinition> = {
  token_sparkle: {
    id: 'token_sparkle',
    name: 'きらめきドレス',
    cost: 0,
    category: 'appeal',
    attribute: 'free',
    baseScore: 28,
    exhaust: true,
    isToken: true,
    effects: [{ type: 'exhaust_self' }],
    description: 'きらめく衣装の残像。スコア+28し除外。',
    rarity: 'N',
    color: '#F9A8D4',
  },
  token_cheer: {
    id: 'token_cheer',
    name: 'エールドレス',
    cost: 0,
    category: 'voltage',
    attribute: 'free',
    voltageGain: 6,
    focusGain: 4,
    exhaust: true,
    isToken: true,
    effects: [{ type: 'exhaust_self' }],
    description: 'エールが染み込んだ衣装。ボルテージ+6、輝き+4し除外。',
    rarity: 'N',
    color: '#C4B5FD',
  },
  token_step: {
    id: 'token_step',
    name: 'ステップドレス',
    cost: 0,
    category: 'appeal',
    attribute: 'dance',
    baseScore: 18,
    drawCount: 1,
    exhaust: true,
    isToken: true,
    effects: [{ type: 'exhaust_self' }],
    description: '軽やかなステップの衣装。スコア+18し1枚ドロー、除外。',
    rarity: 'N',
    color: '#67E8F9',
  },
}

export const TOKEN_CARD_IDS: readonly TokenCardId[] = [
  'token_sparkle',
  'token_cheer',
  'token_step',
]

export function findTokenCardById(id: string): SkillCardDefinition | undefined {
  if (id in TOKEN_CARDS) return TOKEN_CARDS[id as TokenCardId]
  return undefined
}

export function isTokenCardId(id: string): id is TokenCardId {
  return id in TOKEN_CARDS
}

/** 定義がライブ生成トークンか（id 接頭辞／フラグ） */
export function isLiveTokenDefinition(
  definition: Pick<SkillCardDefinition, 'id' | 'isToken'>,
): boolean {
  return Boolean(definition.isToken) || definition.id.startsWith('token_')
}

/** 実体／定義がライブ生成トークンか */
export function isLiveTokenCard(
  card: SkillCardInstance | SkillCardDefinition,
): boolean {
  if ('definition' in card) {
    return Boolean(card.isToken) || isLiveTokenDefinition(card.definition)
  }
  return isLiveTokenDefinition(card)
}

/**
 * 生成時に isToken / exhaust を必ず明示した定義コピーを返す。
 * （カテゴリーに依存せず使い切りとして扱う）
 */
export function ensureTokenDefinition(definition: SkillCardDefinition): SkillCardDefinition {
  const effects = definition.effects ?? []
  const hasExhaustSelf = effects.some((effect) => effect.type === 'exhaust_self')
  return {
    ...definition,
    isToken: true,
    exhaust: true,
    effects: hasExhaustSelf ? effects : [...effects, { type: 'exhaust_self' }],
  }
}

/** トークンを除外したカード配列 */
export function stripLiveTokens(cards: readonly SkillCardInstance[]): SkillCardInstance[] {
  return cards.filter((card) => !isLiveTokenCard(card))
}

/**
 * 手札・山札・捨て札・除外からトークンを完全除去する。
 * ライブ終了時／次ライブ開始時の永続デッキ汚染防止用。
 */
export function purgeLiveTokensFromState(state: ExplorationState): ExplorationState {
  return {
    ...state,
    hand: stripLiveTokens(state.hand),
    drawPile: stripLiveTokens(state.drawPile),
    discardPile: stripLiveTokens(state.discardPile),
    exhaustedPile: stripLiveTokens(state.exhaustedPile),
  }
}
