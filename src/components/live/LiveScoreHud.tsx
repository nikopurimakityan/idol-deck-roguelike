import { BALANCE_CONFIG } from '../../data/balanceConfig.ts'
import type { CardPlayPreview } from '../../logic/battleEngine.ts'
import { calcScorePercent, nextRankGoal } from '../../logic/floorRules.ts'
import {
  anthemEffectLabel,
  currentTurnNumber,
  spotlightPartLabel,
} from '../../logic/liveBoosts.ts'
import { VOLTAGE_BONUS_PER_10 } from '../../logic/scoreEngine.ts'
import {
  isSoloSupportScoreBoostActive,
  SOLO_SUPPORT_SCORE_MULT,
} from '../../logic/unitBuilder.ts'
import type { ExplorationState, SpotlightPart } from '../../types/game.ts'
import { PART_MATCH_MULT, TURNS_PER_LIVE } from '../../types/game.ts'
import { CountUpScore } from '../LiveEffects.tsx'
import { formatMult } from '../format.ts'
import { tagLabel } from '../tagLabels.ts'
import { DeltaPill } from './DeltaPill.tsx'
import { LiveRingGauge } from './LiveRingGauge.tsx'

const PART_COLOR: Record<SpotlightPart, string> = {
  vocal: '#fb7185',
  dance: '#22d3ee',
  visual: '#fbbf24',
  all: '#e2e8f0',
}

interface LiveScoreHudProps {
  state: ExplorationState
  preview?: CardPlayPreview | null
}

function BuffBadge({
  label,
  detail,
  tone,
}: {
  label: string
  detail: string
  tone: string
}) {
  return (
    <span
      title={detail}
        className={`inline-flex shrink-0 items-center truncate rounded-full px-1.5 py-0.5 text-[9px] font-black tabular-nums ring-1 ${tone}`}
    >
      {label}
    </span>
  )
}

/** スコア＆円形ターンHUD＋バフバッジ */
export function LiveScoreHud({ state, preview = null }: LiveScoreHudProps) {
  const turnNumber = currentTurnNumber(state.remainingTurns)
  const part = state.partForecast[turnNumber - 1] ?? 'all'
  const displayPart = preview?.nextPart ?? part
  const scorePercent = calcScorePercent(state.score, state.targetScore)
  const fever = state.isTargetCleared || state.score >= state.targetScore
  const nextRank = fever ? nextRankGoal(scorePercent) : null
  const ssPercent = BALANCE_CONFIG.overkill.ranks.SS.minPercent
  const barRatio = Math.min(100, Math.round((state.score / Math.max(1, state.targetScore)) * 100))
  const previewScore = preview?.canPlay ? Math.max(0, state.score + preview.scoreDelta) : state.score
  const previewBarRatio = Math.min(
    100,
    Math.round((previewScore / Math.max(1, state.targetScore)) * 100),
  )
  const ssMarker = Math.min(100, Math.round((100 / ssPercent) * 100))
  const partMultPct = Math.round(PART_MATCH_MULT * 100)
  const center = state.unit.find((member) => member.id === state.centerMemberId)
  const voltageBonus =
    Math.floor(Math.max(0, state.voltage) / 10) * VOLTAGE_BONUS_PER_10
  const displayMode = preview?.nextStageMode ?? state.stageMode

  return (
    <div className="shrink-0 px-2 pt-1">
      <div className="flex items-start gap-2">
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <LiveRingGauge
              value={TURNS_PER_LIVE - state.remainingTurns + 1}
              max={TURNS_PER_LIVE}
              size={52}
              stroke={5}
              color={PART_COLOR[displayPart]}
            >
              <p className="text-[8px] font-bold text-slate-400">TURN</p>
              <p className="text-lg font-black leading-none tabular-nums text-white">
                {state.remainingTurns}
              </p>
            </LiveRingGauge>
            <div className="pointer-events-none absolute inset-0">
              {state.partForecast.map((forecast, index) => {
                const shown =
                  preview?.nextPart && index === turnNumber - 1 ? preview.nextPart : forecast
                const angle = -90 + (360 / TURNS_PER_LIVE) * (index + 0.5)
                const rad = (angle * Math.PI) / 180
                const x = 26 + Math.cos(rad) * 23
                const y = 26 + Math.sin(rad) * 23
                return (
                  <span
                    key={`seg-${index}`}
                    className={[
                      'absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/40',
                      preview?.nextPart && index === turnNumber - 1 ? 'scale-150' : '',
                    ].join(' ')}
                    style={{ left: x, top: y, backgroundColor: PART_COLOR[shown] }}
                  />
                )
              })}
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-[9px] font-bold text-slate-400">注目パート</p>
            <p
              className={[
                'truncate text-xs font-black text-white',
                preview?.nextPart ? 'ring-1 ring-cyan-300/60 rounded px-1' : '',
              ].join(' ')}
            >
              {spotlightPartLabel(displayPart) === 'Vo'
                ? 'ボーカル'
                : spotlightPartLabel(displayPart) === 'Da'
                  ? 'ダンス'
                  : spotlightPartLabel(displayPart) === 'Vi'
                    ? 'ビジュアル'
                    : 'ALL'}{' '}
              <span style={{ color: PART_COLOR[displayPart] }}>{partMultPct}%</span>
            </p>
            {center && (
              <p className="text-[8px] font-bold text-amber-200/80">
                CENTER {tagLabel(center.attribute)}
              </p>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-end justify-between gap-1">
            <div>
              <p className="text-[9px] font-bold tracking-wide text-slate-400">SCORE</p>
              <p className="text-xl font-black leading-none text-white sm:text-2xl">
                <CountUpScore value={state.score} />
              </p>
              <div className="mt-0.5 h-4">
                {preview && preview.canPlay && preview.scoreDelta > 0 && (
                  <DeltaPill value={preview.scoreDelta} emphasize />
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-[9px] tabular-nums text-slate-400">目標 {state.targetScore}</p>
              <p
                className={`text-xs font-black tabular-nums ${fever ? 'text-amber-300' : 'text-slate-200'}`}
              >
                {scorePercent}%{fever ? ' OVER' : ''}
              </p>
            </div>
          </div>
          <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-slate-950 ring-1 ring-white/10">
            {preview && preview.canPlay && previewBarRatio > barRatio && (
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-cyan-300/35"
                style={{ width: `${previewBarRatio}%` }}
              />
            )}
            <div
              className={[
                'relative h-full rounded-full transition-all duration-500',
                fever
                  ? 'bg-[linear-gradient(90deg,#fbbf24,#f472b6,#34d399)]'
                  : 'bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-300',
              ].join(' ')}
              style={{ width: `${Math.min(100, barRatio)}%` }}
            />
            <span
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[8px] text-amber-200"
              style={{ left: `${ssMarker}%` }}
              title={`SSライン ${ssPercent}%`}
            >
              ★
            </span>
          </div>
          {fever && nextRank && (
            <p className="mt-0.5 text-[8px] font-bold text-amber-100/80">
              Rank {nextRank.rank} まであと{' '}
              {Math.max(0, Math.ceil((state.targetScore * nextRank.percent) / 100) - state.score)}
            </p>
          )}
        </div>
      </div>

      {/* 高さ固定1行：折り返しによる縦シフトを防止 */}
      <div className="scrollbar-none mt-1 flex h-7 items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap">
        <BuffBadge
          label={`輝き ${state.focus}`}
          detail="アピール基礎点に加算される輝き"
          tone="bg-sky-500/20 text-sky-100 ring-sky-300/40"
        />
        {preview && <DeltaPill value={preview.focusDelta} label="輝き" />}
        {isSoloSupportScoreBoostActive(state) && (
          <BuffBadge
            label={`♪ ソロ応援補正 +${Math.round((SOLO_SUPPORT_SCORE_MULT - 1) * 100)}%`}
            detail="出場1人かつ固有がアピール以外のとき、獲得スコア×1.25。仲間加入で解除"
            tone="bg-pink-500/25 text-pink-50 ring-pink-300/50"
          />
        )}
        {voltageBonus > 0 && (
          <BuffBadge
            label={`Volt倍率 +${voltageBonus.toFixed(1)}`}
            detail={`ボルテージ${state.voltage}（10ごとに+0.2）`}
            tone="bg-fuchsia-500/20 text-fuchsia-100 ring-fuchsia-300/40"
          />
        )}
        {state.turnMultBonus > 0 && (
          <BuffBadge
            label={`今T +${state.turnMultBonus.toFixed(1)}`}
            detail="今ターンのアピール倍率ボーナス"
            tone="bg-rose-500/20 text-rose-100 ring-rose-300/40"
          />
        )}
        {state.nextAppealMult > 1 && (
          <BuffBadge
            label={`次アピール ×${state.nextAppealMult}`}
            detail="次のアピールに乗算"
            tone="bg-amber-500/20 text-amber-100 ring-amber-300/40"
          />
        )}
        {(displayMode === 'high_tension' || state.stageMode === 'high_tension') && (
          <BuffBadge
            label="ハイテンション"
            detail="スコア×1.4 / ターン終了時メンタル-10"
            tone={[
              'bg-orange-500/25 text-orange-100 ring-orange-300/50',
              preview?.nextStageMode === 'high_tension' ? 'ring-2 ring-cyan-300' : '',
            ].join(' ')}
          />
        )}
        {(displayMode === 'cool' || state.stageMode === 'cool') && (
          <BuffBadge
            label="クール"
            detail="切替時AP+2"
            tone={[
              'bg-cyan-500/20 text-cyan-100 ring-cyan-300/40',
              preview?.nextStageMode === 'cool' ? 'ring-2 ring-cyan-200' : '',
            ].join(' ')}
          />
        )}
        {preview?.nextStageMode === 'none' && state.stageMode !== 'none' && (
          <BuffBadge
            label="モード解除予告"
            detail="選択中カードでステージモードが解除されます"
            tone="bg-slate-500/30 text-slate-100 ring-slate-300/40 ring-2"
          />
        )}
        {state.mentalBarrier > 0 && (
          <BuffBadge
            label={`🛡${state.mentalBarrier}`}
            detail="メンタルバリア"
            tone="bg-teal-500/20 text-teal-100 ring-teal-300/40"
          />
        )}
        {state.beliefThisTurn && (
          <BuffBadge
            label="ビリーフ"
            detail="このターンのダメージ無効"
            tone="bg-emerald-500/20 text-emerald-100 ring-emerald-300/40"
          />
        )}
        {state.unitPassiveMult > 0 && (
          <BuffBadge
            label={`編成 ${formatMult(state.unitPassiveMult)}`}
            detail="発動中の編成シナジー倍率合計"
            tone="bg-amber-300/15 text-amber-100 ring-amber-200/30"
          />
        )}
        {state.activeAnthems.map((anthem, index) => (
          <BuffBadge
            key={`${anthem.cardId}-${index}`}
            label={`♪${anthem.name}`}
            detail={anthemEffectLabel(anthem.effect)}
            tone="bg-violet-500/20 text-violet-100 ring-violet-300/40"
          />
        ))}
        {state.activeImitations.map((im) => (
          <BuffBadge
            key={im.id}
            label={`◇${im.storedScore}`}
            detail={`${im.name} 蓄積${im.storedScore} ×${im.releaseMult}`}
            tone="bg-indigo-500/20 text-indigo-100 ring-indigo-300/40"
          />
        ))}
        {preview && preview.imitationStoredDelta !== 0 && (
          <DeltaPill value={preview.imitationStoredDelta} label="◇蓄積" />
        )}
      </div>
    </div>
  )
}
