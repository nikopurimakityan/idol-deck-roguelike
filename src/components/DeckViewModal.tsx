import { useState } from 'react'
import { findItemById } from '../data/index.ts'
import type { ExplorationState, RelicDefinition, SkillCardInstance } from '../types/game.ts'
import { SkillDetailModal } from './SkillDetailModal.tsx'
import { UnifiedSkillCard } from './UnifiedSkillCard.tsx'

interface DeckViewModalProps {
  state: ExplorationState
  onClose: () => void
}

type TabId = 'draw' | 'discard' | 'exhaust' | 'relics' | 'items'

const TABS: { id: TabId; label: string }[] = [
  { id: 'draw', label: '山札' },
  { id: 'discard', label: '捨て札' },
  { id: 'exhaust', label: '除外' },
  { id: 'relics', label: 'レリック' },
  { id: 'items', label: 'アイテム' },
]

function CardList({
  cards,
  onSelect,
}: {
  cards: readonly SkillCardInstance[]
  onSelect: (card: SkillCardInstance) => void
}) {
  if (cards.length === 0) {
    return <p className="text-sm text-slate-400">なし</p>
  }
  return (
    <ul className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
      {cards.map((card) => (
        <li key={card.instanceId}>
          <UnifiedSkillCard
            card={card}
            variant="pick"
            className="min-h-[9.5rem]"
            onClick={() => onSelect(card)}
          />
        </li>
      ))}
    </ul>
  )
}

function RelicList({ relics }: { relics: readonly RelicDefinition[] }) {
  if (relics.length === 0) {
    return <p className="text-sm text-slate-400">所持レリックなし</p>
  }
  return (
    <ul className="max-h-72 space-y-2 overflow-y-auto">
      {relics.map((relic) => {
        const boss = (relic.tier ?? 'normal') === 'boss'
        return (
          <li
            key={relic.id}
            className={[
              'rounded-lg p-2 ring-1',
              boss
                ? 'bg-gradient-to-r from-amber-950/80 to-violet-950/80 ring-amber-300/50'
                : 'bg-slate-900 ring-white/10',
            ].join(' ')}
          >
            <div className="flex items-center gap-2">
              <p className={boss ? 'font-bold text-amber-100' : 'font-bold text-amber-200'}>
                {relic.name}
              </p>
              {boss && (
                <span className="rounded bg-amber-400/30 px-1.5 py-0.5 text-[10px] font-black text-amber-50">
                  BOSS
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300">{relic.description}</p>
          </li>
        )
      })}
    </ul>
  )
}

function ItemList({ itemIds }: { itemIds: readonly string[] }) {
  if (itemIds.length === 0) {
    return <p className="text-sm text-slate-400">所持アイテムなし</p>
  }
  return (
    <ul className="max-h-72 space-y-2 overflow-y-auto">
      {itemIds.map((id, index) => {
        const item = findItemById(id)
        return (
          <li key={`${id}-${index}`} className="rounded-lg bg-slate-900 p-2">
            <p className="font-bold text-sky-200">{item?.name ?? id}</p>
            <p className="text-xs text-slate-300">{item?.description ?? ''}</p>
          </li>
        )
      })}
    </ul>
  )
}

/** 山札・捨て札・除外・レリックを確認するモーダル */
export function DeckViewModal({ state, onClose }: DeckViewModalProps) {
  const [tab, setTab] = useState<TabId>('draw')
  const [detailCard, setDetailCard] = useState<SkillCardInstance | null>(null)

  const body =
    tab === 'draw' ? (
      <CardList cards={state.drawPile} onSelect={setDetailCard} />
    ) : tab === 'discard' ? (
      <CardList cards={state.discardPile} onSelect={setDetailCard} />
    ) : tab === 'exhaust' ? (
      <CardList cards={state.exhaustedPile} onSelect={setDetailCard} />
    ) : tab === 'relics' ? (
      <RelicList relics={state.relics} />
    ) : (
      <ItemList itemIds={state.items} />
    )

  return (
    <div
      className="fixed inset-0 z-[50] flex items-end justify-center bg-slate-950/75 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-view-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-slate-950 p-3 ring-1 ring-white/15">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="deck-view-title" className="text-lg font-black">
            デッキ確認
          </h2>
          <button
            type="button"
            className="min-h-10 rounded-xl bg-slate-800 px-3 text-sm font-bold"
            onClick={onClose}
          >
            閉じる
          </button>
        </div>
        <div className="mb-3 flex gap-1 overflow-x-auto">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={[
                'shrink-0 rounded-full px-3 py-1 text-xs font-bold',
                tab === item.id ? 'bg-white text-slate-950' : 'bg-slate-800 text-slate-200',
              ].join(' ')}
            >
              {item.label}
              {item.id === 'draw' && ` (${state.drawPile.length})`}
              {item.id === 'discard' && ` (${state.discardPile.length})`}
              {item.id === 'exhaust' && ` (${state.exhaustedPile.length})`}
              {item.id === 'relics' && ` (${state.relics.length})`}
              {item.id === 'items' && ` (${state.items.length})`}
            </button>
          ))}
        </div>
        {body}
        <p className="mt-2 text-[11px] text-slate-500">山札はシャッフル順ではなく一覧表示です</p>
      </div>

      {detailCard && (
        <SkillDetailModal card={detailCard} onClose={() => setDetailCard(null)} />
      )}
    </div>
  )
}
