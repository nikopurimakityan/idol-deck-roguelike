import { useState } from 'react'
import type { SchoolId } from '../data/schools.ts'
import type { AutoPlayScope, AutoPlaySpeed } from '../hooks/useAutoPlay.ts'
import type {
  BatchAutoPlayConfig,
  BatchSchoolChoice,
} from '../hooks/useBatchAutoPlay.ts'
import { isDebugUiEnabled } from '../logic/debugAccess.ts'
import type { RunAction } from '../logic/runReducer.ts'
import { MAIN_CLEAR_FLOOR } from '../logic/routeManager.ts'
import { DebugBatchPanel } from './DebugBatchPanel.tsx'

interface DebugBarProps {
  inLive: boolean
  currentFloor: number
  dispatch: (action: RunAction) => void
  /** ライブ中はトグルをトップバーへ移すためボタン非表示 */
  hideToggle?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  autoPlayEnabled?: boolean
  autoPlaySpeed?: AutoPlaySpeed
  autoPlayScope?: AutoPlayScope
  onAutoPlayEnabledChange?: (enabled: boolean) => void
  onAutoPlaySpeedChange?: (speed: AutoPlaySpeed) => void
  onAutoPlayScopeChange?: (scope: AutoPlayScope) => void
  batch?: BatchAutoPlayConfig
  defaultPartySize?: 1 | 2 | 3 | 4
  defaultTourRank?: number
  defaultSchoolId?: SchoolId
  onBatchStart?: (config: {
    total: number
    partySize: 1 | 2 | 3 | 4
    tourRank: number
    schoolChoice: BatchSchoolChoice
  }) => void
  onBatchStop?: () => void
}

/** DEVトグルチップ（トップバー埋め込み用） */
export function DebugToggleChip({
  open,
  onToggle,
  className = '',
}: {
  open: boolean
  onToggle: () => void
  className?: string
}) {
  if (!isDebugUiEnabled()) return null
  return (
    <button
      type="button"
      onClick={onToggle}
      className={[
        'rounded-md px-2 py-1 text-[10px] font-black ring-1',
        open
          ? 'bg-emerald-300 text-slate-950 ring-emerald-100'
          : 'bg-emerald-700/80 text-emerald-50 ring-emerald-400/40',
        className,
      ].join(' ')}
    >
      {open ? 'DEV×' : 'DEV'}
    </button>
  )
}

/** デバッグパネル（開発時は常時、本番は ?dev=1 時のみ） */
export function DebugBar({
  inLive,
  currentFloor,
  dispatch,
  hideToggle = false,
  open: controlledOpen,
  onOpenChange,
  autoPlayEnabled = false,
  autoPlaySpeed = '4x',
  autoPlayScope = 'live',
  onAutoPlayEnabledChange,
  onAutoPlaySpeedChange,
  onAutoPlayScopeChange,
  batch,
  defaultPartySize = 3,
  defaultTourRank = 0,
  defaultSchoolId = 'group_muse',
  onBatchStart,
  onBatchStop,
}: DebugBarProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (value: boolean) => {
    onOpenChange?.(value)
    if (controlledOpen === undefined) setInternalOpen(value)
  }
  const [floorInput, setFloorInput] = useState(String(currentFloor || 1))

  if (!isDebugUiEnabled()) return null

  return (
    <div
      className={[
        'pointer-events-none z-[80] flex flex-col items-end gap-2',
        hideToggle ? 'fixed bottom-2 right-2' : 'fixed right-2 top-14',
      ].join(' ')}
    >
      {open && (
        <div className="pointer-events-auto max-h-[70dvh] w-[min(92vw,20rem)] space-y-2 overflow-y-auto rounded-2xl bg-slate-950/95 p-3 text-xs shadow-2xl ring-1 ring-emerald-400/40">
          <p className="font-black tracking-wide text-emerald-300">DEV TOOLS</p>

          <section className="space-y-1">
            <p className="font-bold text-slate-300">高速オートプレイ</p>
            <div className="flex flex-wrap gap-1">
              <DebugButton
                label={autoPlayEnabled ? 'オート ON' : 'オート OFF'}
                onClick={() => onAutoPlayEnabledChange?.(!autoPlayEnabled)}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['1x', '1x(450ms)'],
                  ['4x', '4x(100ms)'],
                  ['ultra', '超高速(20ms)'],
                ] as const
              ).map(([id, label]) => (
                <DebugButton
                  key={id}
                  label={autoPlaySpeed === id ? `●${label}` : label}
                  onClick={() => onAutoPlaySpeedChange?.(id)}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              <DebugButton
                label={autoPlayScope === 'live' ? '●このライブ' : 'このライブ'}
                onClick={() => onAutoPlayScopeChange?.('live')}
              />
              <DebugButton
                label={autoPlayScope === 'full' ? '●フルラン' : 'フルラン'}
                onClick={() => onAutoPlayScopeChange?.('full')}
              />
            </div>
            <p className="text-[10px] text-slate-400">
              ON中はAIが操作。いつでもOFFで手動に戻れます。
            </p>
          </section>

          {batch && onBatchStart && onBatchStop && (
            <DebugBatchPanel
              batch={batch}
              defaultPartySize={defaultPartySize}
              defaultTourRank={defaultTourRank}
              defaultSchoolId={defaultSchoolId}
              onStart={onBatchStart}
              onStop={onBatchStop}
            />
          )}

          <section className="space-y-1">
            <p className="font-bold text-slate-300">進行・資源</p>
            <div className="flex flex-wrap gap-1">
              <DebugButton label="トキメキ +200" onClick={() => dispatch({ type: 'debug-tokimeki' })} />
              <DebugButton
                label="スタミナ＆メンタル全快"
                onClick={() => dispatch({ type: 'debug-full-heal' })}
              />
              <DebugButton
                label="全ランク一時解放"
                onClick={() => dispatch({ type: 'debug-unlock-tour-ranks' })}
              />
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={MAIN_CLEAR_FLOOR + 9}
                value={floorInput}
                onChange={(event) => setFloorInput(event.target.value)}
                className="w-16 rounded-lg bg-slate-900 px-2 py-1 ring-1 ring-white/15"
              />
              <DebugButton
                label="指定階層へ"
                onClick={() =>
                  dispatch({
                    type: 'debug-jump-floor',
                    floor: Number(floorInput) || 1,
                  })
                }
              />
            </div>
          </section>

          <section className="space-y-1">
            <p className="font-bold text-slate-300">編成検証</p>
            <div className="flex flex-wrap gap-1">
              <DebugButton
                label="全員覚醒+1"
                onClick={() => dispatch({ type: 'debug-awaken-all' })}
              />
              <DebugButton
                label="ランダムメンバー追加"
                onClick={() => dispatch({ type: 'debug-add-member' })}
              />
              <DebugButton
                label="ランダムレリック"
                onClick={() => dispatch({ type: 'debug-add-relic' })}
              />
              <DebugButton
                label="ステージ枠+1"
                onClick={() => dispatch({ type: 'debug-stage-slot' })}
              />
            </div>
          </section>

          <section className="space-y-1">
            <p className="font-bold text-slate-300">ライブ中</p>
            <div className="flex flex-wrap gap-1">
              <DebugButton
                label="AP +3"
                disabled={!inLive}
                onClick={() => dispatch({ type: 'debug-live-ap' })}
              />
              <DebugButton
                label="2枚ドロー"
                disabled={!inLive}
                onClick={() => dispatch({ type: 'debug-live-draw' })}
              />
              <DebugButton
                label="エール100%"
                disabled={!inLive}
                onClick={() => dispatch({ type: 'debug-live-yell' })}
              />
              <DebugButton
                label="目標即達成"
                disabled={!inLive}
                onClick={() => dispatch({ type: 'debug-live-clear-target' })}
              />
              <DebugButton
                label="今ターンにトラブル追加"
                disabled={!inLive}
                onClick={() => dispatch({ type: 'debug-live-add-trouble' })}
              />
              <DebugButton
                label="強敵トラブル再生成"
                disabled={!inLive}
                onClick={() => dispatch({ type: 'debug-live-force-elite-trouble' })}
              />
              <DebugButton
                label="ボスレリック3択を開く"
                onClick={() => dispatch({ type: 'debug-boss-relic-pick' })}
              />
            </div>
          </section>
        </div>
      )}

      {!hideToggle && (
        <DebugToggleChip open={open} onToggle={() => setOpen(!open)} className="pointer-events-auto" />
      )}
    </div>
  )
}

function DebugButton({
  label,
  onClick,
  disabled = false,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-lg bg-slate-800 px-2 py-1 font-bold text-slate-100 ring-1 ring-white/10 disabled:opacity-40"
    >
      {label}
    </button>
  )
}
