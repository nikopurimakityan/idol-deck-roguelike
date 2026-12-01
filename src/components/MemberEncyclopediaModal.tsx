import { useMemo, useState } from 'react'
import { members } from '../data/index.ts'
import {
  collectionProgress,
  GROUP_FILTERS,
  loadCollection,
  memberReading,
  type HallOfFameEntry,
} from '../logic/collectionManager.ts'
import type { MemberDefinition } from '../types/game.ts'
import { EncyclopediaDetail } from './encyclopedia/EncyclopediaDetail.tsx'
import { EncyclopediaMemberCard } from './encyclopedia/EncyclopediaMemberCard.tsx'

type ClearFilter = 'all' | 'cleared' | 'uncleared'
type SortMode = 'group' | 'reading' | 'clears'

interface MemberEncyclopediaModalProps {
  onClose: () => void
}

/** 76名クリア図鑑＆殿堂入り */
export function MemberEncyclopediaModal({ onClose }: MemberEncyclopediaModalProps) {
  const collection = useMemo(() => loadCollection(), [])
  const progress = collectionProgress(collection)
  const [tab, setTab] = useState<'book' | 'hall'>('book')
  const [group, setGroup] = useState('all')
  const [clearFilter, setClearFilter] = useState<ClearFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('group')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState<MemberDefinition | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = [...members]
    if (group !== 'all') list = list.filter((member) => member.group === group)
    if (clearFilter === 'cleared') {
      list = list.filter((member) => (collection.members[member.id]?.clearedCount ?? 0) > 0)
    } else if (clearFilter === 'uncleared') {
      list = list.filter((member) => (collection.members[member.id]?.clearedCount ?? 0) <= 0)
    }
    if (q) {
      list = list.filter((member) => {
        const reading = memberReading(member).toLowerCase()
        return member.name.toLowerCase().includes(q) || reading.includes(q)
      })
    }
    list.sort((a, b) => {
      if (sortMode === 'reading') {
        return memberReading(a).localeCompare(memberReading(b), 'ja')
      }
      if (sortMode === 'clears') {
        const ca = collection.members[a.id]?.clearedCount ?? 0
        const cb = collection.members[b.id]?.clearedCount ?? 0
        if (cb !== ca) return cb - ca
        return memberReading(a).localeCompare(memberReading(b), 'ja')
      }
      if (a.group !== b.group) return a.group.localeCompare(b.group)
      return memberReading(a).localeCompare(memberReading(b), 'ja')
    })
    return list
  }, [collection.members, group, clearFilter, sortMode, query])

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/70 sm:items-center">
      <section
        className="flex h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-slate-950 ring-1 ring-white/15 sm:h-[88dvh] sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="encyclopedia-title"
      >
        <header className="shrink-0 space-y-2 border-b border-white/10 px-3 py-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="encyclopedia-title" className="text-lg font-black">
              図鑑（{progress.cleared}/{progress.total}）
            </h2>
            <button type="button" className="text-sm text-slate-300 underline" onClick={onClose}>
              閉じる
            </button>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-pink-500 to-amber-300"
              style={{ width: `${Math.min(100, progress.percent)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-300">
            クリア済 {progress.cleared} / {progress.total}（{progress.percent}%）・センター制覇{' '}
            {progress.centerCleared}
          </p>
          <div className="flex gap-2">
            <TabButton active={tab === 'book'} onClick={() => setTab('book')} label="メンバー図鑑" />
            <TabButton active={tab === 'hall'} onClick={() => setTab('hall')} label="殿堂入り" />
          </div>
        </header>

        {tab === 'book' ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 py-2">
            <div className="flex shrink-0 gap-1 overflow-x-auto pb-1">
              {GROUP_FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGroup(item.id)}
                  className={[
                    'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1',
                    group === item.id
                      ? 'bg-cyan-500/30 text-cyan-100 ring-cyan-300'
                      : 'bg-slate-900 text-slate-300 ring-white/10',
                  ].join(' ')}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 flex-wrap gap-1">
              {(
                [
                  ['all', 'すべて'],
                  ['cleared', 'クリア済'],
                  ['uncleared', '未クリア'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setClearFilter(id)}
                  className={[
                    'rounded-lg px-2 py-1 text-[10px] font-bold ring-1',
                    clearFilter === id
                      ? 'bg-emerald-500/30 text-emerald-100 ring-emerald-300'
                      : 'bg-slate-900 text-slate-300 ring-white/10',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
              {(
                [
                  ['group', '学校順'],
                  ['reading', '五十音'],
                  ['clears', 'クリア回数'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSortMode(id)}
                  className={[
                    'rounded-lg px-2 py-1 text-[10px] font-bold ring-1',
                    sortMode === id
                      ? 'bg-violet-500/30 text-violet-100 ring-violet-300'
                      : 'bg-slate-900 text-slate-300 ring-white/10',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="名前・よみがな検索"
              className="min-h-10 w-full shrink-0 rounded-xl bg-slate-900 px-3 text-sm ring-1 ring-white/10"
            />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid grid-cols-4 gap-2 pb-4 sm:grid-cols-6">
                {filtered.map((member) => (
                  <EncyclopediaMemberCard
                    key={member.id}
                    member={member}
                    record={collection.members[member.id] ?? null}
                    onOpen={() => setDetail(member)}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <HallList entries={collection.hallOfFame} />
        )}
      </section>

      {detail && (
        <EncyclopediaDetail
          member={detail}
          record={collection.members[detail.id] ?? null}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  )
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'min-h-9 flex-1 rounded-xl text-xs font-black ring-1',
        active ? 'bg-pink-500/30 text-pink-100 ring-pink-300' : 'bg-slate-900 text-slate-300 ring-white/10',
      ].join(' ')}
    >
      {label}
    </button>
  )
}

function HallList({ entries }: { entries: readonly HallOfFameEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="p-4 text-sm text-slate-400">まだ殿堂入りの記録はありません。F9を踏破しよう。</p>
    )
  }
  return (
    <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-2 pb-4">
      {entries.map((entry) => (
        <li key={entry.id} className="rounded-xl bg-slate-900 p-3 ring-1 ring-amber-300/20">
          <p className="text-xs font-bold text-amber-200">
            Rank {entry.tourRank} · {entry.schoolLabel} · B{entry.floor}F
          </p>
          <p className="mt-1 text-sm font-black">SCORE {entry.finalScore}</p>
          <p className="mt-1 text-xs text-slate-300">
            CENTER 👑 {entry.centerName} / {entry.memberNames.join('・')}
          </p>
          <p className="mt-1 text-[10px] text-slate-400">
            デッキ {entry.deckCount} · 衣装 {entry.costumeCount} · レリック{' '}
            {entry.relicNames.length > 0 ? entry.relicNames.join(' / ') : 'なし'}
          </p>
          <p className="mt-1 text-[10px] text-slate-500">
            {new Date(entry.clearedAt).toLocaleString('ja-JP')}
          </p>
        </li>
      ))}
    </ul>
  )
}
