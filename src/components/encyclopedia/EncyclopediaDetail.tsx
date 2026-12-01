import { createUniqueSkillCard } from '../../logic/unitBuilder.ts'
import type { MemberClearRecord } from '../../logic/collectionManager.ts'
import type { MemberDefinition } from '../../types/game.ts'

interface EncyclopediaDetailProps {
  member: MemberDefinition
  record: MemberClearRecord | null
  onClose: () => void
}

/** 図鑑メンバー詳細ポップアップ */
export function EncyclopediaDetail({ member, record, onClose }: EncyclopediaDetailProps) {
  const skill = createUniqueSkillCard(member, true, 4, { awakeningLv: 0 })
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div
        className="w-full max-w-md rounded-2xl bg-slate-900 p-4 ring-1 ring-white/15"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start gap-3">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-black text-slate-950"
            style={{ backgroundColor: member.color }}
          >
            {member.name.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-black">{member.name}</h3>
            <p className="text-xs text-slate-400">{member.reading ?? ''}</p>
            <p className="mt-1 text-xs text-slate-300">{member.tagline ?? member.description}</p>
          </div>
          <button type="button" className="text-sm text-slate-400 underline" onClick={onClose}>
            閉じる
          </button>
        </div>

        <div className="mt-3 rounded-xl bg-slate-950/70 p-3 ring-1 ring-white/10">
          <p className="text-[10px] font-bold text-amber-200">固有スキル</p>
          <p className="text-sm font-black">{skill.name}</p>
          <p className="mt-1 text-xs text-slate-300">{skill.description}</p>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
          <Stat label="クリア回数" value={`${record?.clearedCount ?? 0}`} />
          <Stat label="センター制覇" value={record?.centerCleared ? '👑 済' : '未'} />
          <Stat label="最高スコア" value={`${record?.bestScore ?? 0}`} />
          <Stat label="最高Rank" value={`R${record?.maxTourRank ?? 0}`} />
        </dl>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-950/60 px-2 py-2 ring-1 ring-white/10">
      <dt className="text-[10px] text-slate-400">{label}</dt>
      <dd className="font-black">{value}</dd>
    </div>
  )
}
