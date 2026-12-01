import { useState } from 'react'
import { listUpgradeableCards } from '../logic/cardUpgrade.ts'
import { listDeck } from '../logic/explorationActions.ts'
import { restRecoverAmount } from '../logic/mapFlow.ts'
import { restHealMult } from '../logic/relicPassives.ts'
import { playUpgrade, unlockAudio } from '../logic/soundEngine.ts'
import type { ExplorationState, MemberDefinition } from '../types/game.ts'
import { DeckCardPicker } from './DeckCardPicker.tsx'

interface RestModalProps {
  state: ExplorationState
  resolved: boolean
  scoutCandidates: readonly MemberDefinition[]
  onRecoverStamina: () => void
  onUpgrade: (instanceId: string) => void
  onScout: (memberId: string) => void
  onRemoveCard: (instanceId: string) => void
  onContinue: () => void
}

/** 部室（restマス）：トキメキ消費なしの3択 */
export function RestModal({
  state,
  resolved,
  scoutCandidates,
  onRecoverStamina,
  onUpgrade,
  onScout,
  onRemoveCard,
  onContinue,
}: RestModalProps) {
  const [mode, setMode] = useState<'menu' | 'upgrade' | 'scout' | 'remove'>('menu')
  const upgradeable = listUpgradeableCards(state)
  const deck = listDeck(state)
  const healAmount = restRecoverAmount(state)
  const healMult = restHealMult(state.relics)

  return (
    <section className="flex min-h-svh flex-col gap-4 p-3 pb-8" aria-labelledby="rest-title">
      <header>
        <p className="text-sm text-emerald-300">CLUB ROOM</p>
        <h1 id="rest-title" className="text-2xl font-black">
          B{state.floor}F 部室
        </h1>
        <p className="mt-2 text-sm text-slate-300">4択から1つだけ実行できます。</p>
        {healMult < 1 && (
          <p className="mt-1 text-xs font-bold text-orange-200">
            ボスレリック効果で回復量低下中（×{healMult}）
          </p>
        )}
        <p className="mt-2 text-sm">
          スタミナ {state.stamina}/{state.maxStamina} / メンタル {state.mental}/{state.maxMental}
        </p>
      </header>

      {!resolved ? (
        mode === 'upgrade' ? (
          <div className="space-y-2">
            <p className="text-sm font-bold text-emerald-200">強化するカードを選んでください</p>
            <DeckCardPicker
              cards={deck}
              mode="upgrade"
              confirmLabel="このカードを強化する"
              onConfirm={(instanceId) => {
                unlockAudio()
                playUpgrade()
                onUpgrade(instanceId)
              }}
              onCancel={() => setMode('menu')}
              cancelLabel="戻る"
            />
          </div>
        ) : mode === 'scout' ? (
          <div className="space-y-2">
            <p className="text-sm font-bold text-fuchsia-200">勧誘するメンバーを選んでください</p>
            {scoutCandidates.length === 0 ? (
              <p className="rounded-xl bg-slate-900 p-3 text-sm text-slate-300">
                勧誘候補がいません（全員加入済み）
              </p>
            ) : (
              <ul className="space-y-2">
                {scoutCandidates.map((member) => (
                  <li key={member.id}>
                    <button
                      type="button"
                      className="min-h-11 w-full rounded-xl bg-slate-900 px-3 text-left text-sm font-bold ring-1 ring-fuchsia-400/30"
                      onClick={() => onScout(member.id)}
                    >
                      {member.name} / {member.group}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              className="min-h-11 w-full rounded-xl bg-slate-800 font-bold"
              onClick={() => setMode('menu')}
            >
              戻る
            </button>
          </div>
        ) : mode === 'remove' ? (
          <div className="space-y-2">
            <p className="text-sm font-bold text-amber-200">削除するカードを選んでください</p>
            <DeckCardPicker
              cards={deck}
              mode="delete"
              confirmLabel="このカードを削除する"
              onConfirm={(instanceId) => onRemoveCard(instanceId)}
              onCancel={() => setMode('menu')}
              cancelLabel="戻る"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              className="min-h-12 w-full rounded-xl bg-emerald-600 font-bold text-white"
              onClick={onRecoverStamina}
            >
              休養する（STA +{healAmount} / MEN +{Math.round(healAmount * state.schoolMentalHealRate)}）
            </button>
            <button
              type="button"
              className="min-h-12 w-full rounded-xl bg-emerald-800 font-bold text-white disabled:opacity-40"
              disabled={upgradeable.length === 0}
              onClick={() => setMode('upgrade')}
            >
              カードを特訓（+化）
            </button>
            <button
              type="button"
              className="min-h-12 w-full rounded-xl bg-fuchsia-700 font-bold text-white"
              onClick={() => setMode('scout')}
            >
              メンバーをスカウト（無料）
            </button>
            <button
              type="button"
              className="min-h-12 w-full rounded-xl bg-amber-700 font-bold text-white"
              onClick={() => setMode('remove')}
            >
              セトリを見直す（カード削除）
            </button>
          </div>
        )
      ) : (
        <div className="rounded-2xl bg-slate-900 p-4">
          <p className="font-bold text-emerald-200">部室で一息ついた。</p>
          <p className="mt-2 text-sm text-slate-300">
            スタミナ {state.stamina}/{state.maxStamina} / メンタル {state.mental}/{state.maxMental}
          </p>
          <button
            type="button"
            className="mt-4 min-h-12 w-full rounded-xl bg-amber-300 font-black text-slate-950"
            onClick={onContinue}
          >
            マップへ戻る
          </button>
        </div>
      )}
    </section>
  )
}
