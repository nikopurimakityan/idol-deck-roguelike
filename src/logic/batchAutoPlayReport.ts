import type {
  BatchEndReason,
  BatchRunLogEntry,
} from './batchAutoPlayLog.ts'

const END_REASON_LABEL: Record<BatchEndReason, string> = {
  idle: '未実行',
  running: '実行中',
  planned: '予定回数達成',
  manual: '手動停止',
  loop_guard: '安全上限停止（ループ検知）',
  error: 'エラー停止',
}

function avg(values: number[]): string {
  if (values.length === 0) return '-'
  const total = values.reduce((sum, value) => sum + value, 0)
  return (total / values.length).toFixed(1)
}

function rateText(clears: number, total: number): string {
  if (total <= 0) return '-'
  return `${((clears / total) * 100).toFixed(1)}%`
}

function countByFloor(logs: readonly BatchRunLogEntry[]): string {
  const defeats = logs.filter((item) => item.outcome === 'defeat')
  if (defeats.length === 0) return '（敗北なし）'
  const map = new Map<number, number>()
  for (const item of defeats) {
    map.set(item.floor, (map.get(item.floor) ?? 0) + 1)
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([floor, count]) => `B${floor}F: ${count}`)
    .join(' / ')
}

function resourceAverages(
  logs: readonly BatchRunLogEntry[],
  outcome: 'clear' | 'defeat',
): string {
  const rows = logs.filter((item) => item.outcome === outcome)
  if (rows.length === 0) return `${outcome === 'clear' ? '完走' : '敗北'}: データなし`
  const label = outcome === 'clear' ? '完走' : '敗北'
  return [
    `${label}(n=${rows.length})`,
    `人数${avg(rows.map((item) => item.partySize))}`,
    `デッキ${avg(rows.map((item) => item.deckCount))}`,
    `強化${avg(rows.map((item) => item.upgradeCount))}`,
    `衣装${avg(rows.map((item) => item.costumeCount))}`,
    `残♥${avg(rows.map((item) => item.tokimeki))}`,
    outcome === 'defeat'
      ? `敗北戦余剰AP${avg(rows.map((item) => item.surplusApLastLive))}`
      : `最終ライブ余剰AP${avg(rows.map((item) => item.surplusApLastLive))}`,
  ].join(' / ')
}

function schoolClearRates(logs: readonly BatchRunLogEntry[]): string {
  const bySchool = new Map<string, { clears: number; total: number }>()
  for (const item of logs) {
    if (item.outcome === 'abort') continue
    const key = item.schoolName || item.schoolId || '-'
    const slot = bySchool.get(key) ?? { clears: 0, total: 0 }
    slot.total += 1
    if (item.outcome === 'clear') slot.clears += 1
    bySchool.set(key, slot)
  }
  if (bySchool.size === 0) return '（データなし）'
  return [...bySchool.entries()]
    .map(([name, slot]) => ({
      name,
      total: slot.total,
      rate: slot.clears / slot.total,
      text: `${name} ${rateText(slot.clears, slot.total)}(${slot.total})`,
    }))
    .sort((a, b) => b.rate - a.rate || b.total - a.total)
    .map((item) => item.text)
    .join(' / ')
}

function themeDefeatCounts(logs: readonly BatchRunLogEntry[]): string {
  const map = new Map<string, number>()
  for (const item of logs) {
    if (item.outcome !== 'defeat') continue
    const key = item.songThemeName || '-'
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  if (map.size === 0) return '（敗北ライブなし）'
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name}:${count}`)
    .join(' / ')
}

function blessingClearRates(logs: readonly BatchRunLogEntry[]): string {
  const byBlessing = new Map<string, { clears: number; total: number }>()
  for (const item of logs) {
    if (item.outcome === 'abort') continue
    const key = item.blessingName || '-'
    const slot = byBlessing.get(key) ?? { clears: 0, total: 0 }
    slot.total += 1
    if (item.outcome === 'clear') slot.clears += 1
    byBlessing.set(key, slot)
  }
  const ranked = [...byBlessing.entries()]
    .filter(([, slot]) => slot.total > 0)
    .map(([name, slot]) => ({
      name,
      total: slot.total,
      rate: slot.clears / slot.total,
      text: `${name} ${rateText(slot.clears, slot.total)}(${slot.total})`,
    }))
    .sort((a, b) => b.rate - a.rate || b.total - a.total)
  if (ranked.length === 0) return '（データなし）'
  const top = ranked.slice(0, 3).map((item) => item.text)
  const bottom = [...ranked].reverse().slice(0, 3).map((item) => item.text)
  return `上位: ${top.join(' / ')} | 下位: ${bottom.join(' / ')}`
}

function worstB1Centers(logs: readonly BatchRunLogEntry[]): string {
  const map = new Map<string, { count: number; attr: string }>()
  for (const item of logs) {
    if (item.outcome !== 'defeat' || item.floor !== 1) continue
    const key = item.startCenterName || '-'
    const slot = map.get(key) ?? { count: 0, attr: item.startCenterAttr || '-' }
    slot.count += 1
    map.set(key, slot)
  }
  const ranked = [...map.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
  if (ranked.length === 0) return '（B1F敗北なし）'
  return ranked
    .map(([name, slot]) => `${name}(${slot.attr})×${slot.count}`)
    .join(' / ')
}

function staminaDefeatEntryAverage(logs: readonly BatchRunLogEntry[]): string {
  const rows = logs.filter(
    (item) => item.outcome === 'defeat' && item.defeatReason === 'stamina',
  )
  if (rows.length === 0) return '（スタミナ切れ敗北なし）'
  return `n=${rows.length} / 平均突入STA ${avg(rows.map((item) => item.entryStaminaLastLive))}`
}

function bossGimmickClearRates(logs: readonly BatchRunLogEntry[]): string {
  const byBoss = new Map<string, { clears: number; total: number }>()
  for (const item of logs) {
    for (const encounter of item.bossEncounters) {
      const key = encounter.bossName || encounter.bossId || '-'
      const slot = byBoss.get(key) ?? { clears: 0, total: 0 }
      slot.total += 1
      if (encounter.cleared) slot.clears += 1
      byBoss.set(key, slot)
    }
  }
  if (byBoss.size === 0) return '（ボス遭遇なし）'
  return [...byBoss.entries()]
    .map(([name, slot]) => ({
      name,
      total: slot.total,
      rate: slot.clears / slot.total,
      text: `${name} ${rateText(slot.clears, slot.total)}(${slot.total})`,
    }))
    .sort((a, b) => b.rate - a.rate || b.total - a.total)
    .map((item) => item.text)
    .join(' / ')
}

function schoolModeLabel(schoolMode: string): string {
  if (schoolMode === 'random_all') return '全学校ランダム（オールスター含む）'
  return schoolMode
}

/** コピー／閲覧用の診断レポート全文 */
export function formatBatchLogReport(input: {
  partySize: number
  tourRank: number
  plannedTotal: number
  schoolMode: string
  logs: readonly BatchRunLogEntry[]
  active: boolean
  endReason: BatchEndReason
  abortedByLoop: number
  abortedByError: number
}): string {
  const total = input.logs.length
  const clears = input.logs.filter((item) => item.outcome === 'clear').length
  const fails = input.logs.filter((item) => item.outcome === 'defeat').length
  const aborts = input.logs.filter((item) => item.outcome === 'abort').length
  const defeatScore = input.logs.filter((item) => item.defeatReason === 'score').length
  const defeatStamina = input.logs.filter((item) => item.defeatReason === 'stamina').length
  const defeatMental = input.logs.filter((item) => item.defeatReason === 'mental').length
  const avgFloor =
    total > 0
      ? (
          input.logs.reduce((sum, item) => sum + item.floor, 0) / total
        ).toFixed(1)
      : '-'

  const lines = [
    '【連続オートプレイ 診断レポート】',
    `設定: Rank ${input.tourRank} / ${input.partySize}人スタート / 予定${input.plannedTotal}回 / 学校:${schoolModeLabel(input.schoolMode)}`,
    `終了理由: ${END_REASON_LABEL[input.endReason]}${input.active ? '（実行中）' : ''}`,
    `打ち切り: ループ検知 ${input.abortedByLoop} / エラー ${input.abortedByError}（各ラン abort=${aborts}）`,
    '',
    '■ 集計',
    `実施 ${total}回 / 完走 ${clears} / 敗北 ${fails} / 打ち切り ${aborts} / 完走率 ${rateText(clears, Math.max(1, clears + fails))}`,
    `平均到達 B${avgFloor}F`,
    `敗因内訳: スコア不足 ${defeatScore} / スタミナ切れ ${defeatStamina} / メンタル ${defeatMental}`,
    `スタミナ切れ敗北の平均突入STA: ${staminaDefeatEntryAverage(input.logs)}`,
    `ボスギミック別突破率: ${bossGimmickClearRates(input.logs)}`,
    `階層別敗北: ${countByFloor(input.logs)}`,
    `リソース平均: ${resourceAverages(input.logs, 'clear')}`,
    `リソース平均: ${resourceAverages(input.logs, 'defeat')}`,
    '',
    '■ 偏り・外れ値',
    `学校別完走率: ${schoolClearRates(input.logs)}`,
    `楽曲テーマ別・敗北ライブ: ${themeDefeatCounts(input.logs)}`,
    `初期祝福別完走率: ${blessingClearRates(input.logs)}`,
    `B1F敗北が多い初期キャラ: ${worstB1Centers(input.logs)}`,
    '',
    '■ 各ラン',
    ...(input.logs.length > 0
      ? input.logs.map((item) => item.line)
      : ['（まだ結果がありません）']),
  ]
  return lines.join('\n')
}

export function endReasonLabel(reason: BatchEndReason): string {
  return END_REASON_LABEL[reason]
}
