/** 実機 runReducer 直結のフルラン通しシミュレータ */

import type { SchoolId } from '../data/schools.ts'
import { calcClearRank, calcScorePercent } from './floorRules.ts'
import { decideNextAutoAction } from './autoPlayStep.ts'
import { createRunState, runReducer, type RunState } from './runReducer.ts'

export type DefeatReason = 'score' | 'stamina' | 'mental' | 'none'

export interface FloorSnapshot {
  floor: number
  cleared: boolean
  score: number
  targetScore: number
  scorePercent: number
  isSS: boolean
  staminaAfter: number
}

export interface FullRunResult {
  cleared: boolean
  deepestFloor: number
  defeatReason: DefeatReason
  floors: FloorSnapshot[]
  runScore: number
  tourRank: number
  partySize: number
}

export interface SimPattern {
  id: string
  label: string
  tourRank: number
  partySize: 1 | 2 | 3 | 4
  schoolId?: SchoolId
}

const MAX_STEPS = 8000

function seedRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function classifyDefeat(state: RunState): DefeatReason {
  const exploration = state.exploration
  if (!exploration) return 'score'
  if (exploration.stamina <= 0) return 'stamina'
  if (exploration.mental <= 0) return 'mental'
  return 'score'
}

/** 1ランをオートAIでB9クリアまたは敗北まで進める */
export function simulateFullRun(
  pattern: SimPattern,
  seed: number,
): FullRunResult {
  const random = seedRandom(seed)
  // Math.random を一時差し替え（runReducer 内の抽選をシード化）
  const originalRandom = Math.random
  Math.random = random

  try {
    let state = createRunState()
    state = {
      ...state,
      progress: {
        ...state.progress,
        maxUnlockedTourRank: 10,
      },
      selectedTourRank: pattern.tourRank,
    }
    state = runReducer(state, { type: 'open-school' })
    state = runReducer(state, {
      type: 'set-start-school',
      schoolId: pattern.schoolId ?? 'group_muse',
    })
    state = runReducer(state, { type: 'set-start-party-size', partySize: pattern.partySize })
    state = runReducer(state, { type: 'set-tour-rank', rank: pattern.tourRank })
    state = runReducer(state, { type: 'roll-start-gacha' })
    const center = state.startGachaMembers[0]
    if (center) {
      state = runReducer(state, { type: 'set-start-center', memberId: center.id })
    }
    state = runReducer(state, { type: 'confirm-start-gacha' })

    const floors: FloorSnapshot[] = []
    let prevScreen = state.screen
    let liveFloor = state.exploration?.floor ?? 1
    let liveTarget = state.exploration?.targetScore ?? 0

    for (let step = 0; step < MAX_STEPS; step += 1) {
      if (state.screen === 'result' || state.screen === 'title') break

      // ライブ開始を記録
      if (state.screen === 'play' && prevScreen !== 'play' && state.exploration) {
        liveFloor = state.exploration.floor
        liveTarget = state.exploration.targetScore
      }

      prevScreen = state.screen
      const action = decideNextAutoAction(state)
      if (!action) break
      const next = runReducer(state, action)
      if (next === state) break

      // ライブ終了直後のスナップショット
      if (
        prevScreen === 'play' &&
        next.screen !== 'play' &&
        next.exploration &&
        (next.screen === 'reward' ||
          next.screen === 'result' ||
          next.screen === 'shop' ||
          next.screen === 'clear')
      ) {
        const score = next.exploration.score
        const target = liveTarget || next.exploration.targetScore
        const percent = calcScorePercent(score, target)
        const cleared =
          next.exploration.isTargetCleared ||
          score >= target ||
          next.screen === 'reward' ||
          next.screen === 'shop' ||
          next.screen === 'clear' ||
          Boolean(next.result?.isClear)
        floors.push({
          floor: liveFloor,
          cleared,
          score,
          targetScore: target,
          scorePercent: percent,
          isSS: calcClearRank(score, target) === 'SS',
          staminaAfter: next.exploration.stamina,
        })
      }

      state = next
    }

    const cleared = Boolean(state.result?.isClear)
    const deepestFloor = state.result?.floor ?? state.exploration?.floor ?? 1
    return {
      cleared,
      deepestFloor,
      defeatReason: cleared ? 'none' : classifyDefeat(state),
      floors,
      runScore: state.runScore,
      tourRank: pattern.tourRank,
      partySize: pattern.partySize,
    }
  } finally {
    Math.random = originalRandom
  }
}

export interface PatternReport {
  pattern: SimPattern
  runs: number
  clearRate: number
  avgDepth: number
  defeatScore: number
  defeatStamina: number
  defeatMental: number
}

export interface FloorReport {
  floor: number
  clearRate: number
  avgScore: number
  avgTarget: number
  ssRate: number
  avgStamina: number
  samples: number
}

export function aggregatePattern(pattern: SimPattern, results: FullRunResult[]): PatternReport {
  const runs = results.length
  const clears = results.filter((item) => item.cleared).length
  const avgDepth =
    results.reduce((sum, item) => sum + item.deepestFloor, 0) / Math.max(1, runs)
  return {
    pattern,
    runs,
    clearRate: clears / Math.max(1, runs),
    avgDepth,
    defeatScore: results.filter((item) => item.defeatReason === 'score').length,
    defeatStamina: results.filter((item) => item.defeatReason === 'stamina').length,
    defeatMental: results.filter((item) => item.defeatReason === 'mental').length,
  }
}

export function aggregateFloors(results: FullRunResult[]): FloorReport[] {
  const byFloor = new Map<number, FloorSnapshot[]>()
  for (const run of results) {
    for (const snap of run.floors) {
      const list = byFloor.get(snap.floor) ?? []
      list.push(snap)
      byFloor.set(snap.floor, list)
    }
  }
  return [...byFloor.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([floor, snaps]) => {
      const samples = snaps.length
      return {
        floor,
        clearRate: snaps.filter((item) => item.cleared).length / Math.max(1, samples),
        avgScore: snaps.reduce((sum, item) => sum + item.score, 0) / Math.max(1, samples),
        avgTarget:
          snaps.reduce((sum, item) => sum + item.targetScore, 0) / Math.max(1, samples),
        ssRate: snaps.filter((item) => item.isSS).length / Math.max(1, samples),
        avgStamina:
          snaps.reduce((sum, item) => sum + item.staminaAfter, 0) / Math.max(1, samples),
        samples,
      }
    })
}
