import { useMemo, useState } from 'react'
import type { SkillCardInstance } from '../types/game.ts'
import { SkillDetailModal, type SkillDetailMode } from './SkillDetailModal.tsx'
import { UnifiedSkillCard } from './UnifiedSkillCard.tsx'

type PickerFilter = 'all' | 'unique' | 'appeal' | 'support'

interface DeckCardPickerProps {
  cards: readonly SkillCardInstance[]
  /** upgrade: 強化確認 / delete: 削除確認 / select: 汎用選択 */
  mode: 'upgrade' | 'delete' | 'select'
  confirmLabel: string
  /** 強化済など選択不可にする */
  disabled?: boolean
  onConfirm: (instanceId: string) => void
  onCancel?: () => void
  cancelLabel?: string
  /** 一覧の最大高さ */
  maxHeightClass?: string
}

const FILTERS: { id: PickerFilter; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'unique', label: '固有' },
  { id: 'appeal', label: 'アピール' },
  { id: 'support', label: 'バフ・サポート' },
]

function matchesFilter(card: SkillCardInstance, filter: PickerFilter): boolean {
  const def = card.definition
  if (filter === 'all') return true
  if (filter === 'unique') return Boolean(def.memberId)
  if (filter === 'appeal') return def.category === 'appeal'
  return (
    def.category === 'support' ||
    def.category === 'voltage' ||
    def.category === 'focus' ||
    def.category === 'anthem'
  )
}

function sortForMode(
  cards: readonly SkillCardInstance[],
  mode: 'upgrade' | 'delete' | 'select',
): SkillCardInstance[] {
  const list = [...cards]
  if (mode === 'upgrade') {
    list.sort((a, b) => {
      const au = a.upgraded ? 1 : 0
      const bu = b.upgraded ? 1 : 0
      if (au !== bu) return au - bu
      return a.definition.name.localeCompare(b.definition.name, 'ja')
    })
  } else {
    list.sort((a, b) => a.definition.name.localeCompare(b.definition.name, 'ja'))
  }
  return list
}

function isSelectable(
  card: SkillCardInstance,
  mode: 'upgrade' | 'delete' | 'select',
  disabled: boolean,
): boolean {
  if (disabled) return false
  if (mode === 'upgrade') return !card.upgraded && !card.definition.isCurse
  return true
}

/** 部室・ショップ共通のデッキカード選択（一覧＋詳細ポップアップ） */
export function DeckCardPicker({
  cards,
  mode,
  confirmLabel,
  disabled = false,
  onConfirm,
  onCancel,
  cancelLabel = 'キャンセル',
  maxHeightClass = 'max-h-[28rem]',
}: DeckCardPickerProps) {
  const [filter, setFilter] = useState<PickerFilter>('all')
  const [unupgradedOnly, setUnupgradedOnly] = useState(mode === 'upgrade')
  const [detailCard, setDetailCard] = useState<SkillCardInstance | null>(null)

  const sorted = useMemo(() => sortForMode(cards, mode), [cards, mode])

  const visible = useMemo(() => {
    return sorted.filter((card) => {
      if (!matchesFilter(card, filter)) return false
      if (mode === 'upgrade' && unupgradedOnly && card.upgraded) return false
      return true
    })
  }, [sorted, filter, mode, unupgradedOnly])

  const selectableCount = visible.filter((card) => isSelectable(card, mode, disabled)).length
  const detailMode: SkillDetailMode =
    mode === 'upgrade' ? 'upgrade' : mode === 'delete' ? 'delete' : 'view'
  const canConfirmDetail = detailCard
    ? isSelectable(detailCard, mode, disabled)
    : false

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={[
              'rounded-full px-2.5 py-1 text-[10px] font-bold ring-1',
              filter === item.id
                ? 'bg-white text-slate-950 ring-white'
                : 'bg-slate-800 text-slate-200 ring-white/10',
            ].join(' ')}
          >
            {item.label}
          </button>
        ))}
        {mode === 'upgrade' && (
          <button
            type="button"
            onClick={() => setUnupgradedOnly((value) => !value)}
            className={[
              'rounded-full px-2.5 py-1 text-[10px] font-bold ring-1',
              unupgradedOnly
                ? 'bg-emerald-300 text-slate-950 ring-emerald-100'
                : 'bg-slate-800 text-slate-200 ring-white/10',
            ].join(' ')}
          >
            未強化のみ
          </button>
        )}
        <p className="ml-auto text-[10px] tabular-nums text-slate-400">
          {selectableCount}/{visible.length}枚
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl bg-slate-900 px-3 py-4 text-center text-sm text-slate-400">
          該当するカードがありません
        </p>
      ) : (
        <ul
          className={[
            'grid grid-cols-3 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-4',
            maxHeightClass,
          ].join(' ')}
        >
          {visible.map((card) => {
            const selectable = isSelectable(card, mode, disabled)
            const upgradedBadge = Boolean(card.upgraded)
            return (
              <li key={card.instanceId} className="relative">
                <div className={['flex justify-center', selectable ? '' : 'opacity-45'].join(' ')}>
                  <UnifiedSkillCard
                    card={card}
                    variant="hand"
                    dimmed={!selectable}
                    onClick={() => {
                      // 強化済は強化モードでは選択不可（タップ無効）
                      if (mode === 'upgrade' && upgradedBadge) return
                      setDetailCard(card)
                    }}
                  />
                </div>
                {upgradedBadge && (
                  <span className="pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2 rounded bg-emerald-400 px-1.5 py-0.5 text-[8px] font-black text-slate-950 shadow">
                    強化済
                  </span>
                )}
                {!selectable && !upgradedBadge && disabled && (
                  <span className="pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2 rounded bg-slate-700 px-1.5 py-0.5 text-[8px] font-black text-slate-200">
                    不可
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {onCancel && (
        <button
          type="button"
          className="min-h-10 w-full rounded-xl bg-slate-800 text-sm font-bold"
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
      )}

      {detailCard && (
        <SkillDetailModal
          card={detailCard}
          mode={detailMode}
          confirmLabel={canConfirmDetail ? confirmLabel : undefined}
          cancelLabel="戻る（見比べる）"
          onClose={() => setDetailCard(null)}
          onConfirm={
            canConfirmDetail
              ? () => {
                  const instanceId = detailCard.instanceId
                  setDetailCard(null)
                  onConfirm(instanceId)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
