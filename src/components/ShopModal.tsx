import { useEffect, useMemo, useState } from 'react'
import { findMemberById } from '../data/index.ts'
import { listUpgradeableCards } from '../logic/cardUpgrade.ts'
import type { RelicOffer } from '../logic/explorationActions.ts'
import { type FloorReward } from '../logic/floorRules.ts'
import type { ItemOffer } from '../logic/itemEngine.ts'
import {
  resolveScoutCost,
  SKILL_PACK_COST,
  SKILL_PACK_SKIP_REFUND,
  type ScoutKind,
} from '../logic/gachaEngine.ts'
import type { ShopScoutFlash } from '../logic/runReducer.ts'
import { playCoin, playTap, playUpgrade, unlockAudio } from '../logic/soundEngine.ts'
import {
  survivalStatuses,
} from '../logic/survivalRules.ts'
import {
  canExpandStageSlots,
  resolveStageSlotLimit,
  stageSlotExpandCost,
} from '../logic/partyBalance.ts'
import { scaledShopCost, shopPriceMult } from '../logic/relicPassives.ts'
import { evaluateUnitPassives, getUnitStyleBonus } from '../logic/unitBuilder.ts'
import type {
  ExplorationState,
  RelicDefinition,
  SkillCardDefinition,
  SkillCardInstance,
} from '../types/game.ts'
import {
  HAND_SIZE,
  MAX_ITEM_SLOTS,
  SHOP_COSTUME_BASE_COST,
  SHOP_COSTUME_STEP_COST,
  SHOP_DELETE_BASE_COST,
  SHOP_DELETE_STEP_COST,
  SHOP_UPGRADE_BASE_COST,
  SHOP_UPGRADE_STEP_COST,
} from '../types/game.ts'
import { DeckViewModal } from './DeckViewModal.tsx'
import { PartySizeBadges } from './PartySizeBadges.tsx'
import { SynergyPassiveList } from './SynergyPassiveList.tsx'
import {
  GachaRevealModal,
  resolvePackTier,
  resolveScoutTier,
} from './GachaRevealModal.tsx'
import { MemberDetailPanel } from './MemberDetailPanel.tsx'
import { CostumeAttachPanel } from './CostumeAttachPanel.tsx'
import { DeckCardPicker } from './DeckCardPicker.tsx'
import { SkillDetailModal } from './SkillDetailModal.tsx'
import { UnifiedSkillCard } from './UnifiedSkillCard.tsx'
import { formatMemberGrade, tagLabel, unitLabel } from './tagLabels.ts'
import type { CostumeId } from '../types/game.ts'

type ShopTab = 'scout' | 'skills' | 'roster'

interface ShopModalProps {
  state: ExplorationState
  clearedFloor: number
  reward: FloorReward
  relicOffers: readonly RelicOffer[]
  itemOffers: readonly ItemOffer[]
  deck: readonly SkillCardInstance[]
  relics: readonly RelicDefinition[]
  scoutFlash: ShopScoutFlash | null
  skillPackCandidates: readonly SkillCardDefinition[] | null
  upgradedThisShop: boolean
  removedThisShop: boolean
  recruitedThisShop: boolean
  costumedThisShop: boolean
  costumeCandidates: readonly CostumeId[] | null
  onScout: (kind: ScoutKind) => void
  onOpenSkillPack: () => void
  onPickSkillPack: (cardId: string) => void
  onSkipSkillPack: () => void
  onBuyRelic: (offerId: string) => void
  onBuyItem: (offerId: string) => void
  onBuyStageSlot: () => void
  onUpgradeCard: (instanceId: string) => void
  onRemoveCard: (instanceId: string) => void
  onRollCostumes: () => void
  onApplyCostume: (costumeId: CostumeId, instanceId: string) => void
  onClearCostumeCandidates: () => void
  onRosterToggle: (memberId: string) => void
  onRosterCenter: (memberId: string) => void
  onClearScoutFlash: () => void
  onLeave: () => void
}

const TABS: { id: ShopTab; label: string }[] = [
  { id: 'scout', label: 'スカウト' },
  { id: 'skills', label: 'スキル＆レリック' },
  { id: 'roster', label: '編成（控室）' },
]

/** ショップ画面（スカウト／スキル／編成） */
export function ShopModal({
  state,
  clearedFloor,
  reward,
  relicOffers,
  itemOffers,
  deck,
  relics,
  scoutFlash,
  skillPackCandidates,
  upgradedThisShop,
  removedThisShop,
  recruitedThisShop,
  costumedThisShop,
  costumeCandidates,
  onScout,
  onOpenSkillPack,
  onPickSkillPack,
  onSkipSkillPack,
  onBuyRelic,
  onBuyItem,
  onBuyStageSlot,
  onUpgradeCard,
  onRemoveCard,
  onRollCostumes,
  onApplyCostume,
  onClearCostumeCandidates,
  onRosterToggle,
  onRosterCenter,
  onClearScoutFlash,
  onLeave,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>('scout')
  const [scoutReveal, setScoutReveal] = useState<ShopScoutFlash | null>(null)
  const [packReveal, setPackReveal] = useState<readonly SkillCardDefinition[] | null>(null)
  const [deckOpen, setDeckOpen] = useState(false)
  const [lessonMode, setLessonMode] = useState(false)
  const [inspectMemberId, setInspectMemberId] = useState<string | null>(null)
  const priceMult = shopPriceMult(state.relics)
  const removeCost = scaledShopCost(
    SHOP_DELETE_BASE_COST + SHOP_DELETE_STEP_COST * (state.shopDeleteUses ?? 0),
    state.relics,
    state.tourRank ?? 0,
  )
  const lessonCost = scaledShopCost(
    SHOP_UPGRADE_BASE_COST + SHOP_UPGRADE_STEP_COST * (state.shopUpgradeUses ?? 0),
    state.relics,
    state.tourRank ?? 0,
  )
  const costumeCost = scaledShopCost(
    SHOP_COSTUME_BASE_COST + SHOP_COSTUME_STEP_COST * (state.shopCostumeUses ?? 0),
    state.relics,
    state.tourRank ?? 0,
  )
  const canCostume =
    state.tokimeki >= costumeCost && !costumedThisShop && deck.some((card) => !card.definition.isCurse && !card.isToken)
  const canRemove = deck.length > HAND_SIZE && state.tokimeki >= removeCost && !removedThisShop
  const upgradeable = listUpgradeableCards(state)
  const canLesson = state.tokimeki >= lessonCost && upgradeable.length > 0 && !upgradedThisShop
  const statuses = survivalStatuses(state.stamina, state.mental)
  const sameCost = resolveScoutCost(state, 'same')
  const crossCost = resolveScoutCost(state, 'cross')
  const style = getUnitStyleBonus(state.activeMemberIds.length)
  const passives = useMemo(() => evaluateUnitPassives(state.unit), [state.unit])
  const slotLimit = resolveStageSlotLimit(state)
  const slotCost = scaledShopCost(
    stageSlotExpandCost(slotLimit),
    state.relics,
    state.tourRank ?? 0,
  )
  const slotExpandable = canExpandStageSlots(slotLimit)
  const canBuySlot = slotExpandable && state.tokimeki >= slotCost
  const stageFull = state.activeMemberIds.length >= slotLimit

  useEffect(() => {
    if (scoutFlash) setScoutReveal(scoutFlash)
  }, [scoutFlash])

  useEffect(() => {
    if (skillPackCandidates) setPackReveal(skillPackCandidates)
  }, [skillPackCandidates])

  return (
    <section className="min-h-svh pb-24" role="dialog" aria-modal="true" aria-labelledby="shop-title">
      <header className="space-y-2 p-3 pr-12">
        <h1 id="shop-title" className="text-2xl font-black">
          B{clearedFloor}F ショップ
        </h1>
        {reward.total > 0 && (
          <p className="text-lg font-bold text-amber-300">トキメキ +{reward.total}</p>
        )}
        <p className="text-sm">所持トキメキ {state.tokimeki}</p>
        {priceMult !== 1 && (
          <p className="text-xs font-bold text-orange-200">
            ボスレリック効果でショップ価格 ×{priceMult}
          </p>
        )}
        <p className="text-sm text-slate-300">
          スタミナ {state.stamina}/{state.maxStamina} / メンタル {state.mental}/{state.maxMental}
        </p>
        <div className="flex flex-wrap gap-1">
          {statuses.map((status) => (
            <span key={status.id} className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px]">
              {status.label}
            </span>
          ))}
        </div>
      </header>

      <div className="flex gap-1 overflow-x-auto px-3 pb-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={[
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-bold',
              tab === item.id ? 'bg-white text-slate-950' : 'bg-slate-800 text-slate-200',
            ].join(' ')}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-4 px-3">
        {tab === 'scout' && (
          <div className="space-y-3">
            <button
              type="button"
              disabled={
                state.tokimeki < sameCost ||
                Boolean(skillPackCandidates) ||
                Boolean(scoutReveal) ||
                recruitedThisShop
              }
              onClick={() => {
                unlockAudio()
                playCoin()
                onScout('same')
              }}
              className="min-h-12 w-full rounded-xl bg-pink-500 font-bold text-white disabled:opacity-40"
            >
              同校スカウト（{sameCost}
              {recruitedThisShop ? ' / 実行済み' : ''}
            </button>
            <button
              type="button"
              disabled={
                state.tokimeki < crossCost ||
                Boolean(skillPackCandidates) ||
                Boolean(scoutReveal) ||
                recruitedThisShop
              }
              onClick={() => {
                unlockAudio()
                playCoin()
                onScout('cross')
              }}
              className="min-h-12 w-full rounded-xl bg-violet-500 font-bold text-white disabled:opacity-40"
            >
              越境フェススカウト（{crossCost}
              {recruitedThisShop ? ' / 実行済み' : ''}
            </button>
            {state.scoutDiscountAvailable && state.schoolScoutDiscount > 0 && (
              <p className="text-xs text-emerald-300">初回スカウト割引 -{state.schoolScoutDiscount} が有効</p>
            )}
          </div>
        )}

        {tab === 'skills' && (
          <div className="space-y-4">
            <section>
              <h2 className="mb-2 font-bold">スキルパック（{SKILL_PACK_COST}）</h2>
              {!skillPackCandidates && !packReveal ? (
                <button
                  type="button"
                  disabled={state.tokimeki < SKILL_PACK_COST}
                  onClick={() => {
                    unlockAudio()
                    playCoin()
                    onOpenSkillPack()
                  }}
                  className="min-h-12 w-full rounded-xl bg-sky-500 font-bold text-white disabled:opacity-40"
                >
                  パックを開封（3択ドラフト）
                </button>
              ) : skillPackCandidates && !packReveal ? (
                <PackDraft
                  candidates={skillPackCandidates}
                  onPick={onPickSkillPack}
                  onSkip={onSkipSkillPack}
                />
              ) : (
                <p className="text-sm text-slate-400">開封演出中…</p>
              )}
            </section>

            <section>
              <h2 className="mb-2 font-bold">カスタム衣装（{costumeCost}）</h2>
              <p className="mb-2 text-xs text-slate-400">
                手持ちカード1枚に衣装を付与（1入店1回・次回値上がり）。お邪魔・トークンは対象外。
              </p>
              {!costumeCandidates ? (
                <button
                  type="button"
                  disabled={!canCostume}
                  onClick={() => {
                    unlockAudio()
                    playTap()
                    onRollCostumes()
                  }}
                  className="min-h-12 w-full rounded-xl bg-fuchsia-600 font-bold text-white disabled:opacity-40"
                >
                  {costumedThisShop
                    ? 'このショップでは実行済み'
                    : `衣装を選ぶ（♥ ${costumeCost}）`}
                </button>
              ) : (
                <CostumeAttachPanel
                  costumes={costumeCandidates}
                  deck={deck}
                  confirmLabel={`このカードに衣装を付ける（♥ ${costumeCost}）`}
                  onConfirm={(costumeId, instanceId) => {
                    unlockAudio()
                    playUpgrade()
                    onApplyCostume(costumeId, instanceId)
                  }}
                  onSkip={onClearCostumeCandidates}
                  skipLabel="キャンセル"
                />
              )}
            </section>

            <section>
              <h2 className="mb-2 font-bold">レッスン強化（{lessonCost}）</h2>
              <p className="mb-2 text-xs text-slate-400">
                未強化カード1枚を+化（ショップ1回限定・次回値上がり）。
              </p>
              {!lessonMode ? (
                <button
                  type="button"
                  disabled={!canLesson}
                  onClick={() => setLessonMode(true)}
                  className="min-h-12 w-full rounded-xl bg-emerald-600 font-bold text-white disabled:opacity-40"
                >
                  {upgradedThisShop ? 'このショップでは実行済み' : `レッスン強化する（残り${upgradeable.length}枚）`}
                </button>
              ) : (
                <DeckCardPicker
                  cards={deck}
                  mode="upgrade"
                  confirmLabel={`このカードを強化（♥ ${lessonCost}）`}
                  disabled={upgradedThisShop || state.tokimeki < lessonCost}
                  onConfirm={(instanceId) => {
                    unlockAudio()
                    playUpgrade()
                    onUpgradeCard(instanceId)
                    setLessonMode(false)
                  }}
                  onCancel={() => setLessonMode(false)}
                  cancelLabel="戻る"
                />
              )}
            </section>

            <section>
              <h2 className="mb-2 font-bold">消費アイテム（最大{MAX_ITEM_SLOTS}）</h2>
              <p className="mb-2 text-xs text-slate-400">
                所持 {state.items.length}/{MAX_ITEM_SLOTS}
              </p>
              {itemOffers.length === 0 ? (
                <p className="text-sm text-slate-400">購入できるアイテムはありません</p>
              ) : (
                <ul className="space-y-2">
                  {itemOffers.map((offer) => (
                    <li key={offer.offerId} className="rounded-xl bg-slate-900 p-3">
                      <p className="font-bold">{offer.item.name}</p>
                      <p className="mt-1 text-sm text-slate-300">{offer.item.description}</p>
                      <button
                        type="button"
                        className="mt-2 min-h-11 w-full rounded-xl bg-sky-500 font-bold text-white disabled:opacity-40"
                        disabled={
                          state.tokimeki <
                            scaledShopCost(offer.item.cost, state.relics, state.tourRank ?? 0) ||
                          state.items.length >= MAX_ITEM_SLOTS
                        }
                        onClick={() => {
                          unlockAudio()
                          playCoin()
                          onBuyItem(offer.offerId)
                        }}
                      >
                        {scaledShopCost(offer.item.cost, state.relics, state.tourRank ?? 0)}{' '}
                        トキメキで入手
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-2 font-bold">レリックを入手</h2>
              {relicOffers.length === 0 ? (
                <p className="text-sm text-slate-400">入手できるレリックはありません</p>
              ) : (
                <ul className="space-y-2">
                  {relicOffers.map((offer) => (
                    <li key={offer.offerId} className="rounded-xl bg-slate-900 p-3">
                      <p className="font-bold">{offer.relic.name}</p>
                      <p className="mt-1 text-sm text-slate-300">{offer.relic.description}</p>
                      <button
                        type="button"
                        className="mt-2 min-h-11 w-full rounded-xl bg-pink-500 font-bold text-white disabled:opacity-40"
                        disabled={
                          state.tokimeki <
                            scaledShopCost(offer.relic.cost, state.relics, state.tourRank ?? 0)
                        }
                        onClick={() => {
                          unlockAudio()
                          playCoin()
                          onBuyRelic(offer.offerId)
                        }}
                      >
                        {scaledShopCost(offer.relic.cost, state.relics, state.tourRank ?? 0)}{' '}
                        トキメキで入手
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {relics.length > 0 && (
                <p className="mt-2 text-xs text-slate-400">
                  所持: {relics.map((relic) => relic.name).join(' / ')}
                </p>
              )}
            </section>

            <section>
              <button
                type="button"
                className="mb-3 min-h-11 w-full rounded-xl bg-slate-800 font-bold"
                onClick={() => setDeckOpen(true)}
              >
                デッキ・レリック確認
              </button>
              <h2 className="mb-2 font-bold">不要スキルを除外（{removeCost}）</h2>
              {deck.length <= HAND_SIZE ? (
                <p className="text-sm text-slate-400">デッキは{HAND_SIZE}枚より少なくできません</p>
              ) : (
                <DeckCardPicker
                  cards={deck}
                  mode="delete"
                  confirmLabel={
                    removedThisShop
                      ? '実行済み'
                      : `このカードを削除する（♥ ${removeCost}）`
                  }
                  disabled={!canRemove}
                  onConfirm={(instanceId) => onRemoveCard(instanceId)}
                />
              )}
            </section>
          </div>
        )}

        {tab === 'roster' && (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-900 p-3 ring-1 ring-amber-300/20">
              <p className="text-xs font-bold text-amber-200">編成スタイル</p>
              <p className="font-black">{style.label}</p>
              <p className="text-xs text-slate-300">{style.description}</p>
              <div className="mt-2">
                <PartySizeBadges
                  unitSize={state.activeMemberIds.length}
                  stageSlotLimit={state.stageSlotLimit}
                />
              </div>
              {stageFull && (
                <p className="mt-1 text-[11px] text-rose-200">
                  ステージ枠がいっぱいです。ショップでステージ拡張が必要です。
                </p>
              )}
            </div>
            <StageExpandButton
              expandable={slotExpandable}
              canBuy={canBuySlot}
              cost={slotCost}
              limit={slotLimit}
              onBuy={onBuyStageSlot}
            />
            {passives.length > 0 && <SynergyPassiveList passives={passives} />}
            {inspectMemberId && findMemberById(inspectMemberId) && (
              <MemberDetailPanel member={findMemberById(inspectMemberId)!} compact />
            )}
            <div className="grid grid-cols-3 gap-2">
              {state.ownedMembers.map((owned) => {
                const member = findMemberById(owned.memberId)
                if (!member) return null
                const active = state.activeMemberIds.includes(owned.memberId)
                const isCenter = state.centerMemberId === owned.memberId
                const gradeLabel = formatMemberGrade(member)
                const blocked = !active && stageFull
                return (
                  <div
                    key={owned.memberId}
                    className={[
                      'rounded-xl p-2 ring-1',
                      active ? 'ring-amber-300/70 bg-slate-900' : 'ring-white/10 bg-slate-950/60 opacity-70',
                    ].join(' ')}
                  >
                    <button
                      type="button"
                      className="mb-1 flex aspect-square w-full items-center justify-center rounded-lg text-lg font-black text-slate-950"
                      style={{ backgroundColor: member.color }}
                      onClick={() => setInspectMemberId(owned.memberId)}
                    >
                      {member.name.slice(0, 1)}
                    </button>
                    <p className="truncate text-[10px] font-bold">{member.name}</p>
                    <p className="text-[10px] text-amber-200">
                      {owned.awakeningLv > 0 ? `★${owned.awakeningLv}` : '未覚醒'}
                      {isCenter ? ' / CENTER' : ''}
                    </p>
                    <p className="text-[9px] text-slate-400">
                      {tagLabel(member.group)}
                      {member.unit ? ` / ${unitLabel(member.unit)}` : ''}
                      {gradeLabel ? ` / ${gradeLabel}` : ''}
                    </p>
                    <div className="mt-1 space-y-1">
                      <button
                        type="button"
                        className="w-full rounded bg-slate-800 py-1 text-[10px] font-bold disabled:opacity-40"
                        disabled={blocked}
                        onClick={() => onRosterToggle(owned.memberId)}
                      >
                        {active ? '控室へ' : blocked ? '枠不足' : 'ステージへ'}
                      </button>
                      {active && !isCenter && (
                        <button
                          type="button"
                          className="w-full rounded bg-amber-300/20 py-1 text-[10px] font-bold text-amber-200"
                          onClick={() => onRosterCenter(owned.memberId)}
                        >
                          CENTER
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-3xl border-t border-white/10 bg-slate-950/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          className="min-h-12 w-full rounded-xl bg-amber-300 font-black text-slate-950"
          onClick={onLeave}
        >
          マップへ戻る
        </button>
      </div>

      {deckOpen && <DeckViewModal state={state} onClose={() => setDeckOpen(false)} />}

      {scoutReveal && (
        <GachaRevealModal
          tier={resolveScoutTier(scoutReveal.kind, scoutReveal.awakeningLv)}
          title={scoutReveal.kind === 'new' ? 'NEW JOIN!!' : '覚醒 ★Lv UP!!'}
          onDone={() => {
            setScoutReveal(null)
            onClearScoutFlash()
          }}
        >
          <div
            className="rounded-xl p-3"
            style={{ background: `linear-gradient(145deg, ${scoutReveal.color}99, #0f172acc)` }}
          >
            <p className="text-xl font-black text-white">{scoutReveal.memberName}</p>
            {scoutReveal.kind === 'awaken' && (
              <p className="mt-1 text-sm text-amber-100">覚醒 Lv {scoutReveal.awakeningLv}</p>
            )}
            <p className="mt-2 text-xs text-white/85">
              固有: {scoutReveal.uniqueCard.name} / 基礎点 {scoutReveal.uniqueCard.baseScore}
              {scoutReveal.uniqueCard.voltageGain
                ? ` / Volt+${scoutReveal.uniqueCard.voltageGain}`
                : ''}
              {scoutReveal.uniqueCard.focusGain
                ? ` / 輝き+${scoutReveal.uniqueCard.focusGain}`
                : ''}
            </p>
          </div>
        </GachaRevealModal>
      )}

      {packReveal && (
        <GachaRevealModal
          tier={resolvePackTier(packReveal.map((card) => card.rarity))}
          title="SKILL PACK"
          onDone={() => setPackReveal(null)}
        >
          <PackDraft
            candidates={packReveal}
            onPick={(cardId) => {
              setPackReveal(null)
              onPickSkillPack(cardId)
            }}
            onSkip={() => {
              setPackReveal(null)
              onSkipSkillPack()
            }}
          />
        </GachaRevealModal>
      )}
    </section>
  )
}

function StageExpandButton({
  expandable,
  canBuy,
  cost,
  limit,
  onBuy,
}: {
  expandable: boolean
  canBuy: boolean
  cost: number
  limit: number
  onBuy: () => void
}) {
  return (
    <button
      type="button"
      className="min-h-12 w-full rounded-xl bg-amber-400 px-3 font-black text-slate-950 disabled:opacity-40"
      disabled={!canBuy}
      onClick={onBuy}
    >
      {expandable
        ? `ステージ拡張（出場枠+1） ${cost}トキメキ → ${limit + 1}枠`
        : 'ステージ拡張（上限達成）'}
    </button>
  )
}

function PackDraft({
  candidates,
  onPick,
  onSkip,
}: {
  candidates: readonly SkillCardDefinition[]
  onPick: (cardId: string) => void
  onSkip: () => void
}) {
  const [detailCard, setDetailCard] = useState<SkillCardDefinition | null>(null)

  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-300">
        1枚選んでデッキへ。不要ならスキップで+{SKILL_PACK_SKIP_REFUND}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {candidates.map((card) => (
          <div
            key={card.id}
            className={
              card.rarity === 'UR'
                ? 'rounded-xl bg-[linear-gradient(120deg,#f472b6,#fbbf24,#34d399,#60a5fa)] p-0.5 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                : card.rarity === 'SR'
                  ? 'rounded-xl bg-gradient-to-br from-amber-300 to-yellow-500 p-0.5'
                  : ''
            }
          >
            <UnifiedSkillCard
              card={card}
              variant="pick"
              className="min-h-[10rem]"
              onClick={() => setDetailCard(card)}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onSkip}
        className="w-full rounded-xl bg-slate-800 py-2 text-sm font-bold"
      >
        スキップ（トキメキ+{SKILL_PACK_SKIP_REFUND}）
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
            onPick(cardId)
          }}
        />
      )}
    </div>
  )
}

