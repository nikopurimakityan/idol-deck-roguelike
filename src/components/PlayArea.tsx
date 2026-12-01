import { useEffect, useMemo, useRef, useState } from 'react'
import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import type { LiveEffect } from '../logic/battleEngine.ts'
import { previewCardPlay } from '../logic/battleEngine.ts'
import { resolvePlayCost } from '../logic/cardOps.ts'
import { resolveSkillRuntime } from '../logic/effectHelpers.ts'
import { calcScorePercent } from '../logic/floorRules.ts'
import { currentTurnNumber } from '../logic/liveBoosts.ts'
import { awakeningOf } from '../logic/rosterEngine.ts'
import {
  playCardPlay,
  playClear,
  playCutin,
  playShuffle,
  playUlt,
  playWarning,
  unlockAudio,
} from '../logic/soundEngine.ts'
import { troublesForTurn } from '../logic/venueTrouble.ts'
import type { ExplorationState } from '../types/game.ts'
import { DeckViewModal } from './DeckViewModal.tsx'
import { LiveEffects } from './LiveEffects.tsx'
import { CardDetailTooltip } from './live/CardDetailTooltip.tsx'
import { LiveDashboard } from './live/LiveDashboard.tsx'
import { LiveHandPanel } from './live/LiveHandPanel.tsx'
import { LiveScoreHud } from './live/LiveScoreHud.tsx'
import { LiveStageView } from './live/LiveStageView.tsx'
import { LiveTopBar } from './live/LiveTopBar.tsx'

interface PlayAreaProps {
  state: ExplorationState
  effect: LiveEffect | null
  onPlayCard: (instanceId: string, targetInstanceId?: string) => void
  onUseItem: (slotIndex: number) => void
  onEndTurn: () => void
  onClaimClear: () => void
  onCenterBurst: () => void
  onPeekMap?: () => void
  devOpen?: boolean
  onToggleDev?: () => void
}

/** ライブステージ風プレイ画面（100dvh 完全固定・スクロールバー非出現） */
export function PlayArea({
  state,
  effect,
  onPlayCard,
  onUseItem,
  onEndTurn,
  onClaimClear,
  onCenterBurst,
  onPeekMap,
  devOpen = false,
  onToggleDev,
}: PlayAreaProps) {
  const [spotlight, setSpotlight] = useState(state.lastPlayedColor ?? '#1e293b')
  const [deckOpen, setDeckOpen] = useState(false)
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [playFeedback, setPlayFeedback] = useState<string | null>(null)
  const [dropReady, setDropReady] = useState(false)
  const confirmPlayRef = useRef<(() => void) | null>(null)
  const busy = effect !== null

  const awakeningMap = useMemo(() => {
    const map: Record<string, number> = {}
    for (const member of state.unit) {
      map[member.id] = awakeningOf(state, member.id)
    }
    return map
  }, [state])

  const stageColors = useMemo(() => state.unit.map((member) => member.color), [state.unit])
  const deckTotal =
    state.drawPile.length +
    state.hand.length +
    state.discardPile.length +
    state.exhaustedPile.length

  const preview = useMemo(() => {
    if (!selectedCardId) return null
    return previewCardPlay(state, selectedCardId)
  }, [state, selectedCardId])

  const selectedCard = useMemo(
    () => state.hand.find((card) => card.instanceId === selectedCardId) ?? null,
    [state.hand, selectedCardId],
  )

  const selectedRuntime = selectedCard
    ? resolveSkillRuntime(selectedCard.definition, selectedCard.upgraded)
    : null
  const selectedCost =
    selectedCard && selectedRuntime
      ? resolvePlayCost(selectedCard, selectedRuntime, state)
      : 0
  const selectedDiscounted =
    selectedCard && selectedRuntime ? selectedCost < selectedRuntime.cost : false

  const fever = state.isTargetCleared || state.score >= state.targetScore
  const isFinalTurn = state.remainingTurns <= 1
  const endTurnLabel = isFinalTurn
    ? fever
      ? 'ライブ完走！'
      : '最終ターン終了'
    : 'SKIP'

  useEffect(() => {
    if (state.lastPlayedColor) setSpotlight(state.lastPlayedColor)
  }, [state.lastPlayedColor, state.lastPlayedMemberId])

  const warnedTurn = useRef<number | null>(null)
  const clearSoundPlayed = useRef(false)
  const ssSoundPlayed = useRef(false)

  useEffect(() => {
    if (!effect) return
    unlockAudio()
    if (effect.comboCount > 0) playCardPlay(effect.category)
    if (effect.isCenterBurst) playUlt()
    else if (effect.isUnique || effect.isUr) playCutin()
    if (effect.feverReached) playCutin()
    if (effect.cleared) {
      const percent = calcScorePercent(state.score, state.targetScore)
      playClear(percent >= BALANCE_CONFIG.overkill.ranks.SS.minPercent)
    }
  }, [effect, state.score, state.targetScore])

  useEffect(() => {
    const turnNumber = currentTurnNumber(state.remainingTurns)
    const nowTroubles = troublesForTurn(state.troubleSchedule, turnNumber)
    if (nowTroubles.length === 0) return
    if (warnedTurn.current === turnNumber) return
    warnedTurn.current = turnNumber
    unlockAudio()
    playWarning()
  }, [state.remainingTurns, state.troubleSchedule])

  useEffect(() => {
    const percent = calcScorePercent(state.score, state.targetScore)
    const ssPercent = BALANCE_CONFIG.overkill.ranks.SS.minPercent
    if (!clearSoundPlayed.current && (state.isTargetCleared || percent >= 100)) {
      clearSoundPlayed.current = true
      unlockAudio()
      playClear(false)
    }
    if (!ssSoundPlayed.current && percent >= ssPercent) {
      ssSoundPlayed.current = true
      clearSoundPlayed.current = true
      unlockAudio()
      playClear(true)
    }
  }, [state.isTargetCleared, state.score, state.targetScore])

  useEffect(() => {
    if (busy) {
      setSelectedCardId(null)
      setDropReady(false)
      return
    }
    if (selectedCardId && !state.hand.some((card) => card.instanceId === selectedCardId)) {
      setSelectedCardId(null)
    }
  }, [busy, state.hand, selectedCardId])

  return (
    <section
      className="relative mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-lg flex-col overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse 80% 40% at 50% 12%, ${spotlight}66, transparent 65%),
          radial-gradient(circle at 12% 8%, #fda4af33, transparent 32%),
          radial-gradient(circle at 88% 10%, #67e8f933, transparent 32%),
          linear-gradient(180deg, #020617 0%, #0f172a 55%, #020617 100%)
        `,
      }}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest('[data-hand-root]')) return
        if ((event.target as HTMLElement).closest('[data-card-tooltip]')) return
        if ((event.target as HTMLElement).closest('[data-stage-actions]')) return
        if (selectedCardId) setSelectedCardId(null)
      }}
    >
      <LiveEffects effect={effect} targetScore={state.targetScore} stageColors={stageColors} />

      <LiveTopBar
        state={state}
        deckTotal={deckTotal}
        onOpenDeck={() => setDeckOpen(true)}
        onPeekMap={onPeekMap}
        devOpen={devOpen}
        onToggleDev={onToggleDev}
      />
      <LiveScoreHud state={state} preview={preview} />

      <div className="relative mx-0 min-h-0 flex-1 overflow-hidden">
        <LiveStageView
          state={state}
          effect={effect}
          awakeningMap={awakeningMap}
          dropReady={dropReady}
        />
        {selectedCard && (
          <div
            data-card-tooltip
            className="pointer-events-none absolute inset-x-2 bottom-12 z-20"
          >
            <div className="pointer-events-auto">
              <CardDetailTooltip
                card={selectedCard}
                displayCost={selectedCost}
                costDiscounted={selectedDiscounted}
                preview={preview}
                feedback={playFeedback}
                canConfirm={Boolean(preview?.canPlay)}
                onConfirm={() => confirmPlayRef.current?.()}
                onCancel={() => setSelectedCardId(null)}
              />
            </div>
          </div>
        )}
        <div
          data-stage-actions
          className="absolute bottom-2 right-3 z-20 flex flex-col items-end gap-1"
        >
          {fever && (
            <button
              type="button"
              disabled={busy}
              onClick={onClaimClear}
              className="min-h-8 rounded-lg bg-amber-300 px-2.5 text-[10px] font-black text-slate-950 shadow-lg ring-1 ring-amber-100"
            >
              クリア
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              unlockAudio()
              playShuffle()
              onEndTurn()
            }}
            className={[
              'min-h-9 rounded-lg px-3 text-[11px] font-black text-slate-950 shadow-lg ring-1',
              isFinalTurn && fever
                ? 'bg-amber-200 ring-amber-400'
                : 'bg-slate-100 ring-white/40',
            ].join(' ')}
          >
            {endTurnLabel}
          </button>
        </div>
      </div>

      <LiveDashboard
        state={state}
        busy={busy}
        preview={preview}
        onCenterBurst={onCenterBurst}
      />
      <div data-hand-root className="relative z-10 mt-1 shrink-0 overflow-hidden">
        <LiveHandPanel
          state={state}
          effect={effect}
          busy={busy}
          selectedCardId={selectedCardId}
          preview={preview}
          confirmPlayRef={confirmPlayRef}
          onFeedback={setPlayFeedback}
          onSelectCard={setSelectedCardId}
          onPlayCard={onPlayCard}
          onUseItem={onUseItem}
          onOpenDeck={() => setDeckOpen(true)}
          onPlayDragReady={setDropReady}
        />
      </div>

      {deckOpen && <DeckViewModal state={state} onClose={() => setDeckOpen(false)} />}

      {effect && (effect.cleared || effect.failed) && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden bg-black/25 p-4">
          <div
            className="score-pop max-w-sm rounded-2xl px-6 py-5 text-center shadow-2xl ring-1 ring-white/30"
            style={{
              background: `linear-gradient(145deg, ${effect.color ?? '#334155'}cc, #0f172acc)`,
            }}
          >
            {effect.cleared && (
              <p className="text-lg font-black tracking-widest text-amber-200">LIVE CLEAR!</p>
            )}
            {effect.failed && (
              <p className="text-lg font-black text-rose-200">
                {effect.exhausted ? 'スタミナ切れ…' : 'ライブ失敗…'}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
