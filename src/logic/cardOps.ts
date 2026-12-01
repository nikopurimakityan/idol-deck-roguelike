import { ensureTokenDefinition, findTokenCardById } from '../data/tokenCards.ts'
import type {
  ExplorationState,
  SkillAttribute,
  SkillCardInstance,
} from '../types/game.ts'
import {
  BASE_DRAW_COUNT,
  HARD_MAX_HAND_SIZE,
  MAX_HAND_SIZE,
  MAX_LIVE_DECK_CARDS,
} from '../types/game.ts'
import { drawCards, shuffle } from './deckManager.ts'
import type { SkillRuntime } from './effectHelpers.ts'

/** 旧セーブ互換を含む手札上限 */
export function resolveMaxHandSize(state: ExplorationState): number {
  const raw = state.currentMaxHandSize
  if (typeof raw !== 'number' || raw < 1) return MAX_HAND_SIZE
  return Math.min(HARD_MAX_HAND_SIZE, Math.max(1, Math.floor(raw)))
}

/** ライブ中の循環カード枚数（手札+山札+捨て札） */
export function liveDeckCount(state: ExplorationState): number {
  return state.hand.length + state.drawPile.length + state.discardPile.length
}

function nextTokenInstanceId(state: ExplorationState, tokenId: string): string {
  const used = new Set(
    [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile].map(
      (card) => card.instanceId,
    ),
  )
  let copy = 1
  let instanceId = `${tokenId}#t${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${tokenId}#t${copy}`
  }
  return instanceId
}

/** ブレッシングによるこのターンのコスト軽減量 */
export function blessingDiscountForCard(
  state: ExplorationState,
  attribute: SkillAttribute,
): number {
  const blessings = state.turnCostBlessings ?? []
  let total = 0
  for (const blessing of blessings) {
    if (blessing.attribute === 'all' || blessing.attribute === attribute) {
      total += blessing.value
    }
  }
  return total
}

/** 0コスト指定・ブレッシング・ライトドレス込みの実効コスト */
export function resolvePlayCost(
  card: SkillCardInstance,
  runtime: SkillRuntime,
  state: ExplorationState,
): number {
  if (state.zeroCostInstanceIds.includes(card.instanceId)) return 0
  const discount = blessingDiscountForCard(state, card.definition.attribute)
  const quickCut = card.costumeId === 'quick' ? 1 : 0
  return Math.max(0, runtime.cost - discount - quickCut)
}

export interface SpawnTokenResult {
  state: ExplorationState
  spawned: number
  discardedOverflow: number
  blockedByCap: boolean
  logs: string[]
}

/** トークン生成（上限100・手札超過は捨て札） */
export function spawnTokens(
  state: ExplorationState,
  entries: readonly {
    tokenId: 'token_sparkle' | 'token_cheer' | 'token_step'
    count: number
    destination: 'hand' | 'deck'
  }[],
  random: () => number,
): SpawnTokenResult {
  let working = state
  let spawned = 0
  let discardedOverflow = 0
  let blockedByCap = false
  const logs: string[] = []
  const handCap = resolveMaxHandSize(working)

  for (const entry of entries) {
    const raw = findTokenCardById(entry.tokenId)
    if (!raw) continue
    // 生成時に isToken / exhaust を定義・インスタンス双方へ明示
    const definition = ensureTokenDefinition(raw)
    for (let i = 0; i < entry.count; i += 1) {
      if (liveDeckCount(working) >= MAX_LIVE_DECK_CARDS) {
        blockedByCap = true
        break
      }
      const card: SkillCardInstance = {
        instanceId: nextTokenInstanceId(working, entry.tokenId),
        definition,
        isToken: true,
        exhaust: true,
      }
      if (entry.destination === 'hand') {
        if (working.hand.length < handCap) {
          working = { ...working, hand: [...working.hand, card] }
        } else {
          working = { ...working, discardPile: [...working.discardPile, card] }
          discardedOverflow += 1
        }
      } else {
        working = {
          ...working,
          drawPile: shuffle([...working.drawPile, card], random),
        }
      }
      spawned += 1
    }
    if (blockedByCap) break
  }

  if (blockedByCap) {
    logs.push(`デッキ上限（${MAX_LIVE_DECK_CARDS}枚）のため生成不可`)
  }
  if (spawned > 0) {
    logs.push(`トークンを${spawned}枚生成`)
  }
  if (discardedOverflow > 0) {
    logs.push(`手札上限超過のトークン${discardedOverflow}枚を捨て札へ`)
  }

  return { state: working, spawned, discardedOverflow, blockedByCap, logs }
}

export interface ReshuffleResult {
  state: ExplorationState
  discarded: number
  drawn: number
  logs: string[]
}

/**
 * リシャッフル：スタンバイ以外の手札（使用済みカードは既に手札から外れている前提）を捨て、引き直す。
 */
export function reshuffleNonStandbyHand(
  state: ExplorationState,
  drawMode: 'same' | 'base',
  random: () => number,
): ReshuffleResult {
  const standby: SkillCardInstance[] = []
  const toDiscard: SkillCardInstance[] = []
  for (const card of state.hand) {
    if (card.definition.standby) standby.push(card)
    else toDiscard.push(card)
  }

  let working: ExplorationState = {
    ...state,
    hand: standby,
    discardPile: [...state.discardPile, ...toDiscard],
  }

  const drawCount =
    drawMode === 'base' ? BASE_DRAW_COUNT : toDiscard.length
  const handCap = resolveMaxHandSize(working)
  const room = Math.max(0, handCap - working.hand.length)
  const actualDraw = Math.min(drawCount, room)
  const dealt = drawCards(working, actualDraw, random)
  working = { ...working, ...dealt }

  const logs = [
    `リシャッフル：スタンバイ以外${toDiscard.length}枚を捨てて${actualDraw}枚引き直し`,
  ]
  return {
    state: working,
    discarded: toDiscard.length,
    drawn: actualDraw,
    logs,
  }
}

/** 手札上限を拡張 */
export function extendHandLimit(state: ExplorationState, value: number): ExplorationState {
  const current = resolveMaxHandSize(state)
  return {
    ...state,
    currentMaxHandSize: Math.min(HARD_MAX_HAND_SIZE, current + Math.max(0, value)),
  }
}

/** ブレッシングをターン効果として追加 */
export function applyBlessingHand(
  state: ExplorationState,
  value: number,
  targetAttribute: 'vocal' | 'dance' | 'visual' | 'all' = 'all',
): ExplorationState {
  if (value <= 0) return state
  return {
    ...state,
    turnCostBlessings: [
      ...(state.turnCostBlessings ?? []),
      { value, attribute: targetAttribute },
    ],
  }
}
