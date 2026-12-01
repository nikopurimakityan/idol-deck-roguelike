/** 強敵・ボス戦の会場トラブル予告の生成と解決 */

import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { findSkillCardById } from '../data/index.ts'
import { resolveTourRankEffects } from '../data/tourRanks.ts'
import type {
  ExplorationState,
  RouteType,
  SkillCardInstance,
  VenueTroubleIntent,
  VenueTroubleKind,
} from '../types/game.ts'
import { MAX_LIVE_DECK_CARDS } from '../types/game.ts'
import { liveDeckCount } from './cardOps.ts'
import {
  ANXIETY_CARD_ID,
  FATIGUE_CARD_ID,
  applyMentalDamage,
} from './survivalRules.ts'

const CFG = BALANCE_CONFIG.venueTrouble

const KIND_META: Record<
  VenueTroubleKind,
  { name: string; describe: (value: number, curseId?: string) => string }
> = {
  mental_damage: {
    name: '会場のプレッシャー',
    describe: (value) => `ターン終了時：メンタル -${value}`,
  },
  add_curse: {
    name: '機材トラブル',
    describe: (value, curseId) => {
      const label = curseId === FATIGUE_CARD_ID ? '疲労' : '不安'
      return `ターン終了時：お邪魔「${label}」${value}枚混入`
    },
  },
  calm_down: {
    name: '音響の乱れ',
    describe: (value) => `ターン終了時：ボルテージ -${value}`,
  },
  ap_loss: {
    name: 'クライマックス重圧',
    describe: (value) => `ターン終了時：次ターンAP -${value}`,
  },
}

const KIND_ROTATION: VenueTroubleKind[] = [
  'mental_damage',
  'add_curse',
  'calm_down',
  'ap_loss',
]

function scaledMental(floor: number, isBoss: boolean): number {
  const base = CFG.TROUBLE_MENTAL_DAMAGE_BASE + Math.max(0, floor - 1) * CFG.TROUBLE_FLOOR_SCALE
  return Math.round(base * (isBoss ? CFG.TROUBLE_BOSS_MULT : 1))
}

function scaledCalm(floor: number, isBoss: boolean): number {
  const base = CFG.TROUBLE_CALM_DOWN_BASE + Math.max(0, floor - 1) * CFG.TROUBLE_FLOOR_SCALE
  return Math.round(base * (isBoss ? CFG.TROUBLE_BOSS_MULT : 1))
}

function isEliteOrBoss(routeType: RouteType | null, isBoss: boolean): 'elite' | 'boss' | null {
  if (routeType === 'boss' || isBoss) return 'boss'
  if (routeType === 'elite_stage') return 'elite'
  return null
}

function buildTroubleIntent(
  turn: number,
  kind: VenueTroubleIntent['kind'],
  floor: number,
  isBoss: boolean,
  random: () => number,
): VenueTroubleIntent {
  const curseId: 'curse_anxiety' | 'curse_fatigue' | undefined =
    kind === 'add_curse'
      ? random() < 0.5
        ? (ANXIETY_CARD_ID as 'curse_anxiety')
        : (FATIGUE_CARD_ID as 'curse_fatigue')
      : undefined
  const value =
    kind === 'mental_damage'
      ? Math.max(5, Math.round(scaledMental(floor, isBoss) * (isBoss ? 1 : 0.55)))
      : kind === 'calm_down'
        ? Math.max(1, Math.round(scaledCalm(floor, isBoss) * (isBoss ? 1 : 0.55)))
        : kind === 'add_curse'
          ? isBoss
            ? CFG.TROUBLE_CURSE_COUNT_BOSS
            : 1
          : CFG.TROUBLE_AP_LOSS_BASE
  const meta = KIND_META[kind]
  return {
    id: `trouble_t${turn}_${kind}`,
    turn,
    name: meta.name,
    kind,
    value,
    ...(curseId ? { curseId } : {}),
    description: meta.describe(value, curseId),
  }
}

/** ライブ開始時に強敵／ボス／（ツアーRank5+の中盤通常）トラブル予告を生成 */
export function generateVenueTroubleSchedule(
  state: Pick<ExplorationState, 'routeType' | 'isBoss' | 'floor' | 'tourRank'>,
  random: () => number = Math.random,
): VenueTroubleIntent[] {
  const tier = isEliteOrBoss(state.routeType, state.isBoss)
  const tour = resolveTourRankEffects(state.tourRank ?? 0)

  if (!tier) {
    // Rank5+: B4F以降の通常ライブに軽微トラブル1回
    if (
      tour.midLiveTrouble &&
      state.floor >= 4 &&
      state.routeType === 'event_and_stage' &&
      !state.isBoss
    ) {
      const mildTurn = 3
      const mildKind = KIND_ROTATION[state.floor % KIND_ROTATION.length]!
      return [buildTroubleIntent(mildTurn, mildKind, state.floor, false, random)]
    }
    return []
  }

  const turns = tier === 'boss' ? [...CFG.BOSS_TROUBLE_TURNS] : [...CFG.ELITE_TROUBLE_TURNS]
  const isBoss = tier === 'boss'
  return turns.map((turn, index) =>
    buildTroubleIntent(turn, KIND_ROTATION[index % KIND_ROTATION.length]!, state.floor, isBoss, random),
  )
}

function nextCurseInstanceId(state: ExplorationState, definitionId: string): string {
  const used = new Set(
    [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile].map(
      (card) => card.instanceId,
    ),
  )
  let copy = 1
  let instanceId = `${definitionId}#tr${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${definitionId}#tr${copy}`
  }
  return instanceId
}

function createCurseInstance(
  state: ExplorationState,
  curseId: 'curse_anxiety' | 'curse_fatigue',
): SkillCardInstance | null {
  const definition = findSkillCardById(curseId)
  if (!definition) return null
  return {
    instanceId: nextCurseInstanceId(state, definition.id),
    definition,
  }
}

/** 指定ターン終了時のトラブルをすべて解決する */
export function resolveVenueTroublesForTurn(
  state: ExplorationState,
  turn: number,
): { state: ExplorationState; logs: string[] } {
  const intents = state.troubleSchedule.filter((item) => item.turn === turn)
  if (intents.length === 0) return { state, logs: [] }

  let working = state
  const logs: string[] = []

  for (const intent of intents) {
    logs.push(`⚠ 会場トラブル【${intent.name}】発動！`)
    switch (intent.kind) {
      case 'mental_damage': {
        const result = applyMentalDamage(working, intent.value)
        working = {
          ...working,
          mental: result.mental,
          mentalBarrier: result.mentalBarrier,
        }
        if (result.preventedByBelief) {
          logs.push('ビリーフでダメージ無効！')
        } else {
          logs.push(...result.logs)
          if (result.dealtToMental > 0) {
            logs.push(`メンタル -${result.dealtToMental}`)
          }
        }
        break
      }
      case 'calm_down': {
        const nextVoltage = Math.max(0, working.voltage - intent.value)
        logs.push(`ボルテージ ${working.voltage} → ${nextVoltage}`)
        working = { ...working, voltage: nextVoltage }
        break
      }
      case 'ap_loss': {
        working = {
          ...working,
          nextTurnApPenalty: working.nextTurnApPenalty + intent.value,
        }
        logs.push(`次ターンAP -${intent.value}（予約）`)
        break
      }
      case 'add_curse': {
        const curseId = intent.curseId ?? 'curse_anxiety'
        let added = 0
        const discard = [...working.discardPile]
        for (let i = 0; i < intent.value; i += 1) {
          if (liveDeckCount({ ...working, discardPile: discard }) >= MAX_LIVE_DECK_CARDS) {
            logs.push('デッキ上限のためお邪魔の混入を打ち切り')
            break
          }
          const card = createCurseInstance({ ...working, discardPile: discard }, curseId)
          if (!card) break
          discard.push(card)
          added += 1
        }
        working = { ...working, discardPile: discard }
        if (added > 0) {
          const label = curseId === FATIGUE_CARD_ID ? '疲労' : '不安'
          logs.push(`お邪魔「${label}」を${added}枚捨て札へ混入`)
        }
        break
      }
      default:
        break
    }
  }

  return { state: working, logs }
}

/** UI用：指定ターンのトラブル一覧 */
export function troublesForTurn(
  schedule: readonly VenueTroubleIntent[],
  turn: number,
): VenueTroubleIntent[] {
  return schedule.filter((item) => item.turn === turn)
}

/** UI用：今ターン以降で最も近い未経過トラブル */
export function nextUpcomingTrouble(
  schedule: readonly VenueTroubleIntent[],
  currentTurn: number,
): VenueTroubleIntent | null {
  const upcoming = schedule
    .filter((item) => item.turn > currentTurn)
    .sort((a, b) => a.turn - b.turn)
  return upcoming[0] ?? null
}

/** デバッグ用：現在ライブに任意トラブルを1件追加 */
export function appendDebugTrouble(
  state: ExplorationState,
  turn: number,
): ExplorationState {
  const value = scaledMental(state.floor, state.isBoss || state.routeType === 'boss')
  const intent: VenueTroubleIntent = {
    id: `debug_trouble_${Date.now()}`,
    turn,
    name: '会場のプレッシャー',
    kind: 'mental_damage',
    value,
    description: `ターン終了時：メンタル -${value}`,
  }
  return {
    ...state,
    troubleSchedule: [...state.troubleSchedule, intent],
  }
}
