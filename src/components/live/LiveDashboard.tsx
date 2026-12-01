import type { CardPlayPreview } from '../../logic/battleEngine.ts'
import { VOLTAGE_BONUS_PER_10 } from '../../logic/scoreEngine.ts'
import type { ExplorationState } from '../../types/game.ts'
import { YELL_GAUGE_MAX } from '../../types/game.ts'
import { playUlt, unlockAudio } from '../../logic/soundEngine.ts'
import { DeltaPill } from './DeltaPill.tsx'
import { LiveRingGauge } from './LiveRingGauge.tsx'

interface LiveDashboardProps {
  state: ExplorationState
  busy: boolean
  preview?: CardPlayPreview | null
  onCenterBurst: () => void
}

/** 超スリム1行ダッシュボード（MENTAL / VOLTAGE+必殺 / AP） */
export function LiveDashboard({
  state,
  busy,
  preview = null,
  onCenterBurst,
}: LiveDashboardProps) {
  const yellReady = state.yellGauge >= YELL_GAUGE_MAX && !state.centerBurstUsed
  const voltageBonus =
    Math.floor(Math.max(0, state.voltage) / 10) * VOLTAGE_BONUS_PER_10
  const mentalRatio = state.mental / Math.max(1, state.maxMental)
  const mentalColor =
    mentalRatio > 0.6 ? '#34d399' : mentalRatio > 0.3 ? '#fbbf24' : '#f43f5e'

  return (
    <div className="mx-2 mt-0.5 shrink-0 rounded-xl bg-slate-950/75 px-1.5 py-0.5 ring-1 ring-white/10 backdrop-blur">
      <div className="flex items-center gap-1.5">
        <div className="relative flex w-[3.6rem] flex-col items-center">
          <LiveRingGauge
            value={state.mental}
            max={state.maxMental}
            size={40}
            stroke={4}
            color={mentalColor}
          >
            <p className="text-[6px] font-bold text-slate-400">MENTAL</p>
            <p className="text-[11px] font-black leading-none tabular-nums text-white">
              {state.mental}
            </p>
          </LiveRingGauge>
          {state.mentalBarrier > 0 && (
            <p className="absolute -bottom-0.5 text-[8px] font-black tabular-nums text-teal-200">
              🛡{state.mentalBarrier}
            </p>
          )}
          {preview && (
            <div className="absolute -right-1 top-0 flex flex-col gap-0.5">
              <DeltaPill value={preview.mentalDelta} label="M" />
              <DeltaPill value={preview.barrierDelta} label="B" />
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
          <div className="relative flex items-center gap-1">
            <LiveRingGauge
              value={Math.min(100, state.voltage)}
              max={100}
              size={36}
              stroke={4}
              color="#e879f9"
            >
              <p className="text-[9px] font-black tabular-nums text-fuchsia-100">
                {state.voltage}
              </p>
            </LiveRingGauge>
            <div className="min-w-0">
              <p className="text-[7px] font-bold text-slate-400">VOLTAGE</p>
              <p className="text-[10px] font-black tabular-nums text-fuchsia-200">
                +{voltageBonus.toFixed(1)}
              </p>
              {preview && <DeltaPill value={preview.voltageDelta} />}
            </div>
          </div>

          {!state.centerBurstUsed && (
            <button
              type="button"
              disabled={busy || !yellReady}
              onClick={() => {
                unlockAudio()
                playUlt()
                onCenterBurst()
              }}
              title="AP0でCENTER固有を1.8倍発動（1ライブ1回）"
              className={[
                'min-h-8 shrink-0 rounded-lg px-2 text-[9px] font-black ring-1 transition',
                yellReady
                  ? 'bg-amber-300 text-slate-950 ring-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.7)]'
                  : 'bg-slate-900/80 text-slate-500 ring-white/10',
              ].join(' ')}
            >
              {yellReady ? '必殺' : `${state.yellGauge}%`}
            </button>
          )}
        </div>

        <div className="relative flex w-[3.6rem] flex-col items-center">
          <LiveRingGauge
            value={state.ap}
            max={Math.max(state.turnAp, state.ap, 1)}
            size={40}
            stroke={4}
            color="#38bdf8"
          >
            <p className="text-[6px] font-bold text-slate-400">AP</p>
            <p className="text-[11px] font-black leading-none tabular-nums text-white">
              {state.ap}
              <span className="text-[8px] text-slate-400">/{state.turnAp}</span>
            </p>
          </LiveRingGauge>
          {preview && (
            <div className="absolute -left-1 top-0 flex flex-col gap-0.5">
              <DeltaPill value={preview.apDelta} />
              {preview.nextTurnApDelta !== 0 && (
                <DeltaPill value={preview.nextTurnApDelta} label="次T" />
              )}
            </div>
          )}
          {state.nextTurnApPenalty > 0 && (
            <span className="absolute -right-0.5 top-0 rounded bg-red-500 px-1 text-[8px] font-black text-white">
              次-{state.nextTurnApPenalty}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
