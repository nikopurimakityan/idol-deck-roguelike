import { useEffect, useState } from 'react'
import { SCHOOLS, findSchool, type SchoolId } from '../data/schools.ts'
import type { TourRank } from '../data/tourRanks.ts'
import type { MemberDefinition } from '../types/game.ts'
import { LiveStageBackdrop } from './LiveStageBackdrop.tsx'
import { TourRankPicker } from './TourRankPicker.tsx'

interface SchoolSelectViewProps {
  startSchoolId: SchoolId
  startPartySize: 1 | 2 | 3 | 4
  startGachaMembers: readonly MemberDefinition[]
  startCenterId: string | null
  selectedTourRank: number
  maxUnlockedTourRank: number
  onSetSchool: (schoolId: SchoolId) => void
  onSetPartySize: (partySize: 1 | 2 | 3 | 4) => void
  onSetTourRank: (rank: TourRank) => void
  onRollGacha: () => void
  onSetCenter: (memberId: string) => void
  onBackSetup: () => void
  onConfirmGacha: () => void
  onBack: () => void
}

const PARTY_OPTIONS: { value: 1 | 2 | 3 | 4; label: string }[] = [
  { value: 1, label: '1人（ソロ）' },
  { value: 2, label: '2人（デュオ）' },
  { value: 3, label: '3人（トリオ）' },
  { value: 4, label: '4人（フル）' },
]

function partyHint(size: 1 | 2 | 3 | 4): string {
  if (size <= 2) return '少人数特権: 固有スキル基礎効果 +25% / 初期山札'
  return '少人数特権なし / 初期山札'
}

function centerAttrLabel(member: MemberDefinition | undefined): string {
  if (!member) return '-'
  if (member.attribute === 'vocal') return 'Vo'
  if (member.attribute === 'dance') return 'Da'
  return 'Vi'
}

/** 学校スタート 3ステップ導線（Step1 設定 / Step2 ガチャ） */
export function SchoolSelectView({
  startSchoolId,
  startPartySize,
  startGachaMembers,
  startCenterId,
  selectedTourRank,
  maxUnlockedTourRank,
  onSetSchool,
  onSetPartySize,
  onSetTourRank,
  onRollGacha,
  onSetCenter,
  onBackSetup,
  onConfirmGacha,
  onBack,
}: SchoolSelectViewProps) {
  const [revealedCount, setRevealedCount] = useState(0)
  const inGachaStep = startGachaMembers.length > 0
  const selectedSchool = findSchool(startSchoolId)
  const center = startGachaMembers.find((member) => member.id === startCenterId) ?? startGachaMembers[0]
  const plannedDeckCount = 10 + startPartySize
  const allRevealed = revealedCount >= startGachaMembers.length

  useEffect(() => {
    if (!inGachaStep) {
      setRevealedCount(0)
      return
    }
    setRevealedCount(0)
    let cancelled = false
    startGachaMembers.forEach((_, index) => {
      window.setTimeout(() => {
        if (cancelled) return
        setRevealedCount((current) => Math.max(current, index + 1))
      }, 250 + index * 150)
    })
    return () => {
      cancelled = true
    }
  }, [inGachaStep, startGachaMembers])

  return (
    <section className="relative mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-3xl flex-col gap-3 overflow-hidden px-3 pb-3 pt-12">
      <LiveStageBackdrop />
      <header className="relative z-10 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-extrabold text-pink-50 sm:text-2xl">♪ 学校スタート</h1>
          <button
            type="button"
            className="text-sm font-bold text-pink-200/90 underline decoration-pink-300/50"
            onClick={onBack}
          >
            タイトルへ
          </button>
        </div>
        <p className="text-xs text-slate-200/90 sm:text-sm">
          {inGachaStep
            ? '2. ガチャ: 初期メンバーを確認し、センターを決めて祝福選択へ進みます。'
            : '1. 設定: 学校と開始人数を選択して初期キャラガチャへ進みます。'}
        </p>
        <div className="start-flow-chip rounded-xl px-3 py-1.5 text-[11px] font-bold text-slate-100">
          <span className={inGachaStep ? 'text-slate-400' : 'text-pink-300'}>1. 設定</span>
          <span className="mx-1.5 text-slate-500">→</span>
          <span className={inGachaStep ? 'text-pink-300' : 'text-slate-400'}>2. ガチャ</span>
          <span className="mx-1.5 text-slate-500">→</span>
          <span className="text-slate-400">3. 祝福</span>
        </div>
      </header>

      {!inGachaStep ? (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SCHOOLS.map((school) => (
                <button
                  key={school.id}
                  type="button"
                  onClick={() => onSetSchool(school.id)}
                  className={[
                    'rounded-xl px-2 py-2 text-left text-xs font-bold ring-1 backdrop-blur-sm transition sm:text-sm',
                    school.id === startSchoolId
                      ? 'bg-pink-400/25 text-pink-50 ring-pink-300'
                      : 'bg-white/10 text-slate-100 ring-white/15 hover:ring-pink-300/50',
                  ].join(' ')}
                >
                  {school.shortLabel}
                </button>
              ))}
            </div>

            <div className="rounded-xl bg-white/10 p-2 ring-1 ring-pink-200/25 backdrop-blur-md">
              <p className="text-[11px] font-bold text-pink-300">選択中の部室ボーナス</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-100">
                {selectedSchool.bonusDescription}
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                初期トキメキ +{selectedSchool.startingTokimeki} / 開幕ボルテージ +
                {selectedSchool.startingVoltage}
              </p>
            </div>

            <TourRankPicker
              value={selectedTourRank}
              maxUnlocked={maxUnlockedTourRank}
              onChange={onSetTourRank}
              compact
            />

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PARTY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onSetPartySize(option.value)}
                  className={[
                    'rounded-xl px-2 py-2 text-xs font-bold ring-1 backdrop-blur-sm transition',
                    startPartySize === option.value
                      ? 'bg-fuchsia-400/30 text-pink-50 ring-fuchsia-300'
                      : 'bg-white/10 text-slate-100 ring-white/15 hover:ring-pink-300/50',
                  ].join(' ')}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <p className="rounded-lg bg-white/10 px-2 py-1 text-xs text-slate-100 ring-1 ring-white/15 backdrop-blur-sm">
              {partyHint(startPartySize)}: {plannedDeckCount}枚（基本10 + 固有{startPartySize}）
            </p>
          </div>

          <button
            type="button"
            onClick={onRollGacha}
            className="btn-live-main relative min-h-12 shrink-0 overflow-hidden rounded-2xl text-sm font-extrabold text-white"
          >
            <span className="btn-live-main-shine pointer-events-none absolute inset-x-3 top-1 h-px" />
            <span className="relative">
              {selectedSchool.shortLabel}・{startPartySize}人でキャラガチャへ！
            </span>
          </button>
        </div>
      ) : (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
          <div
            className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
            onClick={() => {
              if (!allRevealed) setRevealedCount(startGachaMembers.length)
            }}
            role="presentation"
          >
            {startGachaMembers.map((member, index) => {
              const isCenter = member.id === center?.id
              const revealed = index < revealedCount
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onSetCenter(member.id)}
                  className={[
                    'rounded-xl bg-white/10 p-3 text-left ring-1 backdrop-blur-md transition',
                    isCenter ? 'ring-amber-300' : 'ring-white/15 hover:ring-pink-300/50',
                  ].join(' ')}
                >
                  {revealed ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-extrabold text-white">{member.name}</p>
                        {isCenter && (
                          <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-black text-amber-100">
                            CENTER
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-200">
                        属性: {centerAttrLabel(member)} / 固有: {member.uniqueSkill?.name ?? '固有スキル'}
                      </p>
                    </>
                  ) : (
                    <div className="flex items-center justify-center py-4">
                      <p className="text-sm font-extrabold tracking-wide text-pink-200">OPEN...</p>
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          <p className="rounded-lg bg-white/10 px-2 py-1 text-xs text-slate-100 ring-1 ring-white/15 backdrop-blur-sm">
            センター属性 {centerAttrLabel(center)} に応じて、基本アピール×4のスターターが決まります。
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={onBackSetup}
              className="btn-live-sub min-h-11 rounded-2xl text-sm font-bold text-pink-50"
            >
              ← 条件を選び直す
            </button>
            <button
              type="button"
              onClick={onRollGacha}
              className="btn-live-sub min-h-11 rounded-2xl text-sm font-bold text-pink-50"
            >
              引き直す
            </button>
            <button
              type="button"
              onClick={onConfirmGacha}
              className="btn-live-main relative min-h-11 overflow-hidden rounded-2xl text-sm font-extrabold text-white"
            >
              <span className="btn-live-main-shine pointer-events-none absolute inset-x-3 top-1 h-px" />
              <span className="relative">このメンバーで祝福選択へ</span>
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
