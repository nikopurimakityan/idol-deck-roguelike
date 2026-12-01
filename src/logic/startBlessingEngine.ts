/** ラン開始時の初期祝福：3択生成と効果適用 */

import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import {
  findSkillCardById,
  listBossRelics,
  listNormalRelics,
  startBlessings,
} from '../data/index.ts'
import type {
  ExplorationState,
  RelicDefinition,
  StartBlessingDefinition,
} from '../types/game.ts'
import { MAX_LIVE_DECK_CARDS } from '../types/game.ts'
import { liveDeckCount } from './cardOps.ts'
import { shuffle } from './deckManager.ts'
import { grantRandomItem } from './itemEngine.ts'
import { MAX_STAGE_SLOTS, resolveStageSlotLimit } from './partyBalance.ts'
import { grantRelic } from './relicPassives.ts'
import { syncRosterDerived } from './rosterEngine.ts'
import { clampGauge } from './survivalRules.ts'

const CHOICE_COUNT = BALANCE_CONFIG.metaProgress.START_BLESSING_CHOICES

/** 6種から3択を作る。必ず変化球（high_risk / stage_slot）を1つ含める */
export function pickStartBlessingChoices(
  random: () => number = Math.random,
): StartBlessingDefinition[] {
  const specials = startBlessings.filter(
    (item) => item.tag === 'high_risk' || item.tag === 'stage_slot',
  )
  const normals = startBlessings.filter(
    (item) => item.tag !== 'high_risk' && item.tag !== 'stage_slot',
  )
  const special = shuffle(specials, random)[0]
  const restPool = shuffle(
    [...normals, ...specials.filter((item) => item.id !== special?.id)],
    random,
  )
  const picks: StartBlessingDefinition[] = []
  if (special) picks.push(special)
  for (const candidate of restPool) {
    if (picks.length >= CHOICE_COUNT) break
    if (picks.some((item) => item.id === candidate.id)) continue
    picks.push(candidate)
  }
  return shuffle(picks, random).slice(0, CHOICE_COUNT)
}

function nextDeckInstanceId(state: ExplorationState, definitionId: string): string {
  const used = new Set(
    [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile].map(
      (card) => card.instanceId,
    ),
  )
  let copy = 1
  let instanceId = `${definitionId}#b${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${definitionId}#b${copy}`
  }
  return instanceId
}

function grantRandomNormalRelic(
  state: ExplorationState,
  random: () => number,
): { state: ExplorationState; relic: RelicDefinition | null } {
  const owned = new Set(state.relics.map((relic) => relic.id))
  const pool = listNormalRelics().filter((relic) => !owned.has(relic.id))
  const picked = shuffle(pool, random)[0]
  if (!picked) return { state, relic: null }
  return { state: grantRelic(state, picked), relic: picked }
}

/** 選んだ初期祝福を即時反映 */
export function applyStartBlessing(
  state: ExplorationState,
  blessing: StartBlessingDefinition,
  random: () => number = Math.random,
): { state: ExplorationState; logs: string[] } {
  let working = state
  const logs: string[] = [`祝福「${blessing.name}」を獲得！`]

  for (const effect of blessing.effects) {
    switch (effect.type) {
      case 'tokimeki':
        working = { ...working, tokimeki: working.tokimeki + effect.value }
        logs.push(`トキメキ +${effect.value}`)
        break
      case 'stage_slot': {
        const current = resolveStageSlotLimit(working)
        const next = Math.min(MAX_STAGE_SLOTS, current + effect.value)
        working = { ...working, stageSlotLimit: next }
        logs.push(`ステージ出場枠 ${current} → ${next}`)
        break
      }
      case 'awaken_random': {
        if (working.ownedMembers.length === 0) break
        const index = Math.floor(random() * working.ownedMembers.length)
        const target = working.ownedMembers[index]!
        const ownedMembers = working.ownedMembers.map((owned, i) =>
          i === index
            ? { ...owned, awakeningLv: owned.awakeningLv + effect.value }
            : owned,
        )
        working = syncRosterDerived({ ...working, ownedMembers })
        logs.push(`覚醒Lv+${effect.value}（${target.memberId}）`)
        break
      }
      case 'grant_random_item': {
        for (let i = 0; i < effect.count; i += 1) {
          const granted = grantRandomItem(working, random)
          working = granted.state
          if (granted.itemId) logs.push(`アイテム獲得：${granted.itemId}`)
        }
        break
      }
      case 'grant_random_normal_relic': {
        for (let i = 0; i < effect.count; i += 1) {
          const granted = grantRandomNormalRelic(working, random)
          working = granted.state
          if (granted.relic) logs.push(`レリック獲得：${granted.relic.name}`)
        }
        break
      }
      case 'max_gauge_bonus': {
        const maxStamina = working.maxStamina + effect.value
        const maxMental = working.maxMental + effect.value
        working = {
          ...working,
          maxStamina,
          maxMental,
          stamina: clampGauge(working.stamina + effect.value, maxStamina),
          mental: clampGauge(working.mental + effect.value, maxMental),
        }
        logs.push(`スタミナ・メンタル上限 +${effect.value}`)
        break
      }
      case 'first_turn_ap': {
        working = {
          ...working,
          schoolFirstTurnApBonus: working.schoolFirstTurnApBonus + effect.value,
        }
        logs.push(`1ターン目AP +${effect.value}`)
        break
      }
      case 'add_curse_to_deck': {
        const definition = findSkillCardById(effect.curseId)
        if (!definition) break
        const discard = [...working.discardPile]
        for (let i = 0; i < effect.count; i += 1) {
          if (liveDeckCount({ ...working, discardPile: discard }) >= MAX_LIVE_DECK_CARDS) break
          discard.push({
            instanceId: nextDeckInstanceId({ ...working, discardPile: discard }, definition.id),
            definition,
          })
        }
        working = { ...working, discardPile: discard }
        logs.push(`お邪魔「${definition.name}」×${effect.count}をデッキへ追加`)
        break
      }
      default:
        break
    }
  }

  return { state: working, logs }
}

/** ボスレリック未所持から3択 */
export function pickBossRelicChoices(
  ownedRelics: readonly RelicDefinition[],
  random: () => number = Math.random,
): RelicDefinition[] {
  const owned = new Set(ownedRelics.map((relic) => relic.id))
  const pool = listBossRelics().filter((relic) => !owned.has(relic.id))
  return shuffle(pool, random).slice(0, BALANCE_CONFIG.metaProgress.BOSS_RELIC_CHOICES)
}
