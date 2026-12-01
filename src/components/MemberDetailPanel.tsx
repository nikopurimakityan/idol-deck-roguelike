import { summarizeUniqueSkill } from '../logic/unitBuilder.ts'
import type { MemberDefinition } from '../types/game.ts'
import { formatMemberGrade, tagLabel, unitLabel } from './tagLabels.ts'

interface MemberDetailPanelProps {
  member: MemberDefinition
  compact?: boolean
}

/** ユニット・学年・固有スキルを確認するパネル */
export function MemberDetailPanel({ member, compact = false }: MemberDetailPanelProps) {
  const skillSummary = summarizeUniqueSkill(member)
  const gradeLabel = formatMemberGrade(member)
  return (
    <div
      className={[
        'rounded-xl bg-slate-950/80 ring-1 ring-white/10',
        compact ? 'p-2 text-[10px]' : 'p-3 text-xs',
      ].join(' ')}
    >
      <p className={compact ? 'font-black' : 'text-sm font-black'}>{member.name}</p>
      {member.tagline && (
        <p className="mt-0.5 text-amber-100/90">「{member.tagline}」</p>
      )}
      <p className="mt-1 text-slate-300">
        {tagLabel(member.group)} / {tagLabel(member.attribute)}
        {member.unit ? ` / ${unitLabel(member.unit)}` : ''}
        {gradeLabel ? ` / ${gradeLabel}` : ''}
      </p>
      <p className="mt-1 leading-snug text-sky-100">
        <span className="font-bold text-sky-300">固有 </span>
        {skillSummary}
      </p>
      {member.uniqueSkill && (
        <p className="mt-1 text-slate-400">{member.uniqueSkill.description}</p>
      )}
    </div>
  )
}
