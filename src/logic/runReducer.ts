import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { pickCostumeChoices, type CostumeId } from '../data/customCostumes.ts'
import { members, relics } from '../data/index.ts'
import { stripLiveTokens } from '../data/tokenCards.ts'
import { SCHOOLS, type SchoolId } from '../data/schools.ts'
import { applyCostumeToCard, canWearCostume } from './costumeOps.ts'
import type {
  EventDefinition,
  ExplorationState,
  ItemDefinition,
  MemberDefinition,
  RelicDefinition,
  SkillCardDefinition,
  StartBlessingDefinition,
  TriggeredSynergy,
} from '../types/game.ts'
import {
  MAP_BLOCK_SIZE,
  MIN_UNIT_SIZE,
  SHOP_DELETE_BASE_COST,
  SHOP_DELETE_STEP_COST,
  SHOP_COSTUME_BASE_COST,
  SHOP_COSTUME_STEP_COST,
  SHOP_UPGRADE_BASE_COST,
  SHOP_UPGRADE_STEP_COST,
  YELL_GAUGE_MAX,
} from '../types/game.ts'
import {
  canExpandStageSlots,
  INITIAL_STAGE_SLOTS,
  MAX_STAGE_SLOTS,
  resolveStageSlotLimit,
  stageSlotExpandCost,
} from './partyBalance.ts'
import {
  activateCenterBurst,
  claimLiveClear,
  endTurn,
  playSkillCard,
  startLive,
  swapHandCard,
  type LiveEffect,
} from './battleEngine.ts'
import { currentTurnNumber } from './liveBoosts.ts'
import { grantRelic, scaledShopCost } from './relicPassives.ts'
import {
  applyStartBlessing,
  pickBossRelicChoices,
  pickStartBlessingChoices,
} from './startBlessingEngine.ts'
import {
  appendDebugTrouble,
  generateVenueTroubleSchedule,
} from './venueTrouble.ts'
import { type ChallengeMode, resolveMemberPool } from './challengeMode.ts'
import { tryUpgradeCard } from './cardUpgrade.ts'
import { drawCards, shuffle } from './deckManager.ts'
import { tryBuyItem, useItem, type ItemOffer } from './itemEngine.ts'
import {
  pickExplorationEvent,
  resolveEventChoice,
  type EventChoiceResolution,
} from './eventEngine.ts'
import {
  createShopOffers,
  topSynergies,
  tryAddCard,
  tryBuyRelic,
  tryRecoverMental,
  tryRecoverStamina,
  tryRemoveCard,
  type CardOffer,
  type RelicOffer,
} from './explorationActions.ts'
import {
  baseTargetScoreForFloor,
  CARD_ACQUIRE_COST,
  type FloorReward,
} from './floorRules.ts'
import {
  openSkillPack,
  performScout,
  pickSkillPackCard,
  recruitSpecificMemberFree,
  rollStarterMembers,
  skipSkillPack,
  type ScoutKind,
  type ScoutResult,
} from './gachaEngine.ts'
import { generateDungeonMap, findMapNode } from './mapGenerator.ts'
import {
  buildRewardBundle,
  claimRewardCard,
  completeMapNode,
  enterMapNode,
  ensureNextMapBlock,
  mapRestMental,
  mapRestStamina,
  shouldOfferMainClear,
  type RewardBundle,
} from './mapFlow.ts'
import {
  addEarnedTokimeki,
  loadProgress,
  rememberSelectedTourRank,
  resolvePreferredTourRank,
  recordClear,
  recordDepth,
  unlockAllTourRanks,
  unlockIds,
  unlockNextTourRank,
  type ProgressSave,
} from './progressSave.ts'
import { recordTourClear } from './collectionManager.ts'
import { clampTourRank, type TourRank } from '../data/tourRanks.ts'
import { MAIN_CLEAR_FLOOR } from './routeManager.ts'
import {
  setCenterMember,
  syncRosterDerived,
  toggleActiveMember,
} from './rosterEngine.ts'
import { createExplorationFromFreeUnit, createExplorationFromSchool } from './runStart.ts'
import {
  pickDefaultCenterId,
  recommendUnit,
  type UnitRecommendPreset,
} from './unitBuilder.ts'

/** ライブ演出を見せてから画面を切り替えるまでの時間（テンポ重視） */
export const PERFORMANCE_FX_MS = 900

export type Screen =
  | 'title'
  | 'school'
  | 'unit'
  | 'blessing'
  | 'map'
  | 'event'
  | 'play'
  | 'rest'
  | 'reward'
  | 'shop'
  | 'clear'
  | 'result'

export interface ShopScoutFlash {
  kind: ScoutResult['kind']
  memberId: string
  memberName: string
  color: string
  awakeningLv: number
  uniqueCard: SkillCardDefinition
}

export interface ShopSession {
  clearedFloor: number
  reward: FloorReward
  cardOffers: CardOffer[]
  relicOffers: RelicOffer[]
  itemOffers: ItemOffer[]
  scoutFlash: ShopScoutFlash | null
  skillPackCandidates: SkillCardDefinition[] | null
  upgradedThisShop: boolean
  removedThisShop: boolean
  recruitedThisShop: boolean
  /** この入店でカスタム衣装を付与済みか */
  costumedThisShop: boolean
  /** ショップ提示中のカスタム衣装3択 */
  costumeCandidates: CostumeId[] | null
  /** ボス後ショップなど、退出後にクリアモーダルへ */
  pendingClearAfterLeave?: boolean
}

export interface EventSession {
  event: EventDefinition
  resolution: EventChoiceResolution | null
}

export interface RewardSession {
  bundle: RewardBundle
  pickedCard: boolean
  skippedCard: boolean
  bossRelicPicked: boolean
  bossRelicSkipped: boolean
  costumePicked: boolean
  costumeSkipped: boolean
}

export interface BlessingSession {
  options: StartBlessingDefinition[]
}

export interface RunResult {
  floor: number
  score: number
  synergyNames: string[]
  isNewHighScore: boolean
  isNewDepth: boolean
  isClear: boolean
  clearCount: number
  tourRank: number
}

export interface RunState {
  screen: Screen
  exploration: ExplorationState | null
  effect: LiveEffect | null
  shop: ShopSession | null
  eventSession: EventSession | null
  rewardSession: RewardSession | null
  blessingSession: BlessingSession | null
  restResolved: boolean
  lastEventId: string | null
  result: RunResult | null
  runScore: number
  synergyLog: TriggeredSynergy[]
  progress: ProgressSave
  selectedMode: ChallengeMode
  endlessMode: boolean
  pendingClear: boolean
  draftUnit: MemberDefinition[]
  draftCenterId: string | null
  /** 進入中のマップノード */
  activeMapNodeId: string | null
  /** ライブ／イベント中のマップ閲覧 */
  mapPeek: boolean
  /** マップ上の編成パネル */
  rosterOpen: boolean
  /** 休憩マスの無料勧誘候補 */
  restScoutCandidates: MemberDefinition[]
  /** 学校スタート Step1: 選択中の学校 */
  startSchoolId: SchoolId
  /** 学校スタート Step1: 選択中の人数 */
  startPartySize: 1 | 2 | 3 | 4
  /** 学校スタート Step2: ガチャ結果 */
  startGachaMembers: MemberDefinition[]
  /** 学校スタート Step2: 指定中のセンター */
  startCenterId: string | null
  /** スタート時に選択中のツアーランク */
  selectedTourRank: number
}

export type RunAction =
  | { type: 'select-mode'; mode: ChallengeMode }
  | { type: 'open-school' }
  | { type: 'open-free-unit' }
  | { type: 'set-start-school'; schoolId: SchoolId }
  | { type: 'set-start-party-size'; partySize: 1 | 2 | 3 | 4 }
  | { type: 'roll-start-gacha' }
  | { type: 'set-start-center'; memberId: string }
  | { type: 'back-start-setup' }
  | { type: 'confirm-start-gacha' }
  | { type: 'unit-toggle'; member: MemberDefinition }
  | { type: 'unit-remove'; memberId: string }
  | { type: 'unit-set-center'; memberId: string }
  | { type: 'unit-recommend'; preset: UnitRecommendPreset }
  | { type: 'unit-confirm' }
  | { type: 'select-map-node'; nodeId: string }
  | { type: 'resolve-event'; choiceId: string }
  | { type: 'continue-event' }
  | { type: 'rest-stamina' }
  | { type: 'rest-mental' }
  | { type: 'rest-upgrade'; instanceId: string }
  | { type: 'rest-scout'; memberId: string }
  | { type: 'rest-remove'; instanceId: string }
  | { type: 'rest-continue' }
  | { type: 'play-card'; instanceId: string; targetInstanceId?: string }
  | { type: 'use-item'; slotIndex: number }
  | { type: 'end-turn' }
  | { type: 'claim-live-clear' }
  | { type: 'center-burst' }
  | { type: 'swap-hand-card'; instanceId: string }
  | { type: 'debug-tokimeki' }
  | { type: 'debug-full-heal' }
  | { type: 'debug-jump-floor'; floor: number }
  | { type: 'debug-awaken-all' }
  | { type: 'debug-add-member' }
  | { type: 'debug-add-relic' }
  | { type: 'debug-stage-slot' }
  | { type: 'debug-live-ap' }
  | { type: 'debug-live-draw' }
  | { type: 'debug-live-yell' }
  | { type: 'debug-live-clear-target' }
  | { type: 'debug-live-add-trouble' }
  | { type: 'debug-live-force-elite-trouble' }
  | { type: 'debug-boss-relic-pick' }
  | { type: 'pick-start-blessing'; blessingId: string }
  | { type: 'reward-pick-boss-relic'; relicId: string }
  | { type: 'reward-skip-boss-relic' }
  | { type: 'reward-pick-costume'; costumeId: string; instanceId: string }
  | { type: 'reward-skip-costume' }
  | { type: 'finish-effect' }
  | { type: 'reward-pick-card'; cardId: string }
  | { type: 'reward-skip-card' }
  | { type: 'reward-continue' }
  | { type: 'shop-roll-costumes' }
  | { type: 'shop-apply-costume'; costumeId: string; instanceId: string }
  | { type: 'shop-clear-costume-candidates' }
  | { type: 'buy-card'; offerId: string }
  | { type: 'buy-relic'; offerId: string }
  | { type: 'buy-item'; offerId: string }
  | { type: 'buy-stage-slot' }
  | { type: 'upgrade-card'; instanceId: string }
  | { type: 'remove-card'; instanceId: string }
  | { type: 'recover-stamina' }
  | { type: 'recover-mental' }
  | { type: 'scout'; kind: ScoutKind }
  | { type: 'open-skill-pack' }
  | { type: 'pick-skill-pack'; cardId: string }
  | { type: 'skip-skill-pack' }
  | { type: 'roster-toggle'; memberId: string }
  | { type: 'roster-set-center'; memberId: string }
  | { type: 'toggle-roster-panel' }
  | { type: 'clear-scout-flash' }
  | { type: 'leave-shop' }
  | { type: 'toggle-map-peek' }
  | { type: 'clear-return' }
  | { type: 'clear-endless' }
  | { type: 'title' }
  | { type: 'hydrate-run'; run: RunState }
  | { type: 'set-tour-rank'; rank: number }
  | { type: 'debug-unlock-tour-ranks' }

function blankRun(progress: ProgressSave, selectedMode: ChallengeMode = 'allstar'): RunState {
  const startSchoolId = defaultStartSchoolId(selectedMode)
  return {
    screen: 'title',
    exploration: null,
    effect: null,
    shop: null,
    eventSession: null,
    rewardSession: null,
    blessingSession: null,
    restResolved: false,
    lastEventId: null,
    result: null,
    runScore: 0,
    synergyLog: [],
    progress,
    selectedMode,
    endlessMode: false,
    pendingClear: false,
    draftUnit: [],
    draftCenterId: null,
    activeMapNodeId: null,
    mapPeek: false,
    rosterOpen: false,
    restScoutCandidates: [],
    startSchoolId,
    startPartySize: 1,
    startGachaMembers: [],
    startCenterId: null,
    selectedTourRank: resolvePreferredTourRank(progress),
  }
}

export function createRunState(): RunState {
  return blankRun(loadProgress())
}

function deckIds(state: ExplorationState): string[] {
  const ownedCards = [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile]
  return [
    ...ownedCards.map((card) => card.definition.id),
    ...state.relics.map((relic) => relic.id),
    ...state.ownedMembers.map((owned) => owned.memberId),
  ]
}

function buildResult(
  exploration: ExplorationState,
  runScore: number,
  synergyLog: readonly TriggeredSynergy[],
  progress: ProgressSave,
  isClear: boolean,
  options: { persistClearRewards?: boolean } = {},
): { result: RunResult; progress: ProgressSave } {
  const persistClearRewards = options.persistClearRewards ?? true
  let nextProgress = {
    ...unlockIds(progress, deckIds(exploration)),
    highScore: Math.max(progress.highScore, runScore),
    deepestFloor: Math.max(progress.deepestFloor, exploration.floor),
  }
  if (isClear && persistClearRewards) {
    nextProgress = recordClear(nextProgress)
    nextProgress = unlockNextTourRank(nextProgress, exploration.tourRank ?? 0)
    recordTourClear(exploration, runScore)
  }
  return {
    progress: nextProgress,
    result: {
      floor: exploration.floor,
      score: runScore,
      synergyNames: topSynergies(synergyLog).map((synergy) => synergy.name),
      isNewHighScore: runScore > progress.highScore,
      isNewDepth: exploration.floor > progress.deepestFloor,
      isClear,
      clearCount: nextProgress.clearCount,
      tourRank: exploration.tourRank ?? 0,
    },
  }
}

function attachMap(exploration: ExplorationState, random: () => number = Math.random): ExplorationState {
  return {
    ...exploration,
    dungeonMap: generateDungeonMap(0, random, exploration.tourRank ?? 0),
  }
}

function openMap(state: RunState, exploration: ExplorationState): RunState {
  const withMap = exploration.dungeonMap ? exploration : attachMap(exploration)
  return {
    ...state,
    screen: 'map',
    exploration: withMap,
    shop: null,
    effect: null,
    eventSession: null,
    rewardSession: null,
    blessingSession: null,
    restResolved: false,
    pendingClear: false,
    activeMapNodeId: null,
    mapPeek: false,
    rosterOpen: false,
    restScoutCandidates: [],
  }
}

function openEvent(state: RunState, exploration: ExplorationState): RunState {
  const event = pickExplorationEvent(state.lastEventId)
  return {
    ...state,
    screen: 'event',
    exploration,
    shop: null,
    effect: null,
    rewardSession: null,
    restResolved: false,
    mapPeek: false,
    eventSession: { event, resolution: null },
    lastEventId: event.id,
    restScoutCandidates: [],
  }
}

function openShop(
  state: RunState,
  exploration: ExplorationState,
  reward: FloorReward,
  options: { pendingClearAfterLeave?: boolean } = {},
): RunState {
  return {
    ...state,
    screen: 'shop',
    exploration: { ...exploration, scoutDiscountAvailable: true },
    effect: null,
    eventSession: null,
    rewardSession: null,
    mapPeek: false,
    pendingClear: false,
    shop: {
      clearedFloor: exploration.floor,
      reward,
      ...createShopOffers(
        exploration.relics.map((relic) => relic.id),
        exploration.poolTag,
        Math.random,
        exploration.items.length,
      ),
      scoutFlash: null,
      skillPackCandidates: null,
      upgradedThisShop: false,
      removedThisShop: false,
      recruitedThisShop: false,
      costumedThisShop: false,
      costumeCandidates: null,
      pendingClearAfterLeave: options.pendingClearAfterLeave,
    },
    restScoutCandidates: [],
  }
}

function enterLive(state: RunState, exploration: ExplorationState): RunState {
  return {
    ...state,
    screen: 'play',
    exploration: startLive(exploration),
    eventSession: null,
    rewardSession: null,
    restResolved: false,
    mapPeek: false,
    restScoutCandidates: [],
  }
}

function returnToMap(state: RunState, exploration: ExplorationState): RunState {
  let next = exploration
  if (state.activeMapNodeId) {
    next = completeMapNode(exploration, state.activeMapNodeId)
  }
  if (next.dungeonMap && next.dungeonMap.availableNodeIds.length === 0) {
    next = ensureNextMapBlock(next)
  }
  return {
    ...state,
    screen: 'map',
    exploration: next,
    shop: null,
    effect: null,
    eventSession: null,
    rewardSession: null,
    restResolved: false,
    activeMapNodeId: null,
    mapPeek: false,
    rosterOpen: false,
    restScoutCandidates: [],
  }
}

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case 'hydrate-run':
      return {
        ...action.run,
        effect: null,
        mapPeek: false,
        // 進行メタは常に最新の local progress を優先
        progress: state.progress,
      }
    case 'set-tour-rank': {
      const max = state.progress.maxUnlockedTourRank ?? 0
      const selectedTourRank = clampTourRank(Math.min(action.rank, max)) as TourRank
      return {
        ...state,
        selectedTourRank,
        progress: rememberSelectedTourRank(state.progress, selectedTourRank),
      }
    }
    case 'debug-unlock-tour-ranks':
      return {
        ...state,
        progress: unlockAllTourRanks(state.progress),
        selectedTourRank: clampTourRank(state.selectedTourRank),
      }
    case 'select-mode':
      return { ...state, selectedMode: action.mode }
    case 'open-school':
      return { ...blankRun(state.progress, state.selectedMode), screen: 'school' }
    case 'open-free-unit':
      return {
        ...blankRun(
          unlockIds(
            state.progress,
            resolveMemberPool(state.selectedMode).map((member) => member.id),
          ),
          state.selectedMode,
        ),
        screen: 'unit',
        draftUnit: [],
        draftCenterId: null,
      }
    case 'set-start-school':
      return setStartSchool(state, action.schoolId)
    case 'set-start-party-size':
      return setStartPartySize(state, action.partySize)
    case 'roll-start-gacha':
      return rollStartGacha(state)
    case 'set-start-center':
      return setStartCenter(state, action.memberId)
    case 'back-start-setup':
      return backStartSetup(state)
    case 'confirm-start-gacha':
      return confirmStartGacha(state)
    case 'unit-toggle':
      return toggleDraftMember(state, action.member)
    case 'unit-remove':
      return removeDraftMember(state, action.memberId)
    case 'unit-set-center':
      return setDraftCenter(state, action.memberId)
    case 'unit-recommend':
      return recommendDraft(state, action.preset)
    case 'unit-confirm':
      return confirmUnit(state)
    case 'select-map-node':
      return selectMapNode(state, action.nodeId)
    case 'resolve-event':
      return resolveEvent(state, action.choiceId)
    case 'continue-event':
      return continueEvent(state)
    case 'rest-stamina':
      return applyRestRecover(state)
    case 'rest-mental':
      return applyRestRecover(state)
    case 'rest-upgrade':
      return applyRestUpgrade(state, action.instanceId)
    case 'rest-scout':
      return applyRestScout(state, action.memberId)
    case 'rest-remove':
      return applyRestRemove(state, action.instanceId)
    case 'rest-continue':
      return restContinue(state)
    case 'play-card':
      return playCard(state, action.instanceId, action.targetInstanceId)
    case 'use-item':
      return handleUseItem(state, action.slotIndex)
    case 'end-turn':
      return handleEndTurn(state)
    case 'claim-live-clear':
      return handleClaimLiveClear(state)
    case 'center-burst':
      return handleCenterBurst(state)
    case 'swap-hand-card':
      return handleSwapHandCard(state, action.instanceId)
    case 'debug-tokimeki':
      return debugAddTokimeki(state)
    case 'debug-full-heal':
      return debugFullHeal(state)
    case 'debug-jump-floor':
      return debugJumpFloor(state, action.floor)
    case 'debug-awaken-all':
      return debugAwakenAll(state)
    case 'debug-add-member':
      return debugAddMember(state)
    case 'debug-add-relic':
      return debugAddRelic(state)
    case 'debug-stage-slot':
      return debugStageSlot(state)
    case 'debug-live-ap':
      return debugLiveAp(state)
    case 'debug-live-draw':
      return debugLiveDraw(state)
    case 'debug-live-yell':
      return debugLiveYell(state)
    case 'debug-live-clear-target':
      return debugLiveClearTarget(state)
    case 'debug-live-add-trouble':
      return debugLiveAddTrouble(state)
    case 'debug-live-force-elite-trouble':
      return debugLiveForceEliteTrouble(state)
    case 'debug-boss-relic-pick':
      return debugBossRelicPick(state)
    case 'pick-start-blessing':
      return pickStartBlessing(state, action.blessingId)
    case 'finish-effect':
      return finishEffect(state)
    case 'reward-pick-card':
      return rewardPickCard(state, action.cardId)
    case 'reward-skip-card':
      return rewardSkipCard(state)
    case 'reward-pick-boss-relic':
      return rewardPickBossRelic(state, action.relicId)
    case 'reward-skip-boss-relic':
      return rewardSkipBossRelic(state)
    case 'reward-pick-costume':
      return rewardPickCostume(state, action.costumeId, action.instanceId)
    case 'reward-skip-costume':
      return rewardSkipCostume(state)
    case 'reward-continue':
      return rewardContinue(state)
    case 'shop-roll-costumes':
      return shopRollCostumes(state)
    case 'shop-apply-costume':
      return shopApplyCostume(state, action.costumeId, action.instanceId)
    case 'shop-clear-costume-candidates':
      return shopClearCostumeCandidates(state)
    case 'buy-card':
      return buyCard(state, action.offerId)
    case 'buy-relic':
      return buyRelic(state, action.offerId)
    case 'buy-item':
      return buyItem(state, action.offerId)
    case 'buy-stage-slot':
      return buyStageSlot(state)
    case 'upgrade-card':
      return upgradeCard(state, action.instanceId)
    case 'remove-card':
      return removeCard(state, action.instanceId)
    case 'recover-stamina':
      return shopRecover(state, tryRecoverStamina)
    case 'recover-mental':
      return shopRecover(state, tryRecoverMental)
    case 'scout':
      return handleScout(state, action.kind)
    case 'open-skill-pack':
      return handleOpenSkillPack(state)
    case 'pick-skill-pack':
      return handlePickSkillPack(state, action.cardId)
    case 'skip-skill-pack':
      return handleSkipSkillPack(state)
    case 'roster-toggle':
      return handleRosterToggle(state, action.memberId)
    case 'roster-set-center':
      return handleRosterCenter(state, action.memberId)
    case 'toggle-roster-panel':
      return { ...state, rosterOpen: !state.rosterOpen }
    case 'clear-scout-flash':
      return clearScoutFlash(state)
    case 'leave-shop':
      return leaveShop(state)
    case 'toggle-map-peek':
      return { ...state, mapPeek: !state.mapPeek }
    case 'clear-return':
      return clearReturn(state)
    case 'clear-endless':
      return clearEndless(state)
    case 'title':
      return blankRun(state.progress, state.selectedMode)
    default:
      return state
  }
}

function toggleDraftMember(state: RunState, member: MemberDefinition): RunState {
  if (state.screen !== 'unit') return state
  if (state.draftUnit.some((slot) => slot.id === member.id)) {
    return removeDraftMember(state, member.id)
  }
  if (state.draftUnit.length >= INITIAL_STAGE_SLOTS) return state
  const draftUnit = [...state.draftUnit, member]
  return {
    ...state,
    draftUnit,
    draftCenterId: state.draftCenterId ?? member.id,
  }
}

function removeDraftMember(state: RunState, memberId: string): RunState {
  if (state.screen !== 'unit') return state
  const draftUnit = state.draftUnit.filter((member) => member.id !== memberId)
  let draftCenterId = state.draftCenterId
  if (draftCenterId === memberId) {
    draftCenterId = draftUnit.length > 0 ? pickDefaultCenterId(draftUnit) : null
  }
  return { ...state, draftUnit, draftCenterId }
}

function setDraftCenter(state: RunState, memberId: string): RunState {
  if (state.screen !== 'unit') return state
  if (!state.draftUnit.some((member) => member.id === memberId)) return state
  return { ...state, draftCenterId: memberId }
}

function recommendDraft(state: RunState, preset: UnitRecommendPreset): RunState {
  if (state.screen !== 'unit') return state
  const pool = resolveMemberPool(state.selectedMode)
  // フリー編成開始時は初期ステージ枠まで
  const draftUnit = recommendUnit(pool, preset).slice(0, INITIAL_STAGE_SLOTS)
  return {
    ...state,
    draftUnit,
    draftCenterId: draftUnit.length > 0 ? pickDefaultCenterId(draftUnit) : null,
  }
}

function openBlessing(state: RunState, exploration: ExplorationState): RunState {
  return {
    ...state,
    screen: 'blessing',
    exploration,
    blessingSession: { options: pickStartBlessingChoices() },
    shop: null,
    eventSession: null,
    rewardSession: null,
    effect: null,
    result: null,
    restResolved: false,
    pendingClear: false,
    activeMapNodeId: null,
    mapPeek: false,
    rosterOpen: false,
    startGachaMembers: [],
    startCenterId: null,
  }
}

function defaultStartSchoolId(mode: ChallengeMode): SchoolId {
  return SCHOOLS.some((school) => school.id === mode) ? (mode as SchoolId) : 'group_muse'
}

function setStartSchool(state: RunState, schoolId: SchoolId): RunState {
  if (state.screen !== 'school') return state
  return { ...state, startSchoolId: schoolId }
}

function setStartPartySize(state: RunState, partySize: 1 | 2 | 3 | 4): RunState {
  if (state.screen !== 'school') return state
  return { ...state, startPartySize: partySize }
}

function rollStartGacha(state: RunState): RunState {
  if (state.screen !== 'school') return state
  const startGachaMembers = rollStarterMembers(state.startSchoolId, state.startPartySize)
  if (startGachaMembers.length === 0) return state
  return {
    ...state,
    startGachaMembers,
    startCenterId: pickDefaultCenterId(startGachaMembers),
  }
}

function setStartCenter(state: RunState, memberId: string): RunState {
  if (state.screen !== 'school') return state
  if (!state.startGachaMembers.some((member) => member.id === memberId)) return state
  return { ...state, startCenterId: memberId }
}

function backStartSetup(state: RunState): RunState {
  if (state.screen !== 'school') return state
  return {
    ...state,
    startGachaMembers: [],
    startCenterId: null,
  }
}

function confirmStartGacha(state: RunState): RunState {
  if (state.screen !== 'school') return state
  if (state.startGachaMembers.length === 0 || !state.startCenterId) return state
  const exploration = createExplorationFromSchool({
    schoolId: state.startSchoolId,
    starters: state.startGachaMembers,
    centerMemberId: state.startCenterId,
    tourRank: state.selectedTourRank,
  })
  const unlocked = unlockIds(
    state.progress,
    exploration.ownedMembers.map((owned) => owned.memberId),
  )
  return openBlessing(
    {
      ...blankRun(unlocked, state.startSchoolId),
      startSchoolId: state.startSchoolId,
      selectedTourRank: state.selectedTourRank,
    },
    exploration,
  )
}

function confirmUnit(state: RunState): RunState {
  if (state.screen !== 'unit') return state
  // ラン開始時は初期ステージ枠まで
  if (state.draftUnit.length < MIN_UNIT_SIZE || state.draftUnit.length > INITIAL_STAGE_SLOTS) {
    return state
  }
  if (!state.draftCenterId) return state
  const unit = state.draftUnit
  const centerMemberId = state.draftCenterId
  if (!unit.some((member) => member.id === centerMemberId)) return state

  const poolTag = state.selectedMode === 'allstar' ? '' : state.selectedMode
  const exploration = createExplorationFromFreeUnit(
    unit,
    centerMemberId,
    poolTag,
    state.selectedTourRank,
  )
  return openBlessing(
    { ...state, draftUnit: unit, draftCenterId: centerMemberId },
    exploration,
  )
}

function pickStartBlessing(state: RunState, blessingId: string): RunState {
  if (state.screen !== 'blessing' || !state.exploration || !state.blessingSession) return state
  const blessing = state.blessingSession.options.find((item) => item.id === blessingId)
  if (!blessing) return state
  const applied = applyStartBlessing(state.exploration, blessing)
  return openMap(
    { ...state, blessingSession: null },
    applied.state,
  )
}

function selectMapNode(state: RunState, nodeId: string): RunState {
  if (state.screen !== 'map' || !state.exploration) return state
  const entered = enterMapNode(state.exploration, nodeId)
  if (!entered) return state

  if (entered.exhausted) {
    const ended = buildResult(
      entered.state,
      state.runScore,
      state.synergyLog,
      state.progress,
      false,
    )
    return {
      ...state,
      screen: 'result',
      exploration: entered.state,
      progress: ended.progress,
      result: ended.result,
      activeMapNodeId: null,
    }
  }

  const base: RunState = {
    ...state,
    exploration: entered.state,
    activeMapNodeId: nodeId,
    rosterOpen: false,
    mapPeek: false,
  }

  switch (entered.node.type) {
    case 'live':
    case 'elite':
    case 'boss':
      return enterLive(base, entered.state)
    case 'event':
      return openEvent(base, entered.state)
    case 'shop':
      return openShop(base, entered.state, {
        base: 0,
        actionBonus: 0,
        bonus: 0,
        preRankTotal: 0,
        scorePercent: 0,
        rank: 'B',
        rankRate: 1,
        rankBonus: 0,
        total: 0,
      })
    case 'rest':
      return {
        ...base,
        screen: 'rest',
        restResolved: false,
        restScoutCandidates: pickRestScoutCandidates(entered.state),
      }
    default:
      return state
  }
}

function pickRestScoutCandidates(
  exploration: ExplorationState,
  random: () => number = Math.random,
): MemberDefinition[] {
  const owned = new Set(exploration.ownedMembers.map((member) => member.memberId))
  const pool = members.filter((member) => !owned.has(member.id))
  return shuffle(pool, random).slice(0, 3)
}

function resolveEvent(state: RunState, choiceId: string): RunState {
  if (state.screen !== 'event' || !state.exploration || !state.eventSession) return state
  if (state.eventSession.resolution) return state
  const resolution = resolveEventChoice(state.exploration, state.eventSession.event, choiceId)
  if (!resolution) return state

  let progress = state.progress
  if (resolution.earnedTokimeki > 0) {
    progress = addEarnedTokimeki(progress, resolution.earnedTokimeki)
  }
  if (resolution.unlockedCardIds.length > 0) {
    progress = unlockIds(progress, resolution.unlockedCardIds)
  }

  return {
    ...state,
    exploration: resolution.state,
    progress,
    eventSession: {
      ...state.eventSession,
      resolution,
    },
  }
}

function continueEvent(state: RunState): RunState {
  if (state.screen !== 'event' || !state.exploration || !state.eventSession?.resolution) {
    return state
  }
  const resolution = state.eventSession.resolution
  if (resolution.exhausted) {
    const ended = buildResult(resolution.state, state.runScore, state.synergyLog, state.progress, false)
    return {
      ...state,
      screen: 'result',
      eventSession: null,
      exploration: resolution.state,
      progress: ended.progress,
      result: ended.result,
    }
  }
  // マップの event マスはライブなしでマップへ戻る
  return returnToMap({ ...state, eventSession: null }, resolution.state)
}

function applyRest(
  state: RunState,
  update: (exploration: ExplorationState) => ExplorationState,
): RunState {
  if (state.screen !== 'rest' || !state.exploration || state.restResolved) return state
  return {
    ...state,
    exploration: update(state.exploration),
    restResolved: true,
  }
}

function applyRestRecover(state: RunState): RunState {
  return applyRest(state, (exploration) => mapRestMental(mapRestStamina(exploration)))
}

function applyRestUpgrade(state: RunState, instanceId: string): RunState {
  if (state.screen !== 'rest' || !state.exploration || state.restResolved) return state
  const exploration = tryUpgradeCard(state.exploration, instanceId, 0)
  if (!exploration) return state
  return { ...state, exploration, restResolved: true }
}

function tryRemoveCardFree(state: ExplorationState, instanceId: string): ExplorationState | null {
  const deck = [
    ...state.hand,
    ...state.drawPile,
    ...state.discardPile,
    ...state.exhaustedPile,
  ]
  if (!deck.some((card) => card.instanceId === instanceId)) return null
  return {
    ...state,
    hand: state.hand.filter((card) => card.instanceId !== instanceId),
    drawPile: state.drawPile.filter((card) => card.instanceId !== instanceId),
    discardPile: state.discardPile.filter((card) => card.instanceId !== instanceId),
    exhaustedPile: state.exhaustedPile.filter((card) => card.instanceId !== instanceId),
  }
}

function applyRestScout(state: RunState, memberId: string): RunState {
  if (state.screen !== 'rest' || !state.exploration || state.restResolved) return state
  const member = state.restScoutCandidates.find((entry) => entry.id === memberId)
  if (!member) return state
  const recruited = recruitSpecificMemberFree(state.exploration, member)
  return {
    ...state,
    exploration: recruited.state,
    restResolved: true,
  }
}

function applyRestRemove(state: RunState, instanceId: string): RunState {
  if (state.screen !== 'rest' || !state.exploration || state.restResolved) return state
  const exploration = tryRemoveCardFree(state.exploration, instanceId)
  if (!exploration) return state
  return { ...state, exploration, restResolved: true }
}

function restContinue(state: RunState): RunState {
  if (state.screen !== 'rest' || !state.exploration || !state.restResolved) return state
  return returnToMap({ ...state, restScoutCandidates: [] }, state.exploration)
}

function applyClearOutcome(
  state: RunState,
  outcome: {
    state: ExplorationState
    effect: LiveEffect
    reward: FloorReward | null
    unlockedCardIds: string[]
  },
): RunState {
  const runScore = state.runScore + outcome.effect.score
  const synergyLog = [...state.synergyLog, ...outcome.effect.synergies]
  let progress = state.progress
  if (outcome.unlockedCardIds.length > 0) {
    progress = unlockIds(progress, outcome.unlockedCardIds)
  }

  let result: RunResult | null = null
  if (outcome.effect.failed) {
    const ended = buildResult(outcome.state, runScore, synergyLog, progress, false)
    progress = ended.progress
    result = ended.result
  }

  return {
    ...state,
    exploration: outcome.state,
    effect: outcome.effect,
    runScore,
    synergyLog,
    progress,
    result,
    pendingClear: false,
    shop: null,
    rewardSession: null,
  }
}

function playCard(
  state: RunState,
  instanceId: string,
  targetInstanceId?: string,
): RunState {
  if (state.screen !== 'play' || !state.exploration || state.effect) return state
  const playResult = playSkillCard(state.exploration, instanceId, Math.random, {
    targetInstanceId,
  })
  if (!playResult) return state
  if (playResult.kind === 'needs_target') return state
  return applyClearOutcome(state, playResult.outcome)
}

function handleUseItem(state: RunState, slotIndex: number): RunState {
  if (state.screen !== 'play' || !state.exploration || state.effect) return state
  const outcome = useItem(state.exploration, slotIndex, { inLive: true })
  if (!outcome) return state
  return { ...state, exploration: outcome.state }
}

function makeLiveEndEffect(
  cleared: boolean,
  failed: boolean,
  exhausted: boolean,
  cardName: string,
): LiveEffect {
  return {
    score: 0,
    voltageGain: 0,
    focusGain: 0,
    synergies: [],
    cleared,
    failed,
    exhausted,
    cardName,
    memberId: null,
    memberName: null,
    color: null,
    category: 'support',
    isUnique: false,
    isUr: false,
    comboCount: 0,
  }
}

function handleEndTurn(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration || state.effect) return state
  const outcome = endTurn(state.exploration)
  if (outcome.cleared) {
    return applyClearOutcome(state, {
      state: outcome.state,
      reward: null,
      unlockedCardIds: [],
      effect: makeLiveEndEffect(true, false, false, 'ライブ完走'),
    })
  }
  if (outcome.failed) {
    const ended = buildResult(
      outcome.state,
      state.runScore,
      state.synergyLog,
      state.progress,
      false,
    )
    return {
      ...state,
      exploration: outcome.state,
      effect: makeLiveEndEffect(false, true, outcome.exhausted, 'タイムアップ'),
      progress: ended.progress,
      result: ended.result,
    }
  }
  return { ...state, exploration: outcome.state }
}

function handleClaimLiveClear(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration || state.effect) return state
  const outcome = claimLiveClear(state.exploration)
  if (!outcome) return state
  return applyClearOutcome(state, {
    state: outcome.state,
    reward: null,
    unlockedCardIds: [],
    effect: makeLiveEndEffect(true, false, false, 'ライブ終了'),
  })
}

function handleCenterBurst(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration || state.effect) return state
  const playResult = activateCenterBurst(state.exploration)
  if (!playResult || playResult.kind !== 'played') return state
  return applyClearOutcome(state, playResult.outcome)
}

function handleSwapHandCard(state: RunState, instanceId: string): RunState {
  if (state.screen !== 'play' || !state.exploration || state.effect) return state
  const next = swapHandCard(state.exploration, instanceId)
  if (!next) return state
  return { ...state, exploration: next }
}

function requireExploration(state: RunState): ExplorationState | null {
  return state.exploration
}

function debugAddTokimeki(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  return {
    ...state,
    exploration: { ...exploration, tokimeki: exploration.tokimeki + 200 },
  }
}

function debugFullHeal(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  return {
    ...state,
    exploration: {
      ...exploration,
      stamina: exploration.maxStamina,
      mental: exploration.maxMental,
    },
  }
}

function debugJumpFloor(state: RunState, floor: number): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  const clamped = Math.max(1, Math.min(MAIN_CLEAR_FLOOR + 9, Math.floor(floor)))
  const blockIndex = Math.floor((clamped - 1) / MAP_BLOCK_SIZE)
  const map = generateDungeonMap(blockIndex, Math.random, exploration.tourRank ?? 0)
  return {
    ...state,
    screen: 'map',
    effect: null,
    rewardSession: null,
    eventSession: null,
    shop: null,
    activeMapNodeId: null,
    exploration: {
      ...exploration,
      floor: clamped,
      targetScore: baseTargetScoreForFloor(clamped),
      score: 0,
      isTargetCleared: false,
      dungeonMap: map,
      hand: [],
      discardPile: [],
      exhaustedPile: [],
      drawPile: stripLiveTokens([
        ...exploration.drawPile,
        ...exploration.hand,
        ...exploration.discardPile,
        ...exploration.exhaustedPile,
      ]),
      remainingTurns: 0,
    },
  }
}

function debugAwakenAll(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  const ownedMembers = exploration.ownedMembers.map((owned) => ({
    ...owned,
    awakeningLv: owned.awakeningLv + 1,
  }))
  return {
    ...state,
    exploration: syncRosterDerived({ ...exploration, ownedMembers }),
  }
}

function debugAddMember(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  const ownedIds = new Set(exploration.ownedMembers.map((owned) => owned.memberId))
  const pool = members.filter((member) => !ownedIds.has(member.id))
  if (pool.length === 0) return state
  const picked = shuffle(pool, Math.random)[0]!
  const ownedMembers = [
    ...exploration.ownedMembers,
    { memberId: picked.id, awakeningLv: 0 },
  ]
  return {
    ...state,
    exploration: { ...exploration, ownedMembers },
  }
}

function debugAddRelic(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  const owned = new Set(exploration.relics.map((relic) => relic.id))
  const normals = relics.filter(
    (relic) => !owned.has(relic.id) && (relic.tier ?? 'normal') !== 'boss',
  )
  const source = normals.length > 0 ? normals : relics.filter((relic) => !owned.has(relic.id))
  const picked = shuffle(source, Math.random)[0]
  if (!picked) return state
  return {
    ...state,
    exploration: grantRelic(exploration, picked),
  }
}

function debugLiveAp(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration) return state
  return {
    ...state,
    exploration: {
      ...state.exploration,
      ap: state.exploration.ap + 3,
    },
  }
}

function debugLiveDraw(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration) return state
  const dealt = drawCards(state.exploration, 2)
  return { ...state, exploration: { ...state.exploration, ...dealt } }
}

function debugLiveYell(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration) return state
  return {
    ...state,
    exploration: { ...state.exploration, yellGauge: YELL_GAUGE_MAX },
  }
}

function debugLiveClearTarget(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration) return state
  return {
    ...state,
    exploration: {
      ...state.exploration,
      score: Math.max(state.exploration.score, state.exploration.targetScore),
      isTargetCleared: true,
    },
  }
}

function debugLiveAddTrouble(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration) return state
  const turn = currentTurnNumber(state.exploration.remainingTurns)
  return {
    ...state,
    exploration: appendDebugTrouble(state.exploration, turn),
  }
}

function debugLiveForceEliteTrouble(state: RunState): RunState {
  if (state.screen !== 'play' || !state.exploration) return state
  return {
    ...state,
    exploration: {
      ...state.exploration,
      routeType: 'elite_stage',
      troubleSchedule: generateVenueTroubleSchedule({
        routeType: 'elite_stage',
        isBoss: false,
        floor: state.exploration.floor,
        tourRank: state.exploration.tourRank ?? 0,
      }),
      lastBattleLog: ['デバッグ：強敵トラブル予告を再生成'],
    },
  }
}

function debugBossRelicPick(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  const choices = pickBossRelicChoices(exploration.relics)
  if (choices.length === 0) return state
  return {
    ...state,
    screen: 'reward',
    effect: null,
    shop: null,
    eventSession: null,
    blessingSession: null,
    rewardSession: {
      bundle: {
        kind: 'boss',
        floorReward: {
          base: 0,
          actionBonus: 0,
          bonus: 0,
          preRankTotal: 0,
          scorePercent: 100,
          rank: 'B',
          rankRate: 1,
          rankBonus: 0,
          total: 0,
        },
        cardCandidates: [],
        relic: null,
        bossRelicCandidates: choices,
        costumeCandidates: [],
        item: null,
        goToShopAfter: false,
      },
      pickedCard: true,
      skippedCard: true,
      bossRelicPicked: false,
      bossRelicSkipped: false,
      costumePicked: true,
      costumeSkipped: true,
    },
  }
}

function finishEffect(state: RunState): RunState {
  if (!state.effect) return state
  if (state.result) return { ...state, effect: null, screen: 'result' }
  if (!state.effect.cleared || !state.exploration) {
    return { ...state, effect: null }
  }

  const node = state.activeMapNodeId
    ? state.exploration.dungeonMap
      ? findMapNode(state.exploration.dungeonMap, state.activeMapNodeId)
      : undefined
    : undefined
  const kind: RewardBundle['kind'] =
    node?.type === 'boss' || state.exploration.isBoss
      ? 'boss'
      : node?.type === 'elite' || state.exploration.routeType === 'elite_stage'
        ? 'elite'
        : 'live'

  const built = buildRewardBundle(
    state.exploration,
    kind,
    Math.max(0, state.exploration.remainingTurns - 1),
  )
  let progress = recordDepth(
    addEarnedTokimeki(state.progress, built.bundle.floorReward.total),
    built.state.floor,
  )
  if (built.bundle.relic) {
    progress = unlockIds(progress, [built.bundle.relic.id])
  }

  const pendingClear = shouldOfferMainClear(
    built.state.floor,
    built.state.isBoss,
    state.endlessMode,
  )

  return {
    ...state,
    effect: null,
    exploration: built.state,
    progress,
    pendingClear,
    screen: 'reward',
    rewardSession: {
      bundle: built.bundle,
      pickedCard: false,
      skippedCard: false,
      bossRelicPicked: false,
      bossRelicSkipped: false,
      costumePicked: false,
      costumeSkipped: false,
    },
  }
}

function rewardPickCard(state: RunState, cardId: string): RunState {
  if (state.screen !== 'reward' || !state.exploration || !state.rewardSession) return state
  if (state.rewardSession.pickedCard || state.rewardSession.skippedCard) return state
  const card = state.rewardSession.bundle.cardCandidates.find((item) => item.id === cardId)
  if (!card) return state
  return {
    ...state,
    exploration: claimRewardCard(state.exploration, card),
    progress: unlockIds(state.progress, [card.id]),
    rewardSession: { ...state.rewardSession, pickedCard: true },
  }
}

function rewardSkipCard(state: RunState): RunState {
  if (state.screen !== 'reward' || !state.rewardSession) return state
  if (state.rewardSession.pickedCard || state.rewardSession.skippedCard) return state
  return {
    ...state,
    rewardSession: { ...state.rewardSession, skippedCard: true },
  }
}

function rewardPickBossRelic(state: RunState, relicId: string): RunState {
  if (state.screen !== 'reward' || !state.exploration || !state.rewardSession) return state
  if (state.rewardSession.bossRelicPicked || state.rewardSession.bossRelicSkipped) return state
  const relic = state.rewardSession.bundle.bossRelicCandidates.find((item) => item.id === relicId)
  if (!relic) return state
  return {
    ...state,
    exploration: grantRelic(state.exploration, relic),
    progress: unlockIds(state.progress, [relic.id]),
    rewardSession: {
      ...state.rewardSession,
      bossRelicPicked: true,
      bundle: {
        ...state.rewardSession.bundle,
        relic,
      },
    },
  }
}

function rewardSkipBossRelic(state: RunState): RunState {
  if (state.screen !== 'reward' || !state.rewardSession) return state
  if (state.rewardSession.bossRelicPicked || state.rewardSession.bossRelicSkipped) return state
  return {
    ...state,
    rewardSession: { ...state.rewardSession, bossRelicSkipped: true },
  }
}

function rewardPickCostume(
  state: RunState,
  costumeId: string,
  instanceId: string,
): RunState {
  if (state.screen !== 'reward' || !state.exploration || !state.rewardSession) return state
  if (state.rewardSession.costumePicked || state.rewardSession.costumeSkipped) return state
  const candidates = state.rewardSession.bundle.costumeCandidates ?? []
  if (!candidates.includes(costumeId as CostumeId)) return state
  const next = applyCostumeToCard(state.exploration, instanceId, costumeId as CostumeId)
  if (!next) return state
  return {
    ...state,
    exploration: next,
    rewardSession: { ...state.rewardSession, costumePicked: true },
  }
}

function rewardSkipCostume(state: RunState): RunState {
  if (state.screen !== 'reward' || !state.rewardSession) return state
  if (state.rewardSession.costumePicked || state.rewardSession.costumeSkipped) return state
  return {
    ...state,
    rewardSession: { ...state.rewardSession, costumeSkipped: true },
  }
}

function rewardContinue(state: RunState): RunState {
  if (state.screen !== 'reward' || !state.exploration || !state.rewardSession) return state
  const { bundle } = state.rewardSession
  const cardDone = state.rewardSession.pickedCard || state.rewardSession.skippedCard
  const bossChoices = bundle.bossRelicCandidates ?? []
  const bossDone =
    bossChoices.length === 0 ||
    state.rewardSession.bossRelicPicked ||
    state.rewardSession.bossRelicSkipped
  const costumeChoices = bundle.costumeCandidates ?? []
  const costumeDone =
    costumeChoices.length === 0 ||
    state.rewardSession.costumePicked ||
    state.rewardSession.costumeSkipped
  if (!cardDone || !bossDone || !costumeDone) return state
  if (bundle.goToShopAfter) {
    return openShop(state, state.exploration, bundle.floorReward, {
      pendingClearAfterLeave: state.pendingClear,
    })
  }
  return returnToMap(state, state.exploration)
}

function shopRollCostumes(state: RunState): RunState {
  if (state.screen !== 'shop' || !state.shop || !state.exploration) return state
  if (state.shop.costumedThisShop || state.shop.costumeCandidates) return state
  return {
    ...state,
    shop: {
      ...state.shop,
      costumeCandidates: pickCostumeChoices(BALANCE_CONFIG.shop.SHOP_COSTUME_CHOICES),
    },
  }
}

function shopClearCostumeCandidates(state: RunState): RunState {
  if (state.screen !== 'shop' || !state.shop) return state
  return {
    ...state,
    shop: { ...state.shop, costumeCandidates: null },
  }
}

function shopApplyCostume(
  state: RunState,
  costumeId: string,
  instanceId: string,
): RunState {
  if (state.screen !== 'shop' || !state.shop || !state.exploration) return state
  if (state.shop.costumedThisShop) return state
  const candidates = state.shop.costumeCandidates ?? []
  if (!candidates.includes(costumeId as CostumeId)) return state
  const target = [
    ...state.exploration.drawPile,
    ...state.exploration.hand,
    ...state.exploration.discardPile,
    ...state.exploration.exhaustedPile,
  ].find((card) => card.instanceId === instanceId)
  if (!target || !canWearCostume(target)) return state

  const cost = scaledShopCost(
    SHOP_COSTUME_BASE_COST +
      SHOP_COSTUME_STEP_COST * (state.exploration.shopCostumeUses ?? 0),
    state.exploration.relics,
    state.exploration.tourRank ?? 0,
  )
  if (state.exploration.tokimeki < cost) return state

  const applied = applyCostumeToCard(state.exploration, instanceId, costumeId as CostumeId)
  if (!applied) return state

  return {
    ...state,
    exploration: {
      ...applied,
      tokimeki: applied.tokimeki - cost,
      shopCostumeUses: (applied.shopCostumeUses ?? 0) + 1,
    },
    shop: {
      ...state.shop,
      costumedThisShop: true,
      costumeCandidates: null,
    },
  }
}

function handleScout(state: RunState, kind: ScoutKind): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop) return state
  if (state.shop.skillPackCandidates) return state
  if (state.shop.recruitedThisShop) return state
  const result = performScout(state.exploration, kind)
  if (!result) return state
  return {
    ...state,
    exploration: result.state,
    progress: unlockIds(state.progress, [result.member.id]),
    shop: {
      ...state.shop,
      recruitedThisShop: true,
      scoutFlash: {
        kind: result.kind,
        memberId: result.member.id,
        memberName: result.member.name,
        color: result.member.color,
        awakeningLv: result.awakeningLv,
        uniqueCard: result.uniqueCard,
      },
    },
  }
}

function handleOpenSkillPack(state: RunState): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop) return state
  if (state.shop.skillPackCandidates) return state
  const opened = openSkillPack(state.exploration)
  if (!opened) return state
  return {
    ...state,
    exploration: opened.state,
    shop: {
      ...state.shop,
      skillPackCandidates: opened.offer.candidates,
      scoutFlash: null,
    },
  }
}

function handlePickSkillPack(state: RunState, cardId: string): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop?.skillPackCandidates) {
    return state
  }
  const card = state.shop.skillPackCandidates.find((candidate) => candidate.id === cardId)
  if (!card) return state
  return {
    ...state,
    exploration: pickSkillPackCard(state.exploration, card),
    progress: unlockIds(state.progress, [card.id]),
    shop: { ...state.shop, skillPackCandidates: null },
  }
}

function handleSkipSkillPack(state: RunState): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop?.skillPackCandidates) {
    return state
  }
  return {
    ...state,
    exploration: skipSkillPack(state.exploration),
    shop: { ...state.shop, skillPackCandidates: null },
  }
}

function handleRosterToggle(state: RunState, memberId: string): RunState {
  if ((state.screen !== 'shop' && state.screen !== 'map') || !state.exploration) return state
  const exploration = toggleActiveMember(state.exploration, memberId)
  if (!exploration) return state
  return { ...state, exploration }
}

function handleRosterCenter(state: RunState, memberId: string): RunState {
  if ((state.screen !== 'shop' && state.screen !== 'map') || !state.exploration) return state
  const exploration = setCenterMember(state.exploration, memberId)
  if (!exploration) return state
  return { ...state, exploration }
}

function clearScoutFlash(state: RunState): RunState {
  if (!state.shop) return state
  return { ...state, shop: { ...state.shop, scoutFlash: null } }
}

function shopUpgradeCost(state: ExplorationState): number {
  const raw = SHOP_UPGRADE_BASE_COST + SHOP_UPGRADE_STEP_COST * (state.shopUpgradeUses ?? 0)
  return scaledShopCost(raw, state.relics, state.tourRank ?? 0)
}

function shopDeleteCost(state: ExplorationState): number {
  const raw = SHOP_DELETE_BASE_COST + SHOP_DELETE_STEP_COST * (state.shopDeleteUses ?? 0)
  return scaledShopCost(raw, state.relics, state.tourRank ?? 0)
}

function buyCard(state: RunState, offerId: string): RunState {
  if (state.screen !== 'shop' || !state.shop || !state.exploration) return state
  const offer = state.shop.cardOffers.find((candidate) => candidate.offerId === offerId)
  if (!offer) return state
  const exploration = tryAddCard(state.exploration, offer.card, CARD_ACQUIRE_COST)
  if (!exploration) return state
  return {
    ...state,
    exploration,
    progress: unlockIds(state.progress, [offer.card.id]),
    shop: {
      ...state.shop,
      cardOffers: state.shop.cardOffers.filter((candidate) => candidate.offerId !== offerId),
    },
  }
}

function buyRelic(state: RunState, offerId: string): RunState {
  if (state.screen !== 'shop' || !state.shop || !state.exploration) return state
  const offer = state.shop.relicOffers.find((candidate) => candidate.offerId === offerId)
  if (!offer) return state
  const exploration = tryBuyRelic(state.exploration, offer.relic)
  if (!exploration) return state
  return {
    ...state,
    exploration,
    progress: unlockIds(state.progress, [offer.relic.id]),
    shop: {
      ...state.shop,
      relicOffers: state.shop.relicOffers.filter((candidate) => candidate.offerId !== offerId),
    },
  }
}

function buyItem(state: RunState, offerId: string): RunState {
  if (state.screen !== 'shop' || !state.shop || !state.exploration) return state
  const offer = state.shop.itemOffers.find((candidate) => candidate.offerId === offerId)
  if (!offer) return state
  const exploration = tryBuyItem(state.exploration, offer.item)
  if (!exploration) return state
  return {
    ...state,
    exploration,
    shop: {
      ...state.shop,
      itemOffers: state.shop.itemOffers.filter((candidate) => candidate.offerId !== offerId),
    },
  }
}

function buyStageSlot(state: RunState): RunState {
  if (state.screen !== 'shop' || !state.exploration) return state
  const current = resolveStageSlotLimit(state.exploration)
  if (!canExpandStageSlots(current)) return state
  const cost = scaledShopCost(
    stageSlotExpandCost(current),
    state.exploration.relics,
    state.exploration.tourRank ?? 0,
  )
  if (state.exploration.tokimeki < cost) return state
  return {
    ...state,
    exploration: {
      ...state.exploration,
      tokimeki: state.exploration.tokimeki - cost,
      stageSlotLimit: Math.min(MAX_STAGE_SLOTS, current + 1),
    },
  }
}

function debugStageSlot(state: RunState): RunState {
  const exploration = requireExploration(state)
  if (!exploration) return state
  const current = resolveStageSlotLimit(exploration)
  if (!canExpandStageSlots(current)) return state
  return {
    ...state,
    exploration: {
      ...exploration,
      stageSlotLimit: Math.min(MAX_STAGE_SLOTS, current + 1),
    },
  }
}

function upgradeCard(state: RunState, instanceId: string): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop) return state
  if (state.shop.upgradedThisShop) return state
  const cost = shopUpgradeCost(state.exploration)
  const exploration = tryUpgradeCard(state.exploration, instanceId, cost)
  if (!exploration) return state
  return {
    ...state,
    exploration: { ...exploration, shopUpgradeUses: (exploration.shopUpgradeUses ?? 0) + 1 },
    shop: { ...state.shop, upgradedThisShop: true },
  }
}

function removeCard(state: RunState, instanceId: string): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop) return state
  if (state.shop.removedThisShop) return state
  const exploration = tryRemoveCard(state.exploration, instanceId, shopDeleteCost(state.exploration))
  if (!exploration) return state
  return {
    ...state,
    exploration: { ...exploration, shopDeleteUses: (exploration.shopDeleteUses ?? 0) + 1 },
    shop: { ...state.shop, removedThisShop: true },
  }
}

function shopRecover(
  state: RunState,
  _update: (exploration: ExplorationState) => ExplorationState | null,
): RunState {
  // ショップでの無制限回復は撤去
  return state
}

function leaveShop(state: RunState): RunState {
  if (state.screen !== 'shop' || !state.exploration || !state.shop) return state
  if (state.shop.pendingClearAfterLeave) {
    // F9踏破時点で図鑑・ランク解放を確定（エンドレス続行でも記録）
    const ended = buildResult(
      state.exploration,
      state.runScore,
      state.synergyLog,
      state.progress,
      true,
    )
    return {
      ...state,
      screen: 'clear',
      shop: null,
      rewardSession: null,
      pendingClear: true,
      progress: ended.progress,
      result: ended.result,
    }
  }
  return returnToMap(state, state.exploration)
}

function clearReturn(state: RunState): RunState {
  if (state.screen !== 'clear' || !state.exploration) return state
  const result =
    state.result ??
    buildResult(state.exploration, state.runScore, state.synergyLog, state.progress, true, {
      persistClearRewards: false,
    }).result
  return {
    ...state,
    screen: 'result',
    pendingClear: false,
    shop: null,
    progress: state.progress,
    result,
  }
}

function clearEndless(state: RunState): RunState {
  if (state.screen !== 'clear' || !state.exploration) return state
  let exploration = state.exploration
  if (state.activeMapNodeId) {
    exploration = completeMapNode(exploration, state.activeMapNodeId)
  }
  exploration = ensureNextMapBlock(exploration)
  return openMap(
    { ...state, endlessMode: true, pendingClear: false, activeMapNodeId: null },
    exploration,
  )
}

// 型の再エクスポート（UI用）
export type { RewardBundle, RelicDefinition, ItemDefinition }
