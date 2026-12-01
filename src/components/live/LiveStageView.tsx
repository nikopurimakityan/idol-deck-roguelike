import { useEffect, useMemo, useRef, useState } from 'react'
import { BALANCE_CONFIG } from '../../data/balanceConfig.ts'
import { findSongThemeById } from '../../data/songThemes.ts'
import type { LiveEffect } from '../../logic/battleEngine.ts'
import { isStageFxEnabled, STAGE_FX_CHANGE_EVENT } from '../../logic/fxSettings.ts'
import { calcScorePercent } from '../../logic/floorRules.ts'
import { currentTurnNumber } from '../../logic/liveBoosts.ts'
import {
  nextUpcomingTrouble,
  troublesForTurn,
} from '../../logic/venueTrouble.ts'
import type { ExplorationState, MemberDefinition } from '../../types/game.ts'
import { StageEffects, type StageBurstKind } from '../StageEffects.tsx'

function MemberChip({
  member,
  isCenter,
  glowing,
  awakeningLv,
  compact,
}: {
  member: MemberDefinition
  isCenter: boolean
  glowing: boolean
  awakeningLv: number
  compact: boolean
}) {
  const initial = member.name.slice(0, 1)
  return (
    <div
      className={[
        'relative flex flex-col items-center transition duration-300',
        glowing ? 'z-10 scale-110' : '',
      ].join(' ')}
    >
      <div
        className={[
          'relative overflow-hidden rounded-xl ring-2',
          compact ? 'h-10 w-10' : 'h-14 w-11',
          isCenter ? 'ring-amber-300' : 'ring-white/25',
          glowing ? 'brightness-125' : '',
        ].join(' ')}
        style={{
          background: `linear-gradient(180deg, ${member.color}cc, #020617 85%)`,
          boxShadow: glowing ? `0 0 16px ${member.color}` : undefined,
        }}
      >
        <img
          src={`/images/members/${member.id}.png`}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-0"
          onLoad={(event) => event.currentTarget.classList.remove('opacity-0')}
          onError={(event) => {
            event.currentTarget.style.display = 'none'
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className={[
              'flex items-center justify-center rounded-full font-black text-slate-950',
              compact ? 'h-5 w-5 text-[10px]' : 'h-7 w-7 text-xs',
            ].join(' ')}
            style={{ backgroundColor: member.color }}
          >
            {initial}
          </span>
        </div>
        {isCenter && (
          <span className="absolute left-0.5 top-0.5 rounded bg-amber-300 px-0.5 text-[7px] font-black text-slate-950">
            C
          </span>
        )}
        {awakeningLv > 0 && (
          <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-0.5 text-[7px] font-black text-amber-300">
            ★{Math.min(3, awakeningLv)}
          </span>
        )}
      </div>
      <p className="mt-0.5 max-w-12 truncate text-center text-[8px] font-bold text-white/90">
        {member.name}
      </p>
    </div>
  )
}

/** ライブステージ＆カットイン＆トラブル予告 */
export function LiveStageView({
  state,
  effect,
  awakeningMap,
  dropReady = false,
}: {
  state: ExplorationState
  effect: LiveEffect | null
  awakeningMap: Record<string, number>
  /** カード発動ドラッグ中のドロップ受付ハイライト */
  dropReady?: boolean
}) {
  const [cutin, setCutin] = useState<{ name: string; color: string } | null>(null)
  const [burst, setBurst] = useState<StageBurstKind>('none')
  const [fxOn, setFxOn] = useState(() => isStageFxEnabled())
  const reachedClear = useRef(false)
  const reachedSs = useRef(false)

  useEffect(() => {
    const sync = () => setFxOn(isStageFxEnabled())
    window.addEventListener(STAGE_FX_CHANGE_EVENT, sync)
    return () => window.removeEventListener(STAGE_FX_CHANGE_EVENT, sync)
  }, [])
  const turnNumber = currentTurnNumber(state.remainingTurns)
  const nowTroubles = troublesForTurn(state.troubleSchedule, turnNumber)
  const upcoming = nextUpcomingTrouble(state.troubleSchedule, turnNumber)
  const songTheme = findSongThemeById(state.songThemeId)
  const compact = state.unit.length > 5
  const stageColors = useMemo(() => state.unit.map((member) => member.color), [state.unit])
  const scorePercent = calcScorePercent(state.score, state.targetScore)
  const ssPercent = BALANCE_CONFIG.overkill.ranks.SS.minPercent

  const ordered = useMemo(() => {
    const center = state.unit.find((member) => member.id === state.centerMemberId)
    const others = state.unit.filter((member) => member.id !== state.centerMemberId)
    if (!center) return [...state.unit]
    const left = others.slice(0, Math.floor(others.length / 2))
    const right = others.slice(Math.floor(others.length / 2))
    return [...left, center, ...right]
  }, [state.unit, state.centerMemberId])

  useEffect(() => {
    if (!effect?.cardName) return
    setCutin({
      name: effect.isCenterBurst ? `必殺！ ${effect.cardName}` : effect.cardName,
      color: effect.color ?? '#fbbf24',
    })
    const timer = window.setTimeout(() => setCutin(null), 800)
    return () => window.clearTimeout(timer)
  }, [effect])

  useEffect(() => {
    if (!fxOn) return
    const hitClear = state.isTargetCleared || scorePercent >= 100
    const hitSs = scorePercent >= ssPercent
    if (hitSs && !reachedSs.current) {
      reachedSs.current = true
      reachedClear.current = true
      setBurst('ss')
      const timer = window.setTimeout(() => setBurst('none'), 2100)
      return () => window.clearTimeout(timer)
    }
    if (hitClear && !reachedClear.current) {
      reachedClear.current = true
      setBurst('clear')
      const timer = window.setTimeout(() => setBurst('none'), 1700)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [fxOn, scorePercent, ssPercent, state.isTargetCleared])

  const troubleTip =
    nowTroubles.length > 0
      ? nowTroubles.map((item) => `今ターン：${item.name}\n${item.description}`).join('\n\n')
      : upcoming
        ? `${upcoming.turn}T：${upcoming.name}\n${upcoming.description}`
        : ''

  return (
    <div
      data-play-drop-zone
      className={[
        'relative mx-2 h-full min-h-0 overflow-clip rounded-2xl ring-1 transition-[box-shadow,ring-color]',
        dropReady
          ? 'ring-2 ring-amber-300/80 shadow-[0_0_28px_rgba(251,191,36,0.35)]'
          : 'ring-white/15',
      ].join(' ')}
    >
      <div
        className="absolute inset-0"
        style={{
          background: `
            radial-gradient(ellipse 70% 40% at 50% 0%, ${(state.lastPlayedColor ?? '#fbbf24')}55, transparent 70%),
            radial-gradient(circle at 20% 80%, #0ea5e933, transparent 40%),
            radial-gradient(circle at 80% 70%, #f43f5e33, transparent 40%),
            linear-gradient(180deg, #1e293b 0%, #020617 100%)
          `,
        }}
      />
      <div className="pointer-events-none absolute inset-x-6 top-0 h-10 rounded-b-full bg-white/10 blur-2xl" />
      <StageEffects
        colors={stageColors}
        voltage={state.voltage}
        burst={burst}
        enabled={fxOn}
      />

      <div className="absolute right-2 top-2 z-20 flex max-w-[70%] flex-wrap items-center justify-end gap-1">
        {state.stageTitle && (
          <p className="truncate rounded bg-black/50 px-1.5 py-0.5 text-[8px] font-bold text-white/80">
            {state.stageTitle}
          </p>
        )}
        {songTheme && (
          <span
            title={songTheme.description}
            className="truncate rounded bg-violet-600/85 px-1.5 py-0.5 text-[8px] font-black text-violet-50 ring-1 ring-violet-200/50"
          >
            {songTheme.badge}
          </span>
        )}
        {(nowTroubles.length > 0 || upcoming) && (
          <button
            type="button"
            title={troubleTip}
            className={[
              'rounded-lg px-1.5 py-0.5 text-[9px] font-black ring-1',
              nowTroubles.length > 0
                ? 'animate-pulse bg-orange-600/90 text-white ring-orange-200'
                : 'bg-slate-950/80 text-orange-200 ring-orange-300/40',
            ].join(' ')}
          >
            ⚠ {nowTroubles.length > 0 ? '今T' : `${upcoming?.turn}T`}
          </button>
        )}
      </div>

      {dropReady && (
        <div className="pointer-events-none absolute left-1/2 top-2 z-30 -translate-x-1/2 rounded-full bg-amber-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.8)]">
          離して発動！
        </div>
      )}

      {cutin && (
        <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
          <div
            key={`${cutin.name}-${cutin.color}`}
            className="absolute inset-y-0 right-0 flex w-[70%] items-center"
          >
            <div
              className="w-full py-2 pl-4 pr-2 text-right shadow-2xl"
              style={{
                animation: 'liveCutin 0.8s ease-out forwards',
                background: `linear-gradient(90deg, transparent, ${cutin.color}dd 35%, ${cutin.color})`,
              }}
            >
              <p className="text-[10px] font-bold tracking-[0.2em] text-slate-950/70">SKILL</p>
              <p className="truncate text-sm font-black text-slate-950 sm:text-base">{cutin.name}</p>
            </div>
          </div>
        </div>
      )}

      <div className="relative z-10 flex h-full min-h-0 items-end justify-center gap-1 px-2 pb-2 pt-7">
        {state.unit.length === 0 ? (
          <p className="pb-6 text-xs text-slate-400">メンバーなし</p>
        ) : state.unit.length <= 7 ? (
          ordered.map((member) => (
            <MemberChip
              key={member.id}
              member={member}
              isCenter={member.id === state.centerMemberId}
              glowing={state.lastPlayedMemberId === member.id}
              awakeningLv={awakeningMap[member.id] ?? 0}
              compact={compact}
            />
          ))
        ) : (
          <div className="grid w-full grid-cols-7 gap-x-1 gap-y-1">
            {ordered.map((member) => (
              <MemberChip
                key={member.id}
                member={member}
                isCenter={member.id === state.centerMemberId}
                glowing={state.lastPlayedMemberId === member.id}
                awakeningLv={awakeningMap[member.id] ?? 0}
                compact
              />
            ))}
          </div>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-0 h-6 rounded-[100%] bg-black/50 blur-md" />
    </div>
  )
}
