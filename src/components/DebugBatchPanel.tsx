import { useMemo, useState } from 'react'
import { SCHOOLS, type SchoolId } from '../data/schools.ts'
import type {
  BatchAutoPlayConfig,
  BatchSchoolChoice,
} from '../hooks/useBatchAutoPlay.ts'
import {
  endReasonLabel,
  formatBatchLogReport,
} from '../logic/batchAutoPlayReport.ts'

interface DebugBatchPanelProps {
  batch: BatchAutoPlayConfig
  defaultPartySize: 1 | 2 | 3 | 4
  defaultTourRank: number
  defaultSchoolId: SchoolId
  onStart: (config: {
    total: number
    partySize: 1 | 2 | 3 | 4
    tourRank: number
    schoolChoice: BatchSchoolChoice
  }) => void
  onStop: () => void
}

const COUNT_PRESETS = [10, 50, 100] as const
const PARTY_PRESETS: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4]

function schoolChoiceLabel(choice: BatchSchoolChoice): string {
  if (choice === 'random_all') return '全学校ランダム'
  return SCHOOLS.find((school) => school.id === choice)?.shortLabel ?? choice
}

/** DEV: 回数指定の連続フルラン操作＋診断レポート */
export function DebugBatchPanel({
  batch,
  defaultPartySize,
  defaultTourRank,
  defaultSchoolId,
  onStart,
  onStop,
}: DebugBatchPanelProps) {
  const [countInput, setCountInput] = useState('10')
  const [partySize, setPartySize] = useState<1 | 2 | 3 | 4>(defaultPartySize)
  const [tourRank, setTourRank] = useState(String(defaultTourRank))
  const [schoolChoice, setSchoolChoice] = useState<BatchSchoolChoice>(defaultSchoolId)
  const [copied, setCopied] = useState(false)
  const [showAllLogs, setShowAllLogs] = useState(true)

  const reportText = useMemo(
    () =>
      formatBatchLogReport({
        partySize: batch.partySize,
        tourRank: batch.tourRank,
        plannedTotal: batch.total,
        schoolMode: batch.schoolChoice,
        logs: batch.logs,
        active: batch.active,
        endReason: batch.endReason,
        abortedByLoop: batch.abortedByLoop,
        abortedByError: batch.abortedByError,
      }),
    [batch],
  )

  const clearRate =
    batch.clears + batch.fails > 0
      ? `${((batch.clears / (batch.clears + batch.fails)) * 100).toFixed(1)}%`
      : '-'

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="space-y-1 border-t border-white/10 pt-2">
      <p className="font-bold text-slate-300">連続オートプレイ</p>
      <div className="flex flex-wrap items-center gap-1">
        <label className="text-[10px] text-slate-400">回数</label>
        <input
          type="number"
          min={1}
          max={500}
          disabled={batch.active}
          value={countInput}
          onChange={(event) => setCountInput(event.target.value)}
          className="w-14 rounded-lg bg-slate-900 px-2 py-1 ring-1 ring-white/15 disabled:opacity-40"
        />
        {COUNT_PRESETS.map((count) => (
          <button
            key={count}
            type="button"
            disabled={batch.active}
            className="rounded-lg bg-slate-800 px-2 py-1 font-bold disabled:opacity-40"
            onClick={() => setCountInput(String(count))}
          >
            {count}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[10px] text-slate-400">人数</span>
        {PARTY_PRESETS.map((size) => (
          <button
            key={size}
            type="button"
            disabled={batch.active}
            className={[
              'rounded-lg px-2 py-1 font-bold ring-1 ring-white/10 disabled:opacity-40',
              partySize === size ? 'bg-emerald-700 text-emerald-50' : 'bg-slate-800',
            ].join(' ')}
            onClick={() => setPartySize(size)}
          >
            {size}人
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <label className="text-[10px] text-slate-400">Rank</label>
        <input
          type="number"
          min={0}
          max={10}
          disabled={batch.active}
          value={tourRank}
          onChange={(event) => setTourRank(event.target.value)}
          className="w-14 rounded-lg bg-slate-900 px-2 py-1 ring-1 ring-white/15 disabled:opacity-40"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <label className="text-[10px] text-slate-400" htmlFor="batch-school">
          学校
        </label>
        <select
          id="batch-school"
          disabled={batch.active}
          value={schoolChoice}
          onChange={(event) =>
            setSchoolChoice(event.target.value as BatchSchoolChoice)
          }
          className="max-w-[11rem] rounded-lg bg-slate-900 px-2 py-1 text-[10px] ring-1 ring-white/15 disabled:opacity-40"
        >
          <option value="random_all">全学校ランダム（オールスター含む）</option>
          {SCHOOLS.map((school) => (
            <option key={school.id} value={school.id}>
              {school.shortLabel}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-1">
        {!batch.active ? (
          <button
            type="button"
            className="rounded-lg bg-emerald-600 px-2 py-1 font-black text-slate-950"
            onClick={() => {
              const total = Math.max(1, Math.min(500, Math.floor(Number(countInput) || 10)))
              const rank = Math.max(0, Math.min(10, Math.floor(Number(tourRank) || 0)))
              onStart({
                total,
                partySize,
                tourRank: rank,
                schoolChoice,
              })
            }}
          >
            連続スタート
          </button>
        ) : (
          <button
            type="button"
            className="rounded-lg bg-rose-600 px-2 py-1 font-black text-white"
            onClick={onStop}
          >
            連続停止
          </button>
        )}
      </div>

      {(batch.active || batch.logs.length > 0) && (
        <div className="space-y-1 rounded-xl bg-slate-900/80 p-2 ring-1 ring-emerald-400/20">
          <p className="text-[10px] font-bold text-emerald-200">
            進捗 {batch.done}/{batch.total || '-'}　
            {batch.active ? '実行中…' : endReasonLabel(batch.endReason)}
          </p>
          <p className="text-[10px] text-slate-200">
            完走 {batch.clears} / 敗北 {batch.fails}　完走率 {clearRate}
          </p>
          <p className="text-[10px] text-slate-300">
            敗因: スコア不足 {batch.defeatScore} / スタミナ切れ {batch.defeatStamina} /
            メンタル {batch.defeatMental}
          </p>
          <p className="text-[10px] text-slate-400">
            学校: {schoolChoiceLabel(batch.schoolChoice)}
            {batch.schoolChoice === 'random_all' && batch.active
              ? `（今ラン: ${schoolChoiceLabel(batch.schoolId)}）`
              : ''}
          </p>
          <p className="text-[10px] text-amber-200/90">
            打ち切り: ループ {batch.abortedByLoop} / エラー {batch.abortedByError}
          </p>
          <div className="flex flex-wrap gap-1 pt-1">
            <button
              type="button"
              className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold"
              onClick={() => setShowAllLogs((value) => !value)}
            >
              {showAllLogs ? 'ログを畳む' : 'ログを表示'}
            </button>
            <button
              type="button"
              className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold"
              onClick={() => void copyReport()}
            >
              {copied ? 'コピー済み' : '診断レポートをコピー'}
            </button>
          </div>
          {showAllLogs && (
            <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-2 text-[10px] leading-relaxed text-slate-200">
              {reportText}
            </pre>
          )}
        </div>
      )}

      <p className="text-[10px] text-slate-500">
        学校スタートでフルランを指定回数繰り返します。速度は上の設定を使用。
      </p>
    </section>
  )
}
