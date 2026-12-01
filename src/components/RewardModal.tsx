import { useEffect, useState } from 'react'
import { isBossRelic } from '../data/index.ts'
import type { ClearRank } from '../logic/floorRules.ts'
import { listDeck } from '../logic/explorationActions.ts'
import type { RewardSession } from '../logic/runReducer.ts'
import { isStageFxEnabled } from '../logic/fxSettings.ts'
import { playClear, playCoin, playUpgrade, unlockAudio } from '../logic/soundEngine.ts'
import type { CostumeId } from '../types/game.ts'
import type { ExplorationState, SkillCardDefinition } from '../types/game.ts'
import { CostumeAttachPanel } from './CostumeAttachPanel.tsx'
import { ResultConfettiBurst } from './StageEffects.tsx'
import { SkillDetailModal } from './SkillDetailModal.tsx'
import { UnifiedSkillCard } from './UnifiedSkillCard.tsx'

interface RewardModalProps {
  state: ExplorationState
  session: RewardSession
  onPickCard: (cardId: string) => void
  onSkipCard: () => void
  onPickBossRelic: (relicId: string) => void
  onSkipBossRelic: () => void
  onPickCostume: (costumeId: CostumeId, instanceId: string) => void
  onSkipCostume: () => void
  onContinue: () => void
}

const RANK_STYLE: Record<ClearRank, string> = {
  B: 'bg-slate-700 text-slate-100 ring-slate-400/40',
  A: 'bg-sky-900/80 text-sky-100 ring-sky-400/50',
  S: 'bg-amber-900/80 text-amber-100 ring-amber-400/60',
  SS: 'bg-fuchsia-900/80 text-fuchsia-100 ring-fuchsia-400/70',
}

/** ライブ／強敵／ボス突破後の戦利品モーダル */
export function RewardModal({
  state,
  session,
  onPickCard,
  onSkipCard,
  onPickBossRelic,
  onSkipBossRelic,
  onPickCostume,
  onSkipCostume,
  onContinue,
}: RewardModalProps) {
  const {
    bundle,
    pickedCard,
    skippedCard,
    bossRelicPicked,
    bossRelicSkipped,
    costumePicked,
    costumeSkipped,
  } = session
  const [detailCard, setDetailCard] = useState<SkillCardDefinition | null>(null)
  const cardDone = pickedCard || skippedCard
  const bossChoices = bundle.bossRelicCandidates ?? []
  const bossDone =
    bossChoices.length === 0 || bossRelicPicked || bossRelicSkipped
  const costumeChoices = bundle.costumeCandidates ?? []
  const costumeDone =
    costumeChoices.length === 0 || costumePicked || costumeSkipped
  const canContinue = cardDone && bossDone && costumeDone
  const title =
    bundle.kind === 'boss' ? 'ボス突破！' : bundle.kind === 'elite' ? '強敵クリア！' : 'ライブクリア！'
  const reward = bundle.floorReward
  const overkillLabel =
    reward.scorePercent >= 150
      ? `${reward.scorePercent}% OVERKILL!!`
      : `${reward.scorePercent}% CLEAR`
  const deck = listDeck(state)
  const isSS = reward.rank === 'SS'

  useEffect(() => {
    unlockAudio()
    playCoin()
    playClear(isSS)
  }, [isSS])

  return (
    <section
      className="relative mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-lg flex-col overflow-hidden px-3 pb-3 pt-3"
      role="dialog"
      aria-modal="true"
    >
      <ResultConfettiBurst
        colors={state.unit.map((member) => member.color)}
        isSS={isSS}
        enabled={isStageFxEnabled()}
      />
      <header className="shrink-0 space-y-1.5">
        <p className="text-xs text-amber-300">B{state.floor}F 戦利品</p>
        <h1 className="text-xl font-black leading-tight">{title}</h1>

        <div className="rounded-xl bg-slate-950/70 px-3 py-2 ring-1 ring-white/15">
          <div className="flex items-center justify-between gap-2">
            <span
              className={[
                'rounded-lg px-2.5 py-0.5 text-base font-black tracking-widest ring-1',
                RANK_STYLE[reward.rank],
              ].join(' ')}
            >
              Rank {reward.rank}
            </span>
            <p className="text-right text-xs font-bold text-amber-100">{overkillLabel}</p>
          </div>
          <p className="mt-1 text-sm font-bold text-amber-200">
            トキメキ +{reward.total}
            <span className="ml-2 text-xs font-normal text-slate-400">
              所持 {state.tokimeki}
            </span>
          </p>
        </div>
      </header>

      <div className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto">
        {bundle.relic && (
          <div
            className={[
              'rounded-xl px-3 py-2 ring-1',
              isBossRelic(bundle.relic)
                ? 'bg-amber-950/50 ring-amber-300/50'
                : 'bg-violet-950/50 ring-violet-400/30',
            ].join(' ')}
          >
            <p className="text-[10px] font-bold text-violet-200">レリック獲得</p>
            <p className="text-sm font-black">{bundle.relic.name}</p>
            <p className="line-clamp-2 text-xs text-slate-300">{bundle.relic.description}</p>
          </div>
        )}

        {bossChoices.length > 0 && (
          <section>
            <h2 className="mb-1.5 text-sm font-bold">ボスレリック（3択・見送可）</h2>
            {!bossDone ? (
              <>
                <div className="space-y-1.5">
                  {bossChoices.map((relic) => (
                    <button
                      key={relic.id}
                      type="button"
                      onClick={() => onPickBossRelic(relic.id)}
                      className="w-full rounded-xl bg-gradient-to-r from-amber-950/80 to-violet-950/80 px-3 py-2 text-left ring-2 ring-amber-300/40"
                    >
                      <p className="text-sm font-black text-amber-50">{relic.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-200">{relic.description}</p>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="mt-1.5 min-h-10 w-full rounded-xl bg-slate-800 text-sm font-bold"
                  onClick={onSkipBossRelic}
                >
                  見送る
                </button>
              </>
            ) : (
              <p className="text-xs text-emerald-200">
                {bossRelicPicked ? 'ボスレリックを獲得した。' : 'ボスレリックを見送った。'}
              </p>
            )}
          </section>
        )}

        {bundle.item && (
          <div className="rounded-xl bg-sky-950/50 px-3 py-2 ring-1 ring-sky-400/30">
            <p className="text-[10px] font-bold text-sky-200">アイテム獲得</p>
            <p className="text-sm font-black">{bundle.item.name}</p>
          </div>
        )}

        <section>
          <h2 className="mb-1.5 text-sm font-bold">スキルカード（3択・スキップ可）</h2>
          {!cardDone ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {bundle.cardCandidates.map((card) => (
                  <UnifiedSkillCard
                    key={card.id}
                    card={card}
                    variant="pick"
                    selected={detailCard?.id === card.id}
                    onClick={() => setDetailCard(card)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="mt-2 min-h-10 w-full rounded-xl bg-slate-800 text-sm font-bold"
                onClick={onSkipCard}
              >
                スキップ
              </button>
            </>
          ) : (
            <p className="text-xs text-emerald-200">
              {pickedCard ? 'カードを獲得した。' : 'カード獲得をスキップした。'}
            </p>
          )}
        </section>

        {costumeChoices.length > 0 && (
          <section>
            {!costumeDone ? (
              <CostumeAttachPanel
                costumes={costumeChoices}
                deck={deck}
                confirmLabel="このカードに衣装を付ける"
                onConfirm={(costumeId, instanceId) => {
                  unlockAudio()
                  playUpgrade()
                  onPickCostume(costumeId, instanceId)
                }}
                onSkip={onSkipCostume}
              />
            ) : (
              <p className="text-xs text-emerald-200">
                {costumePicked ? 'カスタム衣装を付けた。' : 'カスタム衣装をスキップした。'}
              </p>
            )}
          </section>
        )}
      </div>

      <button
        type="button"
        className="mt-2 min-h-11 w-full shrink-0 rounded-xl bg-amber-300 font-black text-slate-950 disabled:opacity-40"
        disabled={!canContinue}
        onClick={onContinue}
      >
        {bundle.goToShopAfter ? 'ショップへ' : 'マップへ戻る'}
      </button>

      {detailCard && (
        <SkillDetailModal
          card={detailCard}
          confirmLabel="このカードを獲得"
          cancelLabel="戻る（見比べる）"
          onClose={() => setDetailCard(null)}
          onConfirm={() => {
            const cardId = detailCard.id
            setDetailCard(null)
            onPickCard(cardId)
          }}
        />
      )}
    </section>
  )
}
