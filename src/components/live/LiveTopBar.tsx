import { useEffect, useState } from 'react'
import type { ExplorationState, RelicDefinition } from '../../types/game.ts'
import { isStageFxEnabled, setStageFxEnabled } from '../../logic/fxSettings.ts'
import {
  isSoundEnabled,
  playTap,
  setSoundEnabled,
  unlockAudio,
} from '../../logic/soundEngine.ts'
import { PartySizeBadges } from '../PartySizeBadges.tsx'
import { DebugToggleChip } from '../DebugBar.tsx'

interface LiveTopBarProps {
  state: ExplorationState
  deckTotal: number
  onOpenDeck: () => void
  onPeekMap?: () => void
  devOpen?: boolean
  onToggleDev?: () => void
}

function RelicIcon({ relic }: { relic: RelicDefinition }) {
  const isBoss = relic.tier === 'boss'
  const initial = relic.name.slice(0, 1)
  return (
    <button
      type="button"
      title={`${relic.name}\n${relic.description}`}
      className={[
        'flex h-7 w-7 shrink-0 items-center justify-center text-[10px] font-black ring-1 transition hover:scale-110',
        isBoss
          ? 'rounded-lg bg-gradient-to-br from-amber-400 to-rose-500 text-slate-950 ring-amber-200'
          : 'rounded-full bg-slate-800 text-sky-100 ring-sky-400/40',
      ].join(' ')}
    >
      {initial}
    </button>
  )
}

/** Slay the Spire風トップバー＆レリック列 */
export function LiveTopBar({
  state,
  deckTotal,
  onOpenDeck,
  onPeekMap,
  devOpen = false,
  onToggleDev,
}: LiveTopBarProps) {
  const [soundOn, setSoundOn] = useState(isSoundEnabled)
  const [fxOn, setFxOn] = useState(isStageFxEnabled)

  useEffect(() => {
    setSoundOn(isSoundEnabled())
    setFxOn(isStageFxEnabled())
  }, [])

  return (
    <div className="shrink-0 overflow-hidden border-b border-white/10 bg-slate-950/80 px-2 py-1 backdrop-blur">
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold tabular-nums text-slate-200">
        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-black text-amber-200 ring-1 ring-white/10">
          B{state.floor}F
          {state.isBoss ? ' BOSS' : state.routeType === 'elite_stage' ? ' ELITE' : ''}
        </span>
        <span className="rounded bg-black/40 px-1.5 py-0.5">
          STA {state.stamina}/{state.maxStamina}
        </span>
        <span className="rounded bg-black/40 px-1.5 py-0.5 text-pink-200">
          ♥ {state.tokimeki}
        </span>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          <button
            type="button"
            onClick={onOpenDeck}
            className="rounded-md bg-slate-800 px-2 py-1 font-black text-slate-100 ring-1 ring-white/10"
          >
            デッキ {deckTotal}
          </button>
          {onPeekMap && (
            <button
              type="button"
              onClick={onPeekMap}
              className="rounded-md bg-slate-800 px-2 py-1 font-black ring-1 ring-white/10"
              title="マップ確認"
            >
              地図
            </button>
          )}
          <button
            type="button"
            aria-label={fxOn ? 'ステージ演出をオフ' : 'ステージ演出をオン'}
            title={fxOn ? '演出ON' : '演出OFF'}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-800 text-sm ring-1 ring-white/10"
            onClick={() => {
              unlockAudio()
              const next = !fxOn
              setStageFxEnabled(next)
              setFxOn(next)
              playTap()
            }}
          >
            {fxOn ? '✨' : '💤'}
          </button>
          <button
            type="button"
            aria-label={soundOn ? 'サウンドをオフ' : 'サウンドをオン'}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-800 text-sm ring-1 ring-white/10"
            onClick={() => {
              unlockAudio()
              const next = !soundOn
              setSoundEnabled(next)
              setSoundOn(next)
              if (next) playTap()
            }}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
          {onToggleDev && (
            <DebugToggleChip open={devOpen} onToggle={onToggleDev} />
          )}
        </div>
      </div>
      <div className="scrollbar-none mt-0.5 flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
        <div className="flex min-w-0 shrink gap-1 pl-1">
          {state.relics.length === 0 ? (
            <span className="whitespace-nowrap px-0.5 text-[9px] text-slate-500">
              レリックなし
            </span>
          ) : (
            state.relics.map((relic) => <RelicIcon key={relic.id} relic={relic} />)
          )}
        </div>
        <div className="ml-auto shrink-0">
          <PartySizeBadges
            unitSize={state.unit.length}
            stageSlotLimit={state.stageSlotLimit}
            compact
          />
        </div>
      </div>
    </div>
  )
}
