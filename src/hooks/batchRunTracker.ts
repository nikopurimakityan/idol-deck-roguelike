import { findBossById } from '../data/bosses.ts'
import type { BatchRunMetaSnapshot } from '../logic/batchAutoPlayLog.ts'
import type { RunAction, RunState } from '../logic/runReducer.ts'
import type { ExplorationState } from '../types/game.ts'

export const MAX_STEPS_PER_RUN = 8000
export const STUCK_STEPS_LIMIT = 120

export interface BossEncounterMeta {
  bossId: string
  bossName: string
  cleared: boolean
}

export interface RunTrackMeta extends BatchRunMetaSnapshot {
  liveCardsPlayed: number
  liveSurplusAp: number
  liveMaxVoltage: number
  liveMaxFocus: number
  liveUniqueSkillUses: number
  liveBurstUses: number
  liveEntryStamina: number
  liveExitStamina: number
  liveExitMental: number
  liveBossId: string
  liveBossName: string
  liveCenterSpotlightMatchTurns: number
  restUpgradeCount: number
  restRemoveCount: number
  restScoutCount: number
  bossEncounters: BossEncounterMeta[]
  stepCount: number
  stuckSteps: number
  lastFingerprint: string
}

export function createEmptyRunTrackMeta(): RunTrackMeta {
  return {
    blessingName: '-',
    startCenterName: '-',
    startCenterAttr: '-',
    cardsPlayedLastLive: 0,
    surplusApLastLive: 0,
    maxVoltageLastLive: 0,
    maxFocusLastLive: 0,
    uniqueSkillUsesLastLive: 0,
    burstUsesLastLive: 0,
    entryStaminaLastLive: 0,
    exitStaminaLastLive: 0,
    exitMentalLastLive: 0,
    bossGimmickName: '',
    centerSpotlightMatchTurns: 0,
    restUpgradeCount: 0,
    restRemoveCount: 0,
    restScoutCount: 0,
    bossEncounters: [],
    liveCardsPlayed: 0,
    liveSurplusAp: 0,
    liveMaxVoltage: 0,
    liveMaxFocus: 0,
    liveUniqueSkillUses: 0,
    liveBurstUses: 0,
    liveEntryStamina: 0,
    liveExitStamina: 0,
    liveExitMental: 0,
    liveBossId: '',
    liveBossName: '',
    liveCenterSpotlightMatchTurns: 0,
    stepCount: 0,
    stuckSteps: 0,
    lastFingerprint: '',
  }
}

export function runFingerprint(run: RunState): string {
  const exploration = run.exploration
  return [
    run.screen,
    exploration?.floor ?? '-',
    exploration?.score ?? '-',
    exploration?.ap ?? '-',
    exploration?.remainingTurns ?? '-',
    exploration?.tokimeki ?? '-',
    exploration?.stamina ?? '-',
    run.effect ? 'fx' : '-',
  ].join('|')
}

function bossLabel(exploration: ExplorationState | null | undefined): {
  bossId: string
  bossName: string
} {
  if (!exploration?.isBoss || !exploration.bossId) {
    return { bossId: '', bossName: '' }
  }
  const boss = findBossById(exploration.bossId)
  return {
    bossId: exploration.bossId,
    bossName: boss?.name ?? exploration.bossId,
  }
}

function countCenterSpotlightMatchTurns(exploration: ExplorationState): number {
  const center =
    exploration.unit.find((member) => member.id === exploration.centerMemberId) ??
    exploration.unit[0]
  if (!center) return 0
  return exploration.partForecast.filter(
    (part) => part === 'all' || part === center.attribute,
  ).length
}

function commitLiveStats(meta: RunTrackMeta, exploration: ExplorationState): void {
  const boss = bossLabel(exploration)
  meta.cardsPlayedLastLive = meta.liveCardsPlayed
  meta.surplusApLastLive = meta.liveSurplusAp
  meta.maxVoltageLastLive = meta.liveMaxVoltage
  meta.maxFocusLastLive = meta.liveMaxFocus
  meta.uniqueSkillUsesLastLive = meta.liveUniqueSkillUses
  meta.burstUsesLastLive = meta.liveBurstUses
  meta.entryStaminaLastLive = meta.liveEntryStamina
  meta.exitStaminaLastLive = exploration.stamina
  meta.exitMentalLastLive = exploration.mental
  meta.bossGimmickName = boss.bossName
  meta.centerSpotlightMatchTurns = countCenterSpotlightMatchTurns(exploration)
}

function resetLiveCounters(meta: RunTrackMeta, exploration: ExplorationState): void {
  const boss = bossLabel(exploration)
  meta.liveCardsPlayed = 0
  meta.liveSurplusAp = 0
  meta.liveMaxVoltage = exploration.voltage
  meta.liveMaxFocus = exploration.focus
  meta.liveUniqueSkillUses = 0
  meta.liveBurstUses = 0
  meta.liveEntryStamina = exploration.stamina
  meta.liveExitStamina = exploration.stamina
  meta.liveExitMental = exploration.mental
  meta.liveBossId = boss.bossId
  meta.liveBossName = boss.bossName
  meta.liveCenterSpotlightMatchTurns = 0
}

/** オート操作前に休憩アクションなどを記録する */
export function noteBatchAutoAction(meta: RunTrackMeta, action: RunAction, state: RunState): void {
  if (action.type === 'rest-upgrade') meta.restUpgradeCount += 1
  if (action.type === 'rest-remove') meta.restRemoveCount += 1
  if (action.type === 'rest-scout') meta.restScoutCount += 1

  if (action.type === 'center-burst') {
    meta.liveBurstUses += 1
  }

  if (action.type === 'play-card' && state.exploration) {
    const card = state.exploration.hand.find(
      (entry) => entry.instanceId === action.instanceId,
    )
    if (card?.definition.memberId) {
      meta.liveUniqueSkillUses += 1
    }
  }
}

/** 直前状態との差分から祝福以外のメタを更新する */
export function observeBatchRunTransition(
  meta: RunTrackMeta,
  prev: RunState | null,
  run: RunState,
): void {
  meta.stepCount += 1

  if (prev) {
    if (prev.screen === 'school' && run.screen === 'blessing' && run.exploration) {
      const center =
        run.exploration.unit.find(
          (member) => member.id === run.exploration!.centerMemberId,
        ) ?? run.exploration.unit[0]
      meta.startCenterName = center?.name ?? '-'
      meta.startCenterAttr = center?.attribute ?? '-'
    }

    if (prev.screen === 'play' && run.screen === 'play' && prev.exploration && run.exploration) {
      if (run.exploration.cardsPlayedThisTurn > prev.exploration.cardsPlayedThisTurn) {
        meta.liveCardsPlayed +=
          run.exploration.cardsPlayedThisTurn - prev.exploration.cardsPlayedThisTurn
      }
      if (run.exploration.remainingTurns < prev.exploration.remainingTurns) {
        meta.liveSurplusAp += Math.max(0, prev.exploration.ap)
      }
      meta.liveMaxVoltage = Math.max(meta.liveMaxVoltage, run.exploration.voltage)
      meta.liveMaxFocus = Math.max(meta.liveMaxFocus, run.exploration.focus)
      meta.liveExitStamina = run.exploration.stamina
      meta.liveExitMental = run.exploration.mental
    }

    if (prev.screen === 'play' && run.screen !== 'play' && prev.exploration) {
      commitLiveStats(meta, prev.exploration)
      if (prev.exploration.isBoss && meta.liveBossId) {
        const cleared = run.screen === 'reward' || run.screen === 'clear'
        meta.bossEncounters.push({
          bossId: meta.liveBossId,
          bossName: meta.liveBossName || meta.liveBossId,
          cleared,
        })
      }
      meta.liveCardsPlayed = 0
      meta.liveSurplusAp = 0
      meta.liveUniqueSkillUses = 0
      meta.liveBurstUses = 0
    }

    if (prev.screen !== 'play' && run.screen === 'play' && run.exploration) {
      resetLiveCounters(meta, run.exploration)
    }
  }

  const fp = runFingerprint(run)
  if (fp === meta.lastFingerprint) meta.stuckSteps += 1
  else {
    meta.stuckSteps = 0
    meta.lastFingerprint = fp
  }
}

/** ライブ中打ち切り時など、未確定の最終ライブ統計を確定する */
export function flushLiveStatsIfPlaying(
  meta: RunTrackMeta,
  run: RunState,
): void {
  if (run.screen !== 'play' || !run.exploration) return
  commitLiveStats(meta, run.exploration)
}

export function detectBatchRunAbort(
  meta: RunTrackMeta,
): 'loop' | 'error' | null {
  if (meta.stuckSteps >= STUCK_STEPS_LIMIT) return 'loop'
  if (meta.stepCount >= MAX_STEPS_PER_RUN) return 'error'
  return null
}

export function toBatchMetaSnapshot(meta: RunTrackMeta): BatchRunMetaSnapshot {
  return {
    blessingName: meta.blessingName,
    startCenterName: meta.startCenterName,
    startCenterAttr: meta.startCenterAttr,
    cardsPlayedLastLive: meta.cardsPlayedLastLive,
    surplusApLastLive: meta.surplusApLastLive,
    maxVoltageLastLive: meta.maxVoltageLastLive,
    maxFocusLastLive: meta.maxFocusLastLive,
    uniqueSkillUsesLastLive: meta.uniqueSkillUsesLastLive,
    burstUsesLastLive: meta.burstUsesLastLive,
    entryStaminaLastLive: meta.entryStaminaLastLive,
    exitStaminaLastLive: meta.exitStaminaLastLive,
    exitMentalLastLive: meta.exitMentalLastLive,
    bossGimmickName: meta.bossGimmickName,
    centerSpotlightMatchTurns: meta.centerSpotlightMatchTurns,
    restUpgradeCount: meta.restUpgradeCount,
    restRemoveCount: meta.restRemoveCount,
    restScoutCount: meta.restScoutCount,
    bossEncounters: meta.bossEncounters.map((entry) => ({ ...entry })),
  }
}
