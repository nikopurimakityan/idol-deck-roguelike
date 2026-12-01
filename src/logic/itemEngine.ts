import { findItemById, items as allItems } from '../data/index.ts'
import type { ExplorationState, ItemDefinition, SkillCardInstance } from '../types/game.ts'
import { MAX_ITEM_SLOTS } from '../types/game.ts'
import { drawCards, shuffle } from './deckManager.ts'
import { normalizeRelicEffects } from './effectHelpers.ts'
import { scaledShopCost } from './relicPassives.ts'
import { clampGauge } from './survivalRules.ts'

export interface ItemOffer {
  offerId: string
  item: ItemDefinition
}

/** 空きスロットがあるか */
export function canGainItem(state: ExplorationState): boolean {
  return state.items.length < MAX_ITEM_SLOTS
}

/** アイテムを1つ獲得（満杯なら失敗） */
export function tryGainItem(
  state: ExplorationState,
  itemId: string,
): ExplorationState | null {
  if (!canGainItem(state)) return null
  const item = findItemById(itemId)
  if (!item) return null
  return {
    ...state,
    items: [...state.items, itemId],
  }
}

/** ランダムなアイテムを獲得 */
export function grantRandomItem(
  state: ExplorationState,
  random: () => number = Math.random,
): { state: ExplorationState; itemId: string | null } {
  if (!canGainItem(state) || allItems.length === 0) {
    return { state, itemId: null }
  }
  const picked = shuffle([...allItems], random)[0]
  if (!picked) return { state, itemId: null }
  const next = tryGainItem(state, picked.id)
  if (!next) return { state, itemId: null }
  return { state: next, itemId: picked.id }
}

/** ショップ用アイテムオファー */
export function createItemOffers(
  ownedCount: number,
  random: () => number = Math.random,
): ItemOffer[] {
  const slotsLeft = Math.max(0, MAX_ITEM_SLOTS - ownedCount)
  if (slotsLeft <= 0) return []
  return shuffle([...allItems], random)
    .slice(0, Math.min(3, slotsLeft + 1))
    .map((item) => ({ offerId: crypto.randomUUID(), item }))
}

/** 休憩エリアで購入 */
export function tryBuyItem(
  state: ExplorationState,
  item: ItemDefinition,
): ExplorationState | null {
  const cost = scaledShopCost(item.cost, state.relics, state.tourRank ?? 0)
  if (state.tokimeki < cost) return null
  if (!canGainItem(state)) return null
  return {
    ...state,
    tokimeki: state.tokimeki - cost,
    items: [...state.items, item.id],
  }
}

export interface UseItemOutcome {
  state: ExplorationState
  itemName: string
  message: string
}

/**
 * 所持アイテムを1つ消費して効果を発動。
 * ライブ中は AP 不要。usableOutsideLive のものはライブ外でも可。
 */
export function useItem(
  state: ExplorationState,
  slotIndex: number,
  options: { inLive: boolean; random?: () => number } = { inLive: true },
): UseItemOutcome | null {
  const random = options.random ?? Math.random
  const itemId = state.items[slotIndex]
  if (!itemId) return null
  const item = findItemById(itemId)
  if (!item) return null
  if (!options.inLive && !item.usableOutsideLive) return null

  let working: ExplorationState = {
    ...state,
    items: state.items.filter((_, index) => index !== slotIndex),
  }
  const notes: string[] = []

  for (const effect of item.effects) {
    switch (effect.type) {
      case 'ap':
        working = { ...working, ap: working.ap + effect.value }
        notes.push(`AP+${effect.value}`)
        break
      case 'voltage':
        working = { ...working, voltage: working.voltage + effect.value }
        notes.push(`Volt+${effect.value}`)
        break
      case 'mental':
        working = {
          ...working,
          mental: clampGauge(
            working.mental + Math.round(effect.value * working.schoolMentalHealRate),
            working.maxMental,
          ),
        }
        notes.push(`メンタル+${effect.value}`)
        break
      case 'stamina':
        working = {
          ...working,
          stamina: clampGauge(working.stamina + effect.value, working.maxStamina),
        }
        notes.push(`スタミナ+${effect.value}`)
        break
      case 'draw': {
        if (!options.inLive) break
        const drawn = drawCards(working, effect.value, random)
        working = { ...working, ...drawn }
        notes.push(`ドロー${effect.value}`)
        break
      }
      case 'exhaust_all_curses_in_hand': {
        if (!options.inLive) break
        const keep: SkillCardInstance[] = []
        const exhaust: SkillCardInstance[] = []
        for (const card of working.hand) {
          if (card.definition.isCurse) exhaust.push(card)
          else keep.push(card)
        }
        if (exhaust.length > 0) {
          let focusGain = 0
          for (const relic of working.relics) {
            for (const effect of normalizeRelicEffects(relic)) {
              if (effect.type === 'focus_when_exhausted') {
                focusGain += effect.value * exhaust.length
              }
            }
          }
          working = {
            ...working,
            hand: keep,
            exhaustedPile: [...working.exhaustedPile, ...exhaust],
            cardsExhaustedThisLive: working.cardsExhaustedThisLive + exhaust.length,
            focus: working.focus + focusGain,
          }
          notes.push(`お邪魔${exhaust.length}枚除外`)
        }
        break
      }
      case 'turn_score_mult':
        working = {
          ...working,
          turnScoreMult: Math.max(working.turnScoreMult, effect.value),
        }
        notes.push(`このターン×${effect.value}`)
        break
      default:
        break
    }
  }

  return {
    state: working,
    itemName: item.name,
    message: notes.join(' / ') || item.description,
  }
}
