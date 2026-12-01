import { useEffect, useState } from 'react'
import type { EventChoiceResolution } from '../logic/eventEngine.ts'
import {
  GREAT_SUCCESS_TOKIMEKI,
  previewChoiceRate,
  summarizeEffects,
} from '../logic/eventEngine.ts'
import { playDiceResult, playDiceRoll, playSelect, unlockAudio } from '../logic/soundEngine.ts'
import { survivalStatuses } from '../logic/survivalRules.ts'
import type { EventChoice, EventDefinition, ExplorationState } from '../types/game.ts'

interface EventViewProps {
  state: ExplorationState
  event: EventDefinition
  resolution: EventChoiceResolution | null
  onChoose: (choiceId: string) => void
  onContinue: () => void
  onPeekMap?: () => void
}

const TAG_SHORT = { vocal: 'Vo', dance: 'Da', visual: 'Vi' } as const

/** 探索イベント画面。選択肢→出目結果→ステージ or リザルト */
export function EventView({
  state,
  event,
  resolution,
  onChoose,
  onContinue,
  onPeekMap,
}: EventViewProps) {
  const displayState = resolution?.state ?? state
  const statuses = survivalStatuses(displayState.stamina, displayState.mental)

  return (
    <section className="flex min-h-svh flex-col gap-4 p-3 pb-8" aria-labelledby="event-title">
      <header className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-xl font-black">B{displayState.floor}F 探索</h1>
          <div className="flex items-center gap-2">
            {onPeekMap && (
              <button
                type="button"
                className="rounded-lg bg-slate-800 px-2 py-1 text-xs font-bold"
                onClick={onPeekMap}
              >
                🗺️ マップ
              </button>
            )}
            <p className="text-sm text-slate-300">トキメキ {displayState.tokimeki}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Gauge label="スタミナ" value={displayState.stamina} max={displayState.maxStamina} barClass="bg-emerald-400" />
          <Gauge label="メンタル" value={displayState.mental} max={displayState.maxMental} barClass="bg-sky-400" />
        </div>
        <div className="flex flex-wrap gap-1">
          {statuses.map((status) => (
            <span key={status.id} className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px]">
              {status.label}
            </span>
          ))}
        </div>
      </header>

      <div className="rounded-2xl bg-slate-900 p-4">
        <p className="text-xs font-bold tracking-wide text-pink-300">EXPLORATION EVENT</p>
        <h2 id="event-title" className="mt-1 text-2xl font-black">
          {event.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{event.description}</p>
      </div>

      {!resolution ? (
        <div className="space-y-3">
          <h3 className="font-bold">どうする？</h3>
          {event.choices.map((choice) => (
            <ChoiceButton key={choice.id} state={state} choice={choice} onChoose={onChoose} />
          ))}
        </div>
      ) : (
        <ResolutionPanel resolution={resolution} onContinue={onContinue} />
      )}
    </section>
  )
}

function ChoiceButton({
  state,
  choice,
  onChoose,
}: {
  state: ExplorationState
  choice: EventChoice
  onChoose: (choiceId: string) => void
}) {
  const rate = previewChoiceRate(state, choice)

  return (
    <button
      type="button"
      className="w-full rounded-2xl bg-slate-900 p-3 text-left touch-manipulation ring-1 ring-white/10 active:scale-[0.99]"
      onClick={() => {
        unlockAudio()
        playSelect()
        onChoose(choice.id)
      }}
    >
      <p className="font-bold text-pink-200">{choice.label}</p>
      <p className="mt-1 text-sm text-slate-300">{choice.description}</p>
      {rate ? (
        <div className="mt-2 space-y-1 text-xs text-slate-200">
          <p className="font-bold text-amber-200">
            成功率 {rate.successRate}%（基本{rate.baseRate}% + {TAG_SHORT[rate.tag]} 編成・デッキ計{rate.tagCount}）
          </p>
          <p>成功: {summarizeEffects(choice.successEffects)}</p>
          <p>失敗: {summarizeEffects(choice.failureEffects ?? [])}</p>
          <p className="text-slate-400">大成功（出目1〜10）: さらにトキメキ+{GREAT_SUCCESS_TOKIMEKI}</p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-emerald-200">確定: {summarizeEffects(choice.successEffects)}</p>
      )}
    </button>
  )
}

function ResolutionPanel({
  resolution,
  onContinue,
}: {
  resolution: EventChoiceResolution
  onContinue: () => void
}) {
  const [shownRoll, setShownRoll] = useState(resolution.dice.outcome === 'guaranteed' ? 0 : 1)
  const [revealed, setRevealed] = useState(resolution.dice.outcome === 'guaranteed')

  useEffect(() => {
    if (resolution.dice.outcome === 'guaranteed') {
      setRevealed(true)
      return
    }
    setRevealed(false)
    playDiceRoll()
    let frame = 0
    const timer = window.setInterval(() => {
      frame += 1
      setShownRoll(Math.floor(Math.random() * 100) + 1)
      // 約0.4秒（50ms × 8）
      if (frame >= 8) {
        window.clearInterval(timer)
        setShownRoll(resolution.dice.roll)
        setRevealed(true)
        if (resolution.dice.outcome === 'great_success') playDiceResult('great')
        else if (resolution.dice.outcome === 'success') playDiceResult('success')
        else playDiceResult('fail')
      }
    }, 50)
    return () => window.clearInterval(timer)
  }, [resolution])

  const badge =
    resolution.dice.outcome === 'guaranteed'
      ? { label: '確定', className: 'bg-slate-600' }
      : resolution.dice.outcome === 'great_success'
        ? { label: '大成功！', className: 'bg-amber-400 text-slate-950' }
        : resolution.dice.outcome === 'success'
          ? { label: '成功', className: 'bg-emerald-500' }
          : { label: '失敗', className: 'bg-rose-500' }

  return (
    <div className="space-y-4 rounded-2xl bg-slate-900 p-4">
      {resolution.dice.outcome !== 'guaranteed' && (
        <div className="text-center">
          <p className="text-sm text-slate-400">1d100</p>
          <p
            className={`mt-1 text-5xl font-black ${revealed ? 'dice-pop text-amber-300' : 'text-slate-300'}`}
          >
            {shownRoll}
          </p>
          <p className="mt-1 text-xs text-slate-400">成功率 {resolution.dice.successRate}%</p>
        </div>
      )}

      <div className="flex justify-center">
        <span
          className={`rounded-full px-3 py-1 text-sm font-black ${badge.className} ${revealed ? 'dice-badge-bounce' : 'opacity-40'}`}
        >
          {badge.label}
        </span>
      </div>

      <p className="text-sm leading-relaxed text-slate-100">{resolution.resultText}</p>
      <DeltaList resolution={resolution} />

      <button
        type="button"
        className="min-h-12 w-full rounded-xl bg-pink-500 font-black text-white disabled:opacity-50"
        disabled={!revealed}
        onClick={onContinue}
      >
        {resolution.exhausted ? '探索終了（リザルトへ）' : 'マップへ戻る'}
      </button>
    </div>
  )
}

function DeltaList({ resolution }: { resolution: EventChoiceResolution }) {
  const { delta } = resolution
  const lines: string[] = []
  if (delta.stamina !== 0) lines.push(`スタミナ ${signed(delta.stamina)}`)
  if (delta.mental !== 0) lines.push(`メンタル ${signed(delta.mental)}`)
  if (delta.tokimeki !== 0) lines.push(`トキメキ ${signed(delta.tokimeki)}`)
  if (delta.gainedMemberNames.length > 0) {
    lines.push(`獲得: ${delta.gainedMemberNames.join('、')}`)
  }
  if (delta.addedCurseNames.length > 0) {
    lines.push(`お邪魔追加: ${delta.addedCurseNames.join('、')}`)
  }
  if (delta.removedCurseCount > 0) {
    lines.push(`お邪魔除去 ×${delta.removedCurseCount}`)
  }
  if (lines.length === 0) {
    lines.push('ステータス変化なし')
  }
  return (
    <ul className="space-y-1 text-sm text-slate-300">
      {lines.map((line) => (
        <li key={line}>・{line}</li>
      ))}
    </ul>
  )
}

function Gauge({
  label,
  value,
  max,
  barClass,
}: {
  label: string
  value: number
  max: number
  barClass: string
}) {
  const ratio = Math.min(100, Math.round((value / max) * 100))
  return (
    <div className="rounded-xl bg-slate-900 px-2 py-2">
      <div className="mb-1 flex justify-between text-[11px] text-slate-400">
        <span>{label}</span>
        <span>
          {value}/{max}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full ${barClass}`} style={{ width: `${ratio}%` }} />
      </div>
    </div>
  )
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}
