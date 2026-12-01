/**
 * 実機ロジック直結フルラン通し検証
 * 実行: npx tsx scripts/simulateFullRun.ts
 *
 * ※ balanceConfig は変更しない診断専用
 */

import {
  aggregateFloors,
  aggregatePattern,
  simulateFullRun,
  type PatternReport,
  type SimPattern,
} from '../src/logic/fullRunSimulator.ts'

const RUNS_PER_PATTERN = 100

const PATTERNS: SimPattern[] = [
  { id: 'r0_p1', label: 'Rank 0 / 1人スタート', tourRank: 0, partySize: 1 },
  { id: 'r0_p2', label: 'Rank 0 / 2人スタート', tourRank: 0, partySize: 2 },
  { id: 'r0_p3', label: 'Rank 0 / 3人スタート', tourRank: 0, partySize: 3 },
  { id: 'r0_p4', label: 'Rank 0 / 4人スタート', tourRank: 0, partySize: 4 },
  { id: 'r5_p3', label: 'Rank 5 / 3人スタート', tourRank: 5, partySize: 3 },
  { id: 'r10_p3', label: 'Rank 10 / 3人スタート', tourRank: 10, partySize: 3 },
]

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function num(value: number, digits = 1): string {
  return value.toFixed(digits)
}

function printPatternTable(reports: PatternReport[]): void {
  console.log('\n=== 1. パターン別 完走率・到達・敗因 ===')
  console.log(
    [
      'パターン'.padEnd(28),
      '完走率'.padStart(8),
      '平均到達'.padStart(8),
      'スコア不足'.padStart(10),
      'スタミナ切れ'.padStart(12),
      'メンタル'.padStart(8),
    ].join(' | '),
  )
  console.log('-'.repeat(90))
  for (const report of reports) {
    console.log(
      [
        report.pattern.label.padEnd(28),
        pct(report.clearRate).padStart(8),
        `B${num(report.avgDepth)}F`.padStart(8),
        String(report.defeatScore).padStart(10),
        String(report.defeatStamina).padStart(12),
        String(report.defeatMental).padStart(8),
      ].join(' | '),
    )
  }
}

function main(): void {
  console.log('フルラン通し検証を開始します…')
  console.log(`各パターン ${RUNS_PER_PATTERN} ラン × ${PATTERNS.length} = ${RUNS_PER_PATTERN * PATTERNS.length} ラン`)

  const reports: PatternReport[] = []
  const rank0Results = []

  for (const pattern of PATTERNS) {
    process.stdout.write(`\n▶ ${pattern.label} … `)
    const results = []
    for (let i = 0; i < RUNS_PER_PATTERN; i += 1) {
      const seed = pattern.tourRank * 100_000 + pattern.partySize * 10_000 + i * 97 + 13
      results.push(simulateFullRun(pattern, seed))
    }
    const report = aggregatePattern(pattern, results)
    reports.push(report)
    if (pattern.tourRank === 0) rank0Results.push(...results)
    console.log(
      `完走 ${pct(report.clearRate)} / 平均到達 B${num(report.avgDepth)}F`,
    )
  }

  printPatternTable(reports)

  console.log('\n=== 2. Rank 0 全体の階層別診断（B1F〜B9F） ===')
  const floors = aggregateFloors(rank0Results).filter((item) => item.floor >= 1 && item.floor <= 9)
  console.log(
    [
      '階層'.padStart(6),
      '突破率'.padStart(8),
      '平均スコア'.padStart(10),
      '平均目標'.padStart(10),
      'SS率'.padStart(8),
      '平均残STA'.padStart(10),
      'n'.padStart(6),
    ].join(' | '),
  )
  console.log('-'.repeat(78))
  for (const floor of floors) {
    console.log(
      [
        `B${floor.floor}F`.padStart(6),
        pct(floor.clearRate).padStart(8),
        num(floor.avgScore, 0).padStart(10),
        num(floor.avgTarget, 0).padStart(10),
        pct(floor.ssRate).padStart(8),
        num(floor.avgStamina, 1).padStart(10),
        String(floor.samples).padStart(6),
      ].join(' | '),
    )
  }

  console.log('\n診断完了')
}

main()
