import { useEffect, useState, type MutableRefObject } from 'react'
import { findItemById } from '../../data/index.ts'
import type { CardPlayPreview, LiveEffect } from '../../logic/battleEngine.ts'
import { resolveMaxHandSize } from '../../logic/cardOps.ts'
import { evaluateUnitPassives } from '../../logic/unitBuilder.ts'
import { unlockAudio } from '../../logic/soundEngine.ts'
import type { ExplorationState } from '../../types/game.ts'
import { MAX_ITEM_SLOTS } from '../../types/game.ts'
import { SynergyPassiveList } from '../SynergyPassiveList.tsx'
import { FanHandArea } from './FanHandArea.tsx'

interface LiveHandPanelProps {
  state: ExplorationState
  effect: LiveEffect | null
  busy: boolean
  selectedCardId: string | null
  preview: CardPlayPreview | null
  confirmPlayRef?: MutableRefObject<(() => void) | null>
  onFeedback?: (message: string | null) => void
  onSelectCard: (instanceId: string | null) => void
  onPlayCard: (instanceId: string, targetInstanceId?: string) => void
  onUseItem: (slotIndex: number) => void
  onOpenDeck: () => void
  onPlayDragReady?: (ready: boolean) => void
}

/** 手札エリア＋アイテム／ログ／山札確認フッター */
export function LiveHandPanel({
  state,
  effect,
  busy,
  selectedCardId,
  preview,
  confirmPlayRef,
  onFeedback,
  onSelectCard,
  onPlayCard,
  onUseItem,
  onOpenDeck,
  onPlayDragReady,
}: LiveHandPanelProps) {
  const [targetSourceId, setTargetSourceId] = useState<string | null>(null)
  const [showSynergy, setShowSynergy] = useState(false)
  const [showLog, setShowLog] = useState(false)

  const playLimit = state.maxPlayCards
  const passives = evaluateUnitPassives(state.unit)

  useEffect(() => {
    if (busy) setTargetSourceId(null)
  }, [busy])

  return (
    <div className="relative shrink-0 overflow-hidden border-t border-white/10 bg-slate-950/85 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur">
      {targetSourceId && (
        <p className="mb-0.5 px-2 text-center text-[10px] font-bold text-amber-200">
          対象の手札を選んでください（再タップでキャンセル）
        </p>
      )}

      <FanHandArea
        state={state}
        busy={busy}
        selectedCardId={selectedCardId}
        preview={preview}
        targetSourceId={targetSourceId}
        confirmPlayRef={confirmPlayRef}
        onFeedback={onFeedback}
        onSelect={onSelectCard}
        onPlayCard={onPlayCard}
        onSetTargetSource={setTargetSourceId}
        onPlayDragReady={onPlayDragReady}
      />

      <div className="mt-0.5 flex items-center gap-1.5 px-2">
        <div className="flex min-w-0 flex-1 gap-1">
          {Array.from({ length: MAX_ITEM_SLOTS }, (_, index) => {
            const itemId = state.items[index]
            const item = itemId ? findItemById(itemId) : null
            return (
              <button
                key={`item-slot-${index}`}
                type="button"
                disabled={busy || !item}
                onClick={() => {
                  unlockAudio()
                  onUseItem(index)
                }}
                title={item?.description}
                className={[
                  'min-h-7 min-w-0 flex-1 truncate rounded-lg px-1 text-[9px] font-bold ring-1',
                  item
                    ? 'bg-sky-900/80 text-sky-100 ring-sky-400/40'
                    : 'bg-slate-900/60 text-slate-500 ring-white/10',
                ].join(' ')}
              >
                {item ? item.name : `枠${index + 1}`}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            setShowLog((value) => !value)
            setShowSynergy(false)
          }}
          className="shrink-0 rounded-lg bg-slate-800 px-2 py-1 text-[9px] font-black ring-1 ring-white/10"
        >
          ログ
        </button>
        <button
          type="button"
          onClick={() => {
            setShowSynergy((value) => !value)
            setShowLog(false)
          }}
          className="shrink-0 rounded-lg bg-slate-800 px-2 py-1 text-[9px] font-black ring-1 ring-white/10"
        >
          シナジー
        </button>
        <button
          type="button"
          onClick={onOpenDeck}
          className="shrink-0 whitespace-nowrap rounded-lg bg-slate-800 px-2 py-1 text-[9px] font-black ring-1 ring-white/10"
        >
          山札 {state.drawPile.length}
        </button>
      </div>

      {showLog && (
        <div className="mx-2 mt-0.5 max-h-14 space-y-0.5 overflow-y-auto rounded-lg bg-black/50 px-2 py-1 ring-1 ring-white/10">
          {(effect?.battleLog?.length ? effect.battleLog : state.lastBattleLog).length === 0 ? (
            <p className="text-[9px] text-slate-500">ログなし</p>
          ) : (
            (effect?.battleLog?.length ? effect.battleLog : state.lastBattleLog).map((line, index) => (
              <p key={`log-${index}`} className="text-[9px] font-bold text-orange-100">
                {line}
              </p>
            ))
          )}
        </div>
      )}
      {showSynergy && (
        <div className="mx-2 mt-0.5 max-h-16 overflow-y-auto rounded-lg bg-black/50 px-2 py-1 ring-1 ring-white/10">
          {passives.length === 0 ? (
            <p className="text-[9px] text-slate-500">発動シナジーなし</p>
          ) : (
            <SynergyPassiveList passives={passives} compact />
          )}
        </div>
      )}
      <p className="mt-0.5 px-2 pb-0.5 text-center text-[8px] tabular-nums text-slate-500">
        手札 {state.hand.length}/{resolveMaxHandSize(state)} · 除外 {state.exhaustedPile.length}
        {playLimit > 0 ? ` · 制限 ${state.cardsPlayedThisTurn}/${playLimit}` : ''}
      </p>
    </div>
  )
}
