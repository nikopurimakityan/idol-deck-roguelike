import { useEffect } from 'react'
import {
  displayCardName,
  resolveSkillRuntime,
  resolveUpgradedDefinition,
  type SkillRuntime,
} from '../logic/effectHelpers.ts'
import type { SkillCardDefinition, SkillCardInstance } from '../types/game.ts'
import { tagLabel } from './tagLabels.ts'
import {
  buildSkillKeywordNotes,
  buildSkillSummaryLines,
  CATEGORY_GRADIENT,
  CATEGORY_LABEL,
} from './UnifiedSkillCard.tsx'

type SkillCardLike = SkillCardDefinition | SkillCardInstance

export type SkillDetailMode = 'view' | 'upgrade' | 'delete'

interface SkillDetailModalProps {
  card: SkillCardLike
  onClose: () => void
  /** view / upgrade / delete。未指定は view */
  mode?: SkillDetailMode
  /** 確認ボタン文言。未指定なら確認ボタンを出さない（閲覧のみ） */
  confirmLabel?: string
  onConfirm?: () => void
  cancelLabel?: string
}

function asParts(card: SkillCardLike): {
  definition: SkillCardDefinition
  upgraded?: boolean
} {
  if ('definition' in card) return card
  return { definition: card, upgraded: false }
}

interface CompareRow {
  label: string
  before: string
  after: string
  changed: boolean
}

function runtimeField(
  runtime: SkillRuntime,
  key: keyof Pick<
    SkillRuntime,
    'cost' | 'baseScore' | 'voltageGain' | 'focusGain' | 'drawCount' | 'apGain' | 'mentalGain' | 'staminaCost'
  >,
): number {
  return runtime[key]
}

function buildCompareRows(definition: SkillCardDefinition): CompareRow[] {
  const before = resolveSkillRuntime(definition, false)
  const after = resolveSkillRuntime(definition, true)
  const keys: Array<{
    key: Parameters<typeof runtimeField>[1]
    label: string
  }> = [
    { key: 'cost', label: 'コスト' },
    { key: 'baseScore', label: '基礎点' },
    { key: 'voltageGain', label: 'Volt' },
    { key: 'focusGain', label: '輝き' },
    { key: 'drawCount', label: 'ドロー' },
    { key: 'apGain', label: 'AP' },
    { key: 'mentalGain', label: 'メンタル' },
    { key: 'staminaCost', label: 'スタミナ消費' },
  ]

  const rows: CompareRow[] = []
  for (const item of keys) {
    const b = runtimeField(before, item.key)
    const a = runtimeField(after, item.key)
    if (b === 0 && a === 0) continue
    rows.push({
      label: item.label,
      before: String(b),
      after: String(a),
      changed: b !== a,
    })
  }

  if (rows.length === 0) {
    const beforeSummary = buildSkillSummaryLines(definition, false, 3).join(' / ') || '—'
    const afterSummary = buildSkillSummaryLines(definition, true, 3).join(' / ') || '—'
    rows.push({
      label: '効果サマリ',
      before: beforeSummary,
      after: afterSummary,
      changed: beforeSummary !== afterSummary,
    })
  }
  return rows
}

/** 強化前後の差分を短い行にまとめる（参考表示用） */
function buildUpgradeDiffLines(definition: SkillCardDefinition): string[] {
  return buildCompareRows(definition)
    .filter((row) => row.changed)
    .slice(0, 2)
    .map((row) => `${row.label} ${row.before} → ${row.after}`)
}

/** スキルカード詳細ポップアップ（獲得・強化・削除確認に再利用） */
export function SkillDetailModal({
  card,
  onClose,
  mode = 'view',
  confirmLabel,
  onConfirm,
  cancelLabel,
}: SkillDetailModalProps) {
  const { definition, upgraded } = asParts(card)
  const costumeId = 'definition' in card ? card.costumeId : undefined
  const runtime = resolveSkillRuntime(definition, upgraded)
  const notes = buildSkillKeywordNotes(definition, upgraded, costumeId)
  const rarity = definition.rarity ?? 'N'
  const showConfirm = Boolean(confirmLabel && onConfirm)
  const isUpgrade = mode === 'upgrade' && !upgraded
  const isDelete = mode === 'delete'
  const compareRows = isUpgrade ? buildCompareRows(definition) : []
  const afterDefinition = isUpgrade ? resolveUpgradedDefinition(definition, true) : null
  const upgradeDiff =
    !isUpgrade && !upgraded && mode === 'view' ? buildUpgradeDiffLines(definition) : []

  const resolvedCancel =
    cancelLabel ??
    (isUpgrade || isDelete ? '戻る（見比べる）' : showConfirm ? '戻る（見比べる）' : '閉じる')

  const confirmClass = isDelete
    ? 'bg-rose-500 text-white'
    : isUpgrade
      ? 'bg-emerald-400 text-slate-950'
      : 'bg-amber-300 text-slate-950'

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-detail-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[min(92dvh,40rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-slate-950 shadow-2xl ring-1 ring-white/20"
        onClick={(event) => event.stopPropagation()}
      >
        <header
          className={[
            'relative shrink-0 bg-gradient-to-br px-4 pb-3 pt-4 text-white',
            CATEGORY_GRADIENT[definition.category],
          ].join(' ')}
        >
          <div className="absolute inset-0 bg-black/20" />
          <div className="relative flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-950/80 text-base font-black ring-1 ring-white/30">
              {runtime.cost}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-white/85">
                {CATEGORY_LABEL[definition.category]} · {rarity} · {tagLabel(definition.attribute)}
                {isUpgrade ? ' · 強化確認' : isDelete ? ' · 削除確認' : ''}
              </p>
              <h2 id="skill-detail-title" className="mt-0.5 text-lg font-black leading-tight">
                {displayCardName(definition, upgraded)}
              </h2>
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {isUpgrade && afterDefinition ? (
            <>
              <section className="rounded-xl bg-slate-900/80 px-3 py-2 ring-1 ring-emerald-400/30">
                <p className="mb-2 text-[11px] font-bold text-emerald-200">現在 → 強化後 (+)</p>
                <ul className="space-y-1.5">
                  {compareRows.map((row) => (
                    <li
                      key={row.label}
                      className="flex items-baseline justify-between gap-2 text-sm"
                    >
                      <span className="shrink-0 text-xs font-bold text-slate-400">{row.label}</span>
                      <span className="min-w-0 text-right font-bold tabular-nums">
                        <span className="text-slate-300">{row.before}</span>
                        <span className="mx-1 text-slate-500">→</span>
                        <span
                          className={
                            row.changed
                              ? 'rounded bg-emerald-400/20 px-1 text-emerald-200'
                              : 'text-slate-200'
                          }
                        >
                          {row.after}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-slate-900/70 px-2.5 py-2 ring-1 ring-white/10">
                  <p className="mb-1 text-[10px] font-bold text-slate-400">現在</p>
                  <p className="text-xs leading-relaxed text-slate-200">{definition.description}</p>
                </div>
                <div className="rounded-xl bg-emerald-950/50 px-2.5 py-2 ring-1 ring-emerald-400/30">
                  <p className="mb-1 text-[10px] font-bold text-emerald-200">強化後 (+)</p>
                  <p className="text-xs leading-relaxed text-emerald-50">
                    {afterDefinition.description || definition.description}
                  </p>
                  <p className="mt-1 text-[10px] font-bold text-amber-200">
                    {displayCardName(definition, true)}
                  </p>
                </div>
              </section>
            </>
          ) : (
            <section>
              <p className="mb-1 text-[11px] font-bold text-slate-400">効果</p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {definition.description}
              </p>
            </section>
          )}

          {notes.length > 0 && (
            <section className="rounded-xl bg-slate-900/80 px-3 py-2 ring-1 ring-cyan-400/20">
              <p className="mb-1 text-[11px] font-bold text-cyan-200">キーワード解説</p>
              <ul className="space-y-1">
                {notes.map((note) => (
                  <li key={note} className="text-xs leading-relaxed text-slate-300">
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {upgradeDiff.length > 0 && (
            <section className="rounded-xl bg-emerald-950/40 px-3 py-2 ring-1 ring-emerald-400/25">
              <p className="mb-1 text-[11px] font-bold text-emerald-200">強化後(+) 参考</p>
              <p className="text-xs text-emerald-100">{upgradeDiff.join(' / ')}</p>
            </section>
          )}

          {isDelete && (
            <p className="rounded-xl bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200 ring-1 ring-rose-400/30">
              このカードをデッキから削除します。取り消せません。
            </p>
          )}
        </div>

        <footer className="flex shrink-0 gap-2 border-t border-white/10 px-3 py-3">
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl bg-slate-800 text-sm font-bold text-slate-100"
            onClick={onClose}
          >
            {showConfirm ? resolvedCancel : '閉じる'}
          </button>
          {showConfirm && (
            <button
              type="button"
              className={`min-h-11 flex-[1.2] rounded-xl text-sm font-black ${confirmClass}`}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
