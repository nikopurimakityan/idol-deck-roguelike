import { findSkillCardById } from '../data/index.ts'
import {
  clampTourRank,
  resolveTourRankEffects,
  type TourRank,
  type TourRankEffects,
} from '../data/tourRanks.ts'
import type { ExplorationState, SkillCardInstance } from '../types/game.ts'
import { ANXIETY_CARD_ID } from './survivalRules.ts'

export function tourEffectsOf(state: Pick<ExplorationState, 'tourRank'> | number): TourRankEffects {
  const rank = typeof state === 'number' ? state : (state.tourRank ?? 0)
  return resolveTourRankEffects(rank)
}

export function withTourRank(state: ExplorationState, rank: number): ExplorationState {
  return { ...state, tourRank: clampTourRank(rank) }
}

/** 目標スコアへツアー倍率を乗算 */
export function applyTourTargetMult(
  baseTarget: number,
  rank: number,
  kind: 'live' | 'elite' | 'boss',
  floor: number,
): number {
  const fx = resolveTourRankEffects(rank)
  let rate = fx.allLiveTargetMult
  if (kind === 'elite') rate *= fx.eliteTargetMult
  if (kind === 'boss') {
    rate *= fx.bossTargetMult
    if (floor === 9) rate *= fx.finalBossTargetMult
  }
  return Math.max(1, Math.floor(baseTarget * rate))
}

/** 開始時お邪魔カードを山札へ混入 */
export function injectTourStartCurses(
  state: ExplorationState,
  random: () => number = Math.random,
): ExplorationState {
  const count = resolveTourRankEffects(state.tourRank ?? 0).startCurseCount
  if (count <= 0) return state
  const definition = findSkillCardById(ANXIETY_CARD_ID)
  if (!definition) return state

  const curses: SkillCardInstance[] = []
  for (let i = 0; i < count; i += 1) {
    curses.push({
      instanceId: `${ANXIETY_CARD_ID}#tour${i + 1}`,
      definition,
    })
  }
  // 山札のランダム位置へ挿入
  const drawPile = [...state.drawPile]
  for (const curse of curses) {
    const index = Math.floor(random() * (drawPile.length + 1))
    drawPile.splice(index, 0, curse)
  }
  return { ...state, drawPile }
}

export function clampSelectedTourRank(rank: number, maxUnlocked: number): TourRank {
  return clampTourRank(Math.min(rank, maxUnlocked))
}
