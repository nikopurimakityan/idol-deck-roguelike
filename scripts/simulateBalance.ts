/**
 * フェーズ4-B/C: 編成人数別バランス自動シミュレーター
 * 実行: npx tsx scripts/simulateBalance.ts
 *
 * 本番の battleEngine / unitBuilder / balanceConfig を直接利用する。
 */

import { BALANCE_CONFIG } from '../src/data/balanceConfig.ts'
import { listNormalRelics, members } from '../src/data/index.ts'
import type {
  ExplorationState,
  MemberDefinition,
  RelicDefinition,
  SkillCardDefinition,
  SkillCardInstance,
} from '../src/types/game.ts'
import {
  activateCenterBurst,
  endTurn,
  playSkillCard,
  startLive,
} from '../src/logic/battleEngine.ts'
import { resolvePlayCost } from '../src/logic/cardOps.ts'
import { createInitialExploration, shuffle } from '../src/logic/deckManager.ts'
import { resolveSkillRuntime } from '../src/logic/effectHelpers.ts'
import { baseTargetScoreForFloor, calcScorePercent } from '../src/logic/floorRules.ts'
import {
  currentSpotlightPart,
  currentTurnNumber,
  matchesSpotlightPart,
} from '../src/logic/liveBoosts.ts'
import {
  evaluateUnitPassives,
  getUnitStyleBonus,
  createUnitUniqueSkills,
  pickBalancedGenerics,
  pickDefaultCenterId,
  resolveUnitMaxStamina,
  unitPassiveMultiplier,
  unitSynergyApBonus,
} from '../src/logic/unitBuilder.ts'
import {
  largePartyExtraStamina,
  MAX_STAGE_SLOTS,
} from '../src/logic/partyBalance.ts'
import { MAX_MENTAL } from '../src/logic/survivalRules.ts'
import { YELL_GAUGE_MAX } from '../src/types/game.ts'

const SIMS_PER_PATTERN = 300
const MAX_PLAYS_PER_TURN = 30
const GENERIC_COUNT = 6

const FLOOR_EARLY = 1
const FLOOR_MID = 5
const FLOOR_LATE = 9

interface PatternDef {
  id: string
  label: string
  size: number
  awakeningLv: number
  pickUnit: (random: () => number) => MemberDefinition[]
}

interface SimResult {
  score: number
  synergyCount: number
  extraStamina: number
}

interface PatternStats {
  label: string
  avgSynergy: number
  mean: number
  median: number
  min: number
  max: number
  vs5MeanPct: number
  vs5MedianPct: number
  avgExtraStamina: number
  scores: number[]
}

type DeckTier = 'early' | 'mid' | 'late'

function pickRandom<T>(items: readonly T[], random: () => number): T {
  if (items.length === 0) throw new Error('抽選対象が空です')
  return items[Math.floor(random() * items.length)]!
}

function pickUniqueMembers(
  pool: readonly MemberDefinition[],
  count: number,
  random: () => number,
): MemberDefinition[] {
  if (pool.length < count) {
    throw new Error(`メンバー不足: 必要${count} / プール${pool.length}`)
  }
  return shuffle([...pool], random).slice(0, count)
}

function trioUnitKeys(): string[] {
  const counts = new Map<string, number>()
  for (const member of members) {
    if (!member.unit) continue
    counts.set(member.unit, (counts.get(member.unit) ?? 0) + 1)
  }
  return [...counts.entries()].filter(([, n]) => n >= 3).map(([key]) => key)
}

function fullNineGroups(): string[] {
  const counts = new Map<string, number>()
  for (const member of members) {
    counts.set(member.group, (counts.get(member.group) ?? 0) + 1)
  }
  return [...counts.entries()].filter(([, n]) => n === 9).map(([key]) => key)
}

const TRIO_UNITS = trioUnitKeys()
const NINE_GROUPS = fullNineGroups()

const PATTERNS: PatternDef[] = [
  {
    id: 'solo',
    label: '1人（ソロ・覚醒Lv3）',
    size: 1,
    awakeningLv: 3,
    pickUnit: (random) => pickUniqueMembers(members, 1, random),
  },
  {
    id: 'duo',
    label: '2人（デュオ・覚醒Lv2）',
    size: 2,
    awakeningLv: 2,
    pickUnit: (random) => pickUniqueMembers(members, 2, random),
  },
  {
    id: 'trio',
    label: '3人（ユニット・覚醒Lv1）',
    size: 3,
    awakeningLv: 1,
    pickUnit: (random) => {
      const unitKey = pickRandom(TRIO_UNITS, random)
      const pool = members.filter((member) => member.unit === unitKey)
      return pickUniqueMembers(pool, 3, random)
    },
  },
  {
    id: 'standard5',
    label: '5人（標準・無覚醒）',
    size: 5,
    awakeningLv: 0,
    pickUnit: (random) => pickUniqueMembers(members, 5, random),
  },
  {
    id: 'full9',
    label: '9人（同校フル・無覚醒）',
    size: 9,
    awakeningLv: 0,
    pickUnit: (random) => {
      const group = pickRandom(NINE_GROUPS, random)
      const pool = members.filter((member) => member.group === group)
      return pickUniqueMembers(pool, 9, random)
    },
  },
  {
    id: 'mega14',
    label: '14人（超大人数・無覚醒）',
    size: 14,
    awakeningLv: 0,
    pickUnit: (random) => pickUniqueMembers(members, 14, random),
  },
]

function pickGenericsForTier(tier: DeckTier, random: () => number): SkillCardDefinition[] {
  if (tier === 'early') {
    return pickBalancedGenerics(GENERIC_COUNT, random, {
      rarities: ['N', 'R'],
      minAppeal: 3,
    })
  }
  if (tier === 'late') {
    return pickBalancedGenerics(GENERIC_COUNT, random, {
      rarities: ['R', 'SR', 'UR'],
      minAppeal: 3,
    })
  }
  return pickBalancedGenerics(GENERIC_COUNT, random, {
    rarities: ['N', 'R', 'SR'],
    minAppeal: 3,
  })
}

function pickRelics(count: number, random: () => number): RelicDefinition[] {
  const pool = listNormalRelics()
  return shuffle([...pool], random).slice(0, count)
}

function buildSkillDefinitions(
  unit: readonly MemberDefinition[],
  centerMemberId: string,
  awakeningLv: number,
  tier: DeckTier,
  random: () => number,
): SkillCardDefinition[] {
  const optionsByMember = new Map(unit.map((member) => [member.id, { awakeningLv }]))
  const uniques = createUnitUniqueSkills(unit, centerMemberId, optionsByMember)
  const generics = pickGenericsForTier(tier, random)
  return [...uniques, ...generics]
}

function createSimExploration(
  unit: readonly MemberDefinition[],
  awakeningLv: number,
  tier: DeckTier,
  random: () => number,
  relics: readonly RelicDefinition[] = [],
): ExplorationState {
  const centerMemberId = pickDefaultCenterId(unit)
  const skills = buildSkillDefinitions(unit, centerMemberId, awakeningLv, tier, random)
  const style = getUnitStyleBonus(unit.length)
  const maxStamina = resolveUnitMaxStamina(unit)
  const ownedMembers = unit.map((member) => ({
    memberId: member.id,
    awakeningLv,
  }))

  const state = createInitialExploration(unit, skills, {
    random,
    centerMemberId,
    unitPassiveMult: unitPassiveMultiplier(unit),
    unitApBonus: style.apBonus + unitSynergyApBonus(unit),
    maxStamina,
    stamina: maxStamina,
    mental: MAX_MENTAL,
    maxMental: MAX_MENTAL,
    poolTag: '',
    selectedSchool: 'allstar',
    isRandomSchoolStart: false,
    ownedMembers,
    activeMemberIds: unit.map((member) => member.id),
    stageSlotLimit: MAX_STAGE_SLOTS,
    relics: [...relics],
    schoolStartingVoltage: 0,
    schoolFocusGainRate: 1,
    schoolMentalHealRate: 1,
    schoolCarryApMax: 0,
    schoolScoutDiscount: 0,
    schoolSmallUnitUniqueBonus: 0,
    schoolCrossoverBonus: 0,
  })

  // 終盤想定：汎用スキルを+化済みとして扱う
  if (tier !== 'late') return state
  const markUpgraded = (pile: SkillCardInstance[]) =>
    pile.map((card) =>
      card.definition.memberId ? card : { ...card, upgraded: true },
    )
  return {
    ...state,
    drawPile: markUpgraded(state.drawPile),
    hand: markUpgraded(state.hand),
    discardPile: markUpgraded(state.discardPile),
  }
}

function isCurseCard(card: SkillCardInstance): boolean {
  return Boolean(card.definition.isCurse)
}

function isBuffish(def: SkillCardDefinition): boolean {
  return (
    def.category === 'anthem' ||
    def.category === 'voltage' ||
    def.category === 'focus' ||
    def.category === 'support'
  )
}

function aiPriority(card: SkillCardInstance, state: ExplorationState, turn: number): number {
  const runtime = resolveSkillRuntime(card.definition, card.upgraded)
  const cost = resolvePlayCost(card, runtime, state)
  const part = currentSpotlightPart(state)
  const def = card.definition
  let priority = 0

  if (cost === 0) priority += 1000
  if (turn <= 2 && isBuffish(def)) priority += 500
  if (turn >= 3 && def.category === 'appeal') priority += 300
  if (matchesSpotlightPart(def.attribute, part)) priority += 200

  priority += runtime.baseScore
  priority += runtime.voltageGain * 4.5
  priority += runtime.focusGain * 5
  priority += runtime.apGain * 45
  priority += runtime.drawCount * 22
  priority += runtime.mentalGain * 1.5
  priority -= cost * 8
  priority -= runtime.staminaCost * 2

  return priority
}

function pickTarget(
  state: ExplorationState,
  sourceInstanceId: string,
  mode: 'exhaust_other' | 'zero_cost_other',
): string | undefined {
  const others = state.hand.filter((card) => card.instanceId !== sourceInstanceId)
  if (others.length === 0) return undefined

  const ranked = [...others].sort((left, right) => {
    const leftRuntime = resolveSkillRuntime(left.definition, left.upgraded)
    const rightRuntime = resolveSkillRuntime(right.definition, right.upgraded)
    if (mode === 'exhaust_other') {
      const leftCurse = isCurseCard(left) ? 1 : 0
      const rightCurse = isCurseCard(right) ? 1 : 0
      if (leftCurse !== rightCurse) return rightCurse - leftCurse
      return leftRuntime.baseScore - rightRuntime.baseScore
    }
    const leftCost = resolvePlayCost(left, leftRuntime, state)
    const rightCost = resolvePlayCost(right, rightRuntime, state)
    if (leftCost !== rightCost) return rightCost - leftCost
    return rightRuntime.baseScore - leftRuntime.baseScore
  })

  return ranked[0]?.instanceId
}

function playOneTurn(state: ExplorationState, random: () => number): ExplorationState {
  let working = state
  const turn = currentTurnNumber(working.remainingTurns)
  let plays = 0

  while (plays < MAX_PLAYS_PER_TURN) {
    if (
      working.yellGauge >= YELL_GAUGE_MAX &&
      !working.centerBurstUsed &&
      working.remainingTurns > 0
    ) {
      const burst = activateCenterBurst(working, random)
      if (burst?.kind === 'played') {
        working = burst.outcome.state
        plays += 1
        continue
      }
    }

    const playable = working.hand
      .filter((card) => !isCurseCard(card))
      .map((card) => {
        const runtime = resolveSkillRuntime(card.definition, card.upgraded)
        const cost = resolvePlayCost(card, runtime, working)
        return { card, runtime, cost }
      })
      .filter((entry) => entry.cost <= working.ap)

    if (playable.length === 0) break

    playable.sort(
      (left, right) =>
        aiPriority(right.card, working, turn) - aiPriority(left.card, working, turn),
    )
    const best = playable[0]!
    let result = playSkillCard(working, best.card.instanceId, random)

    if (result?.kind === 'needs_target') {
      const targetId = pickTarget(working, result.sourceInstanceId, result.mode)
      result = playSkillCard(working, best.card.instanceId, random, {
        targetInstanceId: targetId,
      })
    }

    if (!result || result.kind !== 'played') {
      // needs_target でターゲット無し等は次点へ
      const rest = playable.slice(1)
      let advanced = false
      for (const candidate of rest) {
        let retry = playSkillCard(working, candidate.card.instanceId, random)
        if (retry?.kind === 'needs_target') {
          const targetId = pickTarget(working, retry.sourceInstanceId, retry.mode)
          retry = playSkillCard(working, candidate.card.instanceId, random, {
            targetInstanceId: targetId,
          })
        }
        if (retry?.kind === 'played') {
          working = retry.outcome.state
          plays += 1
          advanced = true
          break
        }
      }
      if (!advanced) break
      continue
    }
    working = result.outcome.state
    plays += 1
  }

  return working
}

function activeSynergyCount(unit: readonly MemberDefinition[]): number {
  return evaluateUnitPassives(unit).filter(
    (synergy) => !synergy.overflow && (synergy.appliedRate ?? 1) > 0 && synergy.bonusMult > 0,
  ).length
}

function runOneLive(
  unit: readonly MemberDefinition[],
  awakeningLv: number,
  tier: DeckTier,
  random: () => number,
  relics: readonly RelicDefinition[] = [],
): SimResult {
  const synergyCount = activeSynergyCount(unit)
  const extraStamina = largePartyExtraStamina(unit.length)
  let state = createSimExploration(unit, awakeningLv, tier, random, relics)
  state = startLive(state, random)

  for (let turn = 0; turn < BALANCE_CONFIG.turn.TOTAL_TURNS; turn += 1) {
    if (state.remainingTurns <= 0) break
    state = playOneTurn(state, random)
    const ended = endTurn(state, random)
    state = ended.state
  }

  return {
    score: state.score,
    synergyCount,
    extraStamina,
  }
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) return (sorted[mid - 1]! + sorted[mid]!) / 2
  return sorted[mid]!
}

function pad(text: string, width: number): string {
  const s = String(text)
  if (s.length >= width) return s
  return s + ' '.repeat(width - s.length)
}

function printTable(
  rows: Array<Record<string, string | number>>,
  columns: string[],
  widths: Record<string, number>,
): void {
  console.log(columns.map((col) => pad(col, widths[col] ?? 12)).join(' | '))
  console.log(columns.map((col) => '-'.repeat(widths[col] ?? 12)).join('-+-'))
  for (const row of rows) {
    console.log(columns.map((col) => pad(String(row[col] ?? ''), widths[col] ?? 12)).join(' | '))
  }
}

function runPattern(pattern: PatternDef): PatternStats {
  const scores: number[] = []
  const synergies: number[] = []
  const extras: number[] = []

  for (let i = 0; i < SIMS_PER_PATTERN; i += 1) {
    const unit = pattern.pickUnit(Math.random)
    const result = runOneLive(unit, pattern.awakeningLv, 'mid', Math.random)
    scores.push(result.score)
    synergies.push(result.synergyCount)
    extras.push(result.extraStamina)
  }

  return {
    label: pattern.label,
    avgSynergy: mean(synergies),
    mean: mean(scores),
    median: median(scores),
    min: Math.min(...scores),
    max: Math.max(...scores),
    vs5MeanPct: 0,
    vs5MedianPct: 0,
    avgExtraStamina: mean(extras),
    scores,
  }
}

/** 階層目標キャリブレーション用の3段階シナリオ */
function runTargetScenarios(): void {
  const earlyTarget = baseTargetScoreForFloor(FLOOR_EARLY)
  const midTarget = baseTargetScoreForFloor(FLOOR_MID)
  const lateBase = baseTargetScoreForFloor(FLOOR_LATE)
  const lateTarget = Math.floor(lateBase * BALANCE_CONFIG.floor.BOSS_TARGET_RATE)
  const ssRate = BALANCE_CONFIG.overkill.ranks.SS.minPercent

  const scenarios: Array<{
    label: string
    target: number
    run: () => number
  }> = [
    {
      label: `序盤F${FLOOR_EARLY}通常（1〜4人・無覚醒・初期デッキ）`,
      target: earlyTarget,
      run: () => {
        const size = 1 + Math.floor(Math.random() * 4)
        const unit = pickUniqueMembers(members, size, Math.random)
        return runOneLive(unit, 0, 'early', Math.random).score
      },
    },
    {
      label: `中盤F${FLOOR_MID}通常（5人・無覚醒・中盤デッキ）`,
      target: midTarget,
      run: () => {
        const unit = pickUniqueMembers(members, 5, Math.random)
        return runOneLive(unit, 0, 'mid', Math.random).score
      },
    },
    {
      label: `終盤F${FLOOR_LATE}ボス（5人・覚醒1・強化+レリック2）`,
      target: lateTarget,
      run: () => {
        const unit = pickUniqueMembers(members, 5, Math.random)
        const relics = pickRelics(2, Math.random)
        return runOneLive(unit, 1, 'late', Math.random, relics).score
      },
    },
  ]

  console.log('')
  console.log('■ 3. 階層目標キャリブレーション（各300回）')
  console.log(
    `目標値: F1通常=${earlyTarget} / F5通常=${midTarget} / F9ボス=${lateTarget}（基礎${lateBase}×${BALANCE_CONFIG.floor.BOSS_TARGET_RATE}）`,
  )

  const rows = scenarios.map((scenario) => {
    const scores: number[] = []
    for (let i = 0; i < SIMS_PER_PATTERN; i += 1) scores.push(scenario.run())
    const clear =
      (scores.filter((score) => score >= scenario.target).length / scores.length) * 100
    const ss =
      (scores.filter((score) => calcScorePercent(score, scenario.target) >= ssRate).length /
        scores.length) *
      100
    return {
      シナリオ: scenario.label,
      目標: String(scenario.target),
      平均: mean(scores).toFixed(0),
      中央値: median(scores).toFixed(0),
      '達成率(%)': clear.toFixed(1),
      'SS率(%)': ss.toFixed(1),
    }
  })

  printTable(rows, ['シナリオ', '目標', '平均', '中央値', '達成率(%)', 'SS率(%)'], {
    シナリオ: 42,
    目標: 8,
    平均: 8,
    中央値: 8,
    '達成率(%)': 10,
    'SS率(%)': 10,
  })
}

function main(): void {
  console.log('='.repeat(88))
  console.log('フェーズ4 編成人数別バランスシミュレーション（調整後）')
  console.log(`各パターン ${SIMS_PER_PATTERN} 回 / 合計 ${PATTERNS.length * SIMS_PER_PATTERN} ライブ`)
  console.log('='.repeat(88))
  console.log('')

  const started = Date.now()
  const stats = PATTERNS.map((pattern, index) => {
    process.stdout.write(`[${index + 1}/${PATTERNS.length}] ${pattern.label} ... `)
    const result = runPattern(pattern)
    console.log(
      `完了（平均 ${result.mean.toFixed(0)} / 中央値 ${result.median.toFixed(0)}）`,
    )
    return result
  })

  const baseline5 = stats.find((row) => row.label.startsWith('5人'))
  const baselineMean = baseline5?.mean ?? 1
  const baselineMedian = baseline5?.median ?? 1
  for (const row of stats) {
    row.vs5MeanPct = (row.mean / Math.max(1, baselineMean)) * 100
    row.vs5MedianPct = (row.median / Math.max(1, baselineMedian)) * 100
  }

  console.log('')
  console.log('■ 1. 編成人数別スコア比較表')
  printTable(
    stats.map((row) => ({
      編成パターン: row.label,
      '発動シナジー数(平均)': row.avgSynergy.toFixed(2),
      平均スコア: row.mean.toFixed(1),
      中央値: row.median.toFixed(1),
      最小: String(row.min),
      最大: String(row.max),
      '5人比_平均(%)': row.vs5MeanPct.toFixed(1),
      '5人比_中央値(%)': row.vs5MedianPct.toFixed(1),
      追加スタミナ: row.avgExtraStamina.toFixed(1),
    })),
    [
      '編成パターン',
      '発動シナジー数(平均)',
      '平均スコア',
      '中央値',
      '最小',
      '最大',
      '5人比_平均(%)',
      '5人比_中央値(%)',
      '追加スタミナ',
    ],
    {
      編成パターン: 22,
      '発動シナジー数(平均)': 18,
      平均スコア: 10,
      中央値: 10,
      最小: 8,
      最大: 8,
      '5人比_平均(%)': 12,
      '5人比_中央値(%)': 14,
      追加スタミナ: 10,
    },
  )

  const earlyTarget = baseTargetScoreForFloor(FLOOR_EARLY)
  const midTarget = baseTargetScoreForFloor(FLOOR_MID)
  const lateTarget = Math.floor(
    baseTargetScoreForFloor(FLOOR_LATE) * BALANCE_CONFIG.floor.BOSS_TARGET_RATE,
  )
  const ssRate = BALANCE_CONFIG.overkill.ranks.SS.minPercent

  const clearRate = (scores: readonly number[], target: number) =>
    (scores.filter((score) => score >= target).length / Math.max(1, scores.length)) * 100
  const ssOverkillRate = (scores: readonly number[], target: number) =>
    (scores.filter((score) => calcScorePercent(score, target) >= ssRate).length /
      Math.max(1, scores.length)) *
    100

  console.log('')
  console.log('■ 2. 現行の階層目標スコアとの照合表（中盤デッキ・各編成）')
  console.log(
    `目標: 序盤(F${FLOOR_EARLY})=${earlyTarget} / 中盤(F${FLOOR_MID})=${midTarget} / 終盤ボス(F${FLOOR_LATE})=${lateTarget}  ※SS=${ssRate}%以上`,
  )
  printTable(
    stats.map((row) => ({
      編成パターン: row.label,
      '序盤達成率(%)': clearRate(row.scores, earlyTarget).toFixed(1),
      '序盤SS率(%)': ssOverkillRate(row.scores, earlyTarget).toFixed(1),
      '中盤達成率(%)': clearRate(row.scores, midTarget).toFixed(1),
      '中盤SS率(%)': ssOverkillRate(row.scores, midTarget).toFixed(1),
      '終盤達成率(%)': clearRate(row.scores, lateTarget).toFixed(1),
      '終盤SS率(%)': ssOverkillRate(row.scores, lateTarget).toFixed(1),
    })),
    [
      '編成パターン',
      '序盤達成率(%)',
      '序盤SS率(%)',
      '中盤達成率(%)',
      '中盤SS率(%)',
      '終盤達成率(%)',
      '終盤SS率(%)',
    ],
    {
      編成パターン: 22,
      '序盤達成率(%)': 12,
      '序盤SS率(%)': 12,
      '中盤達成率(%)': 12,
      '中盤SS率(%)': 12,
      '終盤達成率(%)': 12,
      '終盤SS率(%)': 12,
    },
  )

  runTargetScenarios()

  console.log('')
  console.log(`所要時間: ${((Date.now() - started) / 1000).toFixed(1)} 秒`)
}

main()
