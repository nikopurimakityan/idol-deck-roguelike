import type { MemberDefinition } from '../../types/game.ts'
import type { MemberClearRecord } from '../../logic/collectionManager.ts'

interface EncyclopediaMemberCardProps {
  member: MemberDefinition
  record: MemberClearRecord | null
  onOpen: () => void
}

/** 図鑑グリッド用メンバーカード */
export function EncyclopediaMemberCard({
  member,
  record,
  onOpen,
}: EncyclopediaMemberCardProps) {
  const cleared = Boolean(record && record.clearedCount > 0)
  return (
    <button
      type="button"
      onClick={onOpen}
      className={[
        'relative overflow-hidden rounded-xl p-2 text-left ring-1 transition',
        cleared ? 'bg-slate-900 ring-white/20' : 'bg-slate-950/80 ring-white/10 opacity-70',
      ].join(' ')}
    >
      <div
        className={[
          'mx-auto flex h-12 w-12 items-center justify-center rounded-full text-sm font-black text-slate-950',
          cleared ? '' : 'grayscale',
        ].join(' ')}
        style={{ backgroundColor: member.color }}
      >
        {member.name.slice(0, 1)}
      </div>
      <p className="mt-1 truncate text-center text-[10px] font-bold">{member.name}</p>
      {cleared && (
        <span className="absolute left-1 top-1 rounded bg-emerald-500/90 px-1 text-[8px] font-black text-white">
          CLEAR
        </span>
      )}
      {record?.centerCleared && (
        <span className="absolute right-1 top-1 text-[11px]" title="センタークリア">
          👑
        </span>
      )}
      {record && record.maxTourRank > 0 && (
        <span className="absolute bottom-1 right-1 rounded bg-violet-600/90 px-1 text-[8px] font-black text-violet-50">
          R{record.maxTourRank}
        </span>
      )}
    </button>
  )
}
