import type {
  ActiveAnthem,
  AnthemEffect,
  ExplorationState,
  IdolAttribute,
  SkillAttribute,
  SkillCardDefinition,
  SpotlightPart,
} from '../types/game.ts'
import {
  CENTER_LEAD_MULT,
  PART_MATCH_MULT,
  TURNS_PER_LIVE,
} from '../types/game.ts'
import { shuffle } from './deckManager.ts'

/** 残りターン数から現在ターン番号（1始まり）を求める */
export function currentTurnNumber(remainingTurns: number): number {
  return Math.min(TURNS_PER_LIVE, Math.max(1, TURNS_PER_LIVE - remainingTurns + 1))
}

/** 現在ターンの注目パート */
export function currentSpotlightPart(state: ExplorationState): SpotlightPart {
  const index = currentTurnNumber(state.remainingTurns) - 1
  return state.partForecast[index] ?? 'all'
}

/**
 * 1〜4ターン: Vo/Da/Vi を最低1回ずつ＋1枠ランダム。
 * 5ターン目は必ず all。
 */
export function generatePartForecast(random: () => number = Math.random): SpotlightPart[] {
  const required: IdolAttribute[] = ['vocal', 'dance', 'visual']
  const pool: IdolAttribute[] = ['vocal', 'dance', 'visual']
  const fourth = pool[Math.floor(random() * pool.length)]!
  const firstFour = shuffle([...required, fourth], random)
  return [...firstFour, 'all']
}

/** カード属性が注目パートと一致するか（free は常に一致） */
export function matchesSpotlightPart(
  attribute: SkillAttribute,
  part: SpotlightPart,
): boolean {
  if (part === 'all' || attribute === 'free') return true
  return attribute === part
}

/** CENTER属性とカード属性が一致するか（free は一致扱い） */
export function matchesCenterLead(
  cardAttribute: SkillAttribute,
  centerAttribute: IdolAttribute,
): boolean {
  if (cardAttribute === 'free') return true
  return cardAttribute === centerAttribute
}

/** 注目パート×センターリードの最終スコア乗算 */
export function appealSpotlightMult(
  cardAttribute: SkillAttribute,
  part: SpotlightPart,
  centerAttribute: IdolAttribute,
): { partMult: number; centerMult: number; total: number } {
  const partMult = matchesSpotlightPart(cardAttribute, part) ? PART_MATCH_MULT : 1
  const centerMult = matchesCenterLead(cardAttribute, centerAttribute) ? CENTER_LEAD_MULT : 1
  return { partMult, centerMult, total: partMult * centerMult }
}

/** ターン開始時のアンセム効果を適用 */
export function applyAnthemTurnStart(state: ExplorationState): ExplorationState {
  let focus = state.focus
  let voltage = state.voltage
  for (const anthem of state.activeAnthems) {
    if (anthem.effect.type === 'turn_focus') focus += anthem.effect.value
    if (anthem.effect.type === 'turn_voltage') voltage += anthem.effect.value
  }
  return { ...state, focus, voltage }
}

/** カード使用時のアンセム効果（使用後の cardsPlayedThisTurn を渡す） */
export function applyAnthemOnPlay(
  state: ExplorationState,
  cardsPlayedThisTurn: number,
): { score: number; voltage: number; ap: number } {
  let score = 0
  let voltage = 0
  let ap = 0
  for (const anthem of state.activeAnthems) {
    if (anthem.effect.type === 'on_play_score') score += anthem.effect.value
    if (anthem.effect.type === 'on_play_voltage') voltage += anthem.effect.value
    if (
      anthem.effect.type === 'on_play_ap_every_3' &&
      cardsPlayedThisTurn > 0 &&
      cardsPlayedThisTurn % 3 === 0
    ) {
      ap += anthem.effect.value
    }
  }
  return { score, voltage, ap }
}

/** アンセム定義から ActiveAnthem を作る */
export function toActiveAnthem(card: SkillCardDefinition): ActiveAnthem | null {
  if (card.category !== 'anthem' || !card.anthemEffect) return null
  return {
    cardId: card.id,
    name: card.name,
    effect: card.anthemEffect,
  }
}

export function anthemEffectLabel(effect: AnthemEffect): string {
  switch (effect.type) {
    case 'turn_focus':
      return `毎ターン輝き+${effect.value}`
    case 'turn_voltage':
      return `毎ターンVolt+${effect.value}`
    case 'on_play_score':
      return `使用時スコア+${effect.value}`
    case 'on_play_voltage':
      return `使用時Volt+${effect.value}`
    case 'on_play_ap_every_3':
      return `3枚ごとAP+${effect.value}`
    case 'turn_draw':
      return `毎ターンドロー+${effect.value}`
    case 'turn_ap':
      return `毎ターンAP+${effect.value}`
    default:
      return ''
  }
}

/** 発動中アンセムによる毎ターン追加ドロー */
export function anthemTurnDrawBonus(state: ExplorationState): number {
  return state.activeAnthems.reduce((sum, anthem) => {
    if (anthem.effect.type === 'turn_draw') return sum + anthem.effect.value
    return sum
  }, 0)
}

/** ヒートアップ：発動中アンセムによる毎ターン追加AP */
export function anthemTurnApBonus(state: ExplorationState): number {
  return state.activeAnthems.reduce((sum, anthem) => {
    if (anthem.effect.type === 'turn_ap') return sum + anthem.effect.value
    return sum
  }, 0)
}

export function spotlightPartLabel(part: SpotlightPart): string {
  switch (part) {
    case 'vocal':
      return 'Vo'
    case 'dance':
      return 'Da'
    case 'visual':
      return 'Vi'
    case 'all':
      return 'ALL'
    default:
      return part
  }
}
