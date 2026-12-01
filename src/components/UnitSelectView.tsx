import { useMemo, useState } from 'react'
import { members } from '../data/index.ts'
import type { ChallengeMode } from '../logic/challengeMode.ts'
import { CHALLENGE_OPTIONS, resolveMemberPool } from '../logic/challengeMode.ts'
import { INITIAL_STAGE_SLOTS } from '../logic/partyBalance.ts'
import {
  evaluateUnitPassives,
  getUnitStyleBonus,
  type UnitRecommendPreset,
} from '../logic/unitBuilder.ts'
import type { TourRank } from '../data/tourRanks.ts'
import type { MemberDefinition } from '../types/game.ts'
import { MIN_UNIT_SIZE } from '../types/game.ts'
import { LiveStageBackdrop } from './LiveStageBackdrop.tsx'
import { MemberDetailPanel } from './MemberDetailPanel.tsx'
import { PartySizeBadges } from './PartySizeBadges.tsx'
import { SynergyPassiveList } from './SynergyPassiveList.tsx'
import { TourRankPicker } from './TourRankPicker.tsx'
import { formatMemberGrade, tagLabel, unitLabel } from './tagLabels.ts'

interface UnitSelectViewProps {
  selectedMode: ChallengeMode
  draftUnit: readonly MemberDefinition[]
  draftCenterId: string | null
  selectedTourRank: number
  maxUnlockedTourRank: number
  onToggle: (member: MemberDefinition) => void
  onRemove: (memberId: string) => void
  onSetCenter: (memberId: string) => void
  onRecommend: (preset: UnitRecommendPreset) => void
  onSetTourRank: (rank: TourRank) => void
  onConfirm: () => void
  onBack: () => void
}

type FilterTab = 'allstar' | ChallengeMode

const PRESETS: { id: UnitRecommendPreset; label: string }[] = [
  { id: 'solo', label: 'ソロ1人' },
  { id: 'trio', label: 'ユニット3人' },
  { id: 'standard', label: '標準5人' },
  { id: 'full', label: 'グループ全員' },
]

function memberPortrait(
  member: MemberDefinition,
  options: { isCenter?: boolean; compact?: boolean; showRemove?: boolean; onRemove?: () => void },
) {
  const initial = member.name.slice(0, 1)
  const gradeLabel = formatMemberGrade(member)
  return (
    <div
      className={[
        'relative flex w-full flex-col items-center justify-end overflow-hidden rounded-xl ring-1',
        options.compact ? 'aspect-square' : 'aspect-[3/4]',
        options.isCenter ? 'ring-amber-300/80' : 'ring-white/15',
      ].join(' ')}
      style={{
        background: `linear-gradient(165deg, ${member.color}cc, #0f172a 70%)`,
      }}
    >
      <img
        src={`/images/members/${member.id}.png`}
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-0"
        onLoad={(event) => {
          event.currentTarget.classList.remove('opacity-0')
        }}
        onError={(event) => {
          event.currentTarget.style.display = 'none'
        }}
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span
          className={[
            'flex items-center justify-center rounded-full font-black text-slate-950',
            options.compact ? 'h-10 w-10 text-lg' : 'h-14 w-14 text-2xl',
          ].join(' ')}
          style={{ backgroundColor: member.color }}
        >
          {initial}
        </span>
      </div>
      <div className="relative z-10 w-full bg-gradient-to-t from-slate-950/90 to-transparent p-1.5 pt-4">
        <p className="truncate text-[10px] font-black text-white sm:text-xs">{member.name}</p>
        <p className="truncate text-[9px] text-white/75">
          {tagLabel(member.group)} / {tagLabel(member.attribute)}
          {member.unit ? ` / ${unitLabel(member.unit)}` : ''}
          {gradeLabel ? ` / ${gradeLabel}` : ''}
        </p>
      </div>
      {options.isCenter && (
        <span className="absolute left-1 top-1 rounded bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
          CENTER
        </span>
      )}
      {options.showRemove && options.onRemove && (
        <button
          type="button"
          aria-label={`${member.name}を外す`}
          className="absolute right-1 top-1 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/80 text-xs font-black text-white ring-1 ring-white/30"
          onClick={(event) => {
            event.stopPropagation()
            options.onRemove?.()
          }}
        >
          ×
        </button>
      )}
    </div>
  )
}

/** 1〜14人の可変編成画面 */
export function UnitSelectView({
  selectedMode,
  draftUnit,
  draftCenterId,
  selectedTourRank,
  maxUnlockedTourRank,
  onToggle,
  onRemove,
  onSetCenter,
  onRecommend,
  onSetTourRank,
  onConfirm,
  onBack,
}: UnitSelectViewProps) {
  const [filter, setFilter] = useState<FilterTab>(selectedMode === 'allstar' ? 'allstar' : selectedMode)
  const [inspectId, setInspectId] = useState<string | null>(null)
  const pool = useMemo(() => {
    if (filter === 'allstar') return members
    return resolveMemberPool(filter)
  }, [filter])

  const canConfirm =
    draftUnit.length >= MIN_UNIT_SIZE &&
    draftUnit.length <= INITIAL_STAGE_SLOTS &&
    draftCenterId != null &&
    draftUnit.some((member) => member.id === draftCenterId)

  const style = getUnitStyleBonus(draftUnit.length)
  const passives = useMemo(
    () => (draftUnit.length > 0 ? evaluateUnitPassives(draftUnit) : []),
    [draftUnit],
  )
  const selectedIds = new Set(draftUnit.map((member) => member.id))
  const inspected =
    (inspectId ? draftUnit.find((member) => member.id === inspectId) : null) ??
    (inspectId ? pool.find((member) => member.id === inspectId) : null) ??
    null

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'allstar', label: 'オールスター' },
    ...CHALLENGE_OPTIONS.filter((option) => option.id !== 'allstar').map((option) => ({
      id: option.id,
      label: option.shortLabel,
    })),
  ]

  return (
    <section className="relative mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-4 p-3 pb-36 pt-12">
      <div className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
        <LiveStageBackdrop />
      </div>
      <header className="relative z-10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold text-pink-50">♪ メンバー編成</h1>
          <button
            type="button"
            className="text-sm font-bold text-pink-200/90 underline decoration-pink-300/50"
            onClick={onBack}
          >
            タイトルへ
          </button>
        </div>
        <p className="text-sm text-slate-200/95">
          初期出場枠は{INITIAL_STAGE_SLOTS}人まで。ラン中にショップで拡張できる。CENTERはいつでも変更できる。
        </p>
        <p className="text-sm font-bold text-amber-200">
          出場中: {draftUnit.length} / {INITIAL_STAGE_SLOTS}枠
        </p>
        <TourRankPicker
          value={selectedTourRank}
          maxUnlocked={maxUnlockedTourRank}
          onChange={onSetTourRank}
          compact
        />
      </header>

      <div className="relative z-10 rounded-xl bg-white/10 p-3 ring-1 ring-amber-300/35 backdrop-blur-md">
        <p className="text-xs font-bold tracking-wide text-amber-200">編成スタイル補正</p>
        <p className="mt-1 font-black text-white">{style.label}</p>
        <p className="mt-1 text-sm text-slate-300">{style.description}</p>
        <div className="mt-2">
          <PartySizeBadges unitSize={draftUnit.length} stageSlotLimit={INITIAL_STAGE_SLOTS} />
        </div>
      </div>

      <div className="relative z-10">
        <p className="mb-2 text-xs font-bold text-slate-300">編成済み（タップでCENTER変更）</p>
        {draftUnit.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/20 p-4 text-center text-sm text-slate-400">
            下の一覧からメンバーを追加しよう
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {draftUnit.map((member) => {
              const isCenter = member.id === draftCenterId
              return (
                <div key={member.id} className="space-y-1">
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => {
                      setInspectId(member.id)
                      onSetCenter(member.id)
                    }}
                  >
                    {memberPortrait(member, {
                      isCenter,
                      compact: true,
                      showRemove: true,
                      onRemove: () => onRemove(member.id),
                    })}
                  </button>
                  {!isCenter && (
                    <button
                      type="button"
                      className="w-full rounded-md bg-slate-800 py-1 text-[10px] font-bold text-amber-200"
                      onClick={() => onSetCenter(member.id)}
                    >
                      センターにする
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="relative z-10 rounded-xl bg-white/10 p-3 ring-1 ring-pink-200/25 backdrop-blur-md">
        <p className="text-xs font-bold tracking-wide text-pink-200">編成パッシブ</p>
        {passives.length === 0 ? (
          <p className="mt-1 text-sm text-slate-400">メンバーを揃えるとシナジーが表示される</p>
        ) : (
          <div className="mt-2">
            <SynergyPassiveList passives={passives} />
          </div>
        )}
      </div>

      {inspected && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-400">メンバー詳細（固有スキル）</p>
          <MemberDetailPanel member={inspected} />
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-bold text-slate-400">おすすめ自動編成</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onRecommend(preset.id)}
              className="rounded-xl bg-slate-800 px-2 py-2.5 text-xs font-bold text-white"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={[
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-bold',
              filter === tab.id ? 'bg-white text-slate-950' : 'bg-slate-800 text-slate-200',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {pool.map((member) => {
          const selected = selectedIds.has(member.id)
          const full = !selected && draftUnit.length >= INITIAL_STAGE_SLOTS
          return (
            <button
              key={member.id}
              type="button"
              disabled={full}
              onClick={() => {
                setInspectId(member.id)
                onToggle(member)
              }}
              className={[
                selected ? 'ring-2 ring-amber-300 rounded-xl' : '',
                full ? 'opacity-40' : '',
              ].join(' ')}
            >
              {memberPortrait(member, { isCenter: false, compact: false })}
            </button>
          )
        })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-pink-200/20 bg-slate-950/90 p-3 backdrop-blur-md">
        <div className="mx-auto w-full max-w-3xl">
          <button
            type="button"
            disabled={!canConfirm}
            onClick={onConfirm}
            className="btn-live-main relative w-full overflow-hidden rounded-2xl px-3 py-3 text-sm font-extrabold text-white disabled:opacity-40"
          >
            <span className="btn-live-main-shine pointer-events-none absolute inset-x-3 top-1 h-px" />
            <span className="relative">この編成で探索開始（{draftUnit.length}人）</span>
          </button>
        </div>
      </div>
    </section>
  )
}
