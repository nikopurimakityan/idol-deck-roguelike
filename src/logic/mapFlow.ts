import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { findBossById } from '../data/bosses.ts'
import { pickCostumeChoices, type CostumeId } from '../data/customCostumes.ts'
import { findItemById, listNormalRelics } from '../data/index.ts'
import type {
  ExplorationState,
  ItemDefinition,
  MapNode,
  RelicDefinition,
  SkillCardDefinition,
} from '../types/game.ts'
import { MAX_HAND_SIZE, MAX_PLAY_CARDS } from '../types/game.ts'
import { purgeLiveTokensFromState, stripLiveTokens } from '../data/tokenCards.ts'
import { listDeck } from './explorationActions.ts'
import { shuffle } from './deckManager.ts'
import { baseTargetScoreForFloor, rewardForClear, type FloorReward } from './floorRules.ts'
import { grantRandomItem } from './itemEngine.ts'
import { pickBiasedRewardCards } from './rewardDraft.ts'
import {
  advanceToNextBlock,
  findMapNode,
  progressMapAfterVisit,
} from './mapGenerator.ts'
import { MAIN_CLEAR_FLOOR } from './routeManager.ts'
import { applyLargePartyVictoryStamina } from './partyBalance.ts'
import { applyPostLiveStaminaLoss, grantRelic, restHealMult } from './relicPassives.ts'
import { pickBossRelicChoices } from './startBlessingEngine.ts'
import { applyTourTargetMult, tourEffectsOf } from './tourRankOps.ts'
import {
  ENTRY_SHORTFALL_MENTAL_PENALTY,
  FLOOR_STAMINA_COST,
  clampGauge,
  clampStaminaOutsideLive,
} from './survivalRules.ts'

/** 部室での無料回復量 */
export const MAP_REST_RECOVER = 35

/** 通常ライブのアイテムドロップ率 */
export const LIVE_ITEM_DROP_RATE = 0.28

export interface RewardBundle {
  kind: 'live' | 'elite' | 'boss'
  floorReward: FloorReward
  cardCandidates: SkillCardDefinition[]
  relic: RelicDefinition | null
  /** ボス撃破時のボスレリック3択（未所持から） */
  bossRelicCandidates: RelicDefinition[]
  /** 強敵撃破時のカスタム衣装3択 */
  costumeCandidates: CostumeId[]
  item: ItemDefinition | null
  goToShopAfter: boolean
  /** 大所帯ライブ後の追加スタミナ消費 */
  largePartyStaminaDrain?: number
  /** ボスレリックによるライブ終了追加スタミナ消費 */
  bossRelicStaminaDrain?: number
}

/** ライブ用に山札をまとめ、戦闘フラグをリセットする（階層は変えない） */
export function resetPilesForNextNode(state: ExplorationState): ExplorationState {
  // トークンは永続デッキへ絶対に混ぜない
  const pooled = stripLiveTokens(listDeck(state))
  return {
    ...purgeLiveTokensFromState(state),
    drawPile: pooled,
    hand: [],
    discardPile: [],
    exhaustedPile: [],
    score: 0,
    isTargetCleared: false,
    remainingTurns: 0,
    ap: 0,
    turnAp: 0,
    voltage: 0,
    focus: 0,
    cardsPlayedThisTurn: 0,
    routeType: null,
    bossId: null,
    stageTitle: '',
    stageDetail: '',
    maxPlayCards: MAX_PLAY_CARDS,
    fixedOpeningAp: null,
    actionStaminaCost: 0,
    tagBasePenalties: {},
    rewardTokimekiRate: 1,
    eliteCardReward: false,
    clearTokimekiBonus: 0,
    songThemeId: null,
    lastPlayedColor: null,
    lastPlayedMemberId: null,
    cardsExhaustedThisLive: 0,
    nextTurnApBonus: 0,
    nextTurnDrawBonus: 0,
    nextTurnApPenalty: 0,
    nextAppealMult: 1,
    turnScoreMult: 1,
    turnMultBonus: 0,
    nextVoltageMult: 1,
    nextFocusMult: 1,
    partJacked: false,
    mentalBarrier: 0,
    beliefThisTurn: false,
    stageMode: 'none',
    activeImitations: [],
    troubleSchedule: [],
    lastBattleLog: [],
    zeroCostInstanceIds: [],
    turnCostBlessings: [],
    currentMaxHandSize: MAX_HAND_SIZE,
    isFirstTurnOfLive: false,
    retriggerArmed: false,
    partForecast: [],
    activeAnthems: [],
    yellGauge: 0,
    centerBurstUsed: false,
    encoreDrawsThisTurn: 0,
    mulliganUsesThisTurn: 0,
  }
}

/**
 * マップノードへ進入：スタミナ消費＋階層適用＋ギミック設定。
 * 移動／入場コストでは絶対にゲームオーバーにせず、最低 STA 1 を残す。
 * （exhausted は互換のため残すが常に false）
 */
export function enterMapNode(
  state: ExplorationState,
  nodeId: string,
): { state: ExplorationState; node: MapNode; exhausted: boolean } | null {
  const map = state.dungeonMap
  if (!map) return null
  if (!map.availableNodeIds.includes(nodeId)) return null
  const node = findMapNode(map, nodeId)
  if (!node) return null

  const rawAfter = state.stamina - FLOOR_STAMINA_COST
  const stamina = clampStaminaOutsideLive(rawAfter, state.maxStamina)
  const unpaid = Math.max(0, 1 - rawAfter)
  const mental =
    unpaid > 0
      ? Math.max(1, state.mental - unpaid * ENTRY_SHORTFALL_MENTAL_PENALTY)
      : state.mental

  let working = resetPilesForNextNode({
    ...state,
    stamina,
    mental,
    floor: node.floor,
  })
  working = applyNodeModifiers(working, node)
  return { state: working, node, exhausted: false }
}

function applyNodeModifiers(state: ExplorationState, node: MapNode): ExplorationState {
  const baseTarget = baseTargetScoreForFloor(node.floor)
  let targetRate = 1
  let rewardRate = 1
  let maxPlayCards: number = MAX_PLAY_CARDS
  let actionStaminaCost = 0
  let tagBasePenalties: Record<string, number> = {}
  let clearTokimekiBonus = 0
  let fixedOpeningAp: number | null = null
  let stageTitle = ''
  let stageDetail = ''
  let bossId: string | null = null
  let isBoss = false
  let routeType: ExplorationState['routeType'] = null

  if (node.type === 'live') {
    routeType = 'event_and_stage'
    stageTitle = '通常ライブ'
    stageDetail = '標準の目標スコアと報酬'
  } else if (node.type === 'elite') {
    routeType = 'elite_stage'
    targetRate = BALANCE_CONFIG.floor.ELITE_TARGET_RATE
    rewardRate = 2
    stageTitle = '強敵ライブ'
    stageDetail = `目標${BALANCE_CONFIG.floor.ELITE_TARGET_RATE}倍・豪華戦利品`
  } else if (node.type === 'event') {
    routeType = 'event_and_stage'
    stageTitle = '探索イベント'
    stageDetail = 'ライブなしの探索'
  } else if (node.type === 'shop') {
    routeType = 'shop'
    stageTitle = 'ショップ＆スカウト'
    stageDetail = '休憩エリア'
  } else if (node.type === 'rest') {
    routeType = 'rest_spot'
    stageTitle = '部室'
    stageDetail = 'トキメキ消費なしで回復かレッスン'
  } else if (node.type === 'boss') {
    routeType = 'boss'
    isBoss = true
    bossId = node.bossId ?? null
    const boss = bossId ? findBossById(bossId) : undefined
    stageTitle = boss ? `ボス：${boss.name}` : 'ボスライブ'
    stageDetail = boss?.description ?? ''
    targetRate = BALANCE_CONFIG.floor.BOSS_TARGET_RATE
    if (boss) {
      for (const effect of boss.effects) {
        if (effect.type === 'tag_base_penalty' && effect.tag) {
          tagBasePenalties = {
            ...tagBasePenalties,
            [effect.tag]: (tagBasePenalties[effect.tag] ?? 0) + effect.value,
          }
        }
        if (effect.type === 'max_play_cards') {
          maxPlayCards = Math.max(1, Math.floor(effect.value))
        }
        if (effect.type === 'fixed_redraws') {
          fixedOpeningAp = Math.max(1, Math.floor(effect.value))
        }
        if (effect.type === 'action_stamina_cost') {
          actionStaminaCost = Math.max(0, Math.floor(effect.value))
        }
        if (effect.type === 'target_score_rate') {
          targetRate = effect.value
        }
        if (effect.type === 'clear_tokimeki_bonus') {
          clearTokimekiBonus += Math.floor(effect.value)
        }
      }
    }
  }

  const isLiveNode = node.type === 'live' || node.type === 'elite' || node.type === 'boss'

  return {
    ...state,
    floor: node.floor,
    routeType,
    bossId,
    isBoss,
    stageTitle,
    stageDetail,
    maxPlayCards,
    fixedOpeningAp,
    actionStaminaCost:
      actionStaminaCost +
      (node.type === 'boss' && node.floor === 9
        ? tourEffectsOf(state).finalBossActionStaminaExtra
        : 0),
    tagBasePenalties,
    rewardTokimekiRate: rewardRate,
    eliteCardReward: false,
    clearTokimekiBonus,
    targetScore: applyTourTargetMult(
      Math.floor(baseTarget * targetRate),
      state.tourRank ?? 0,
      node.type === 'elite' ? 'elite' : node.type === 'boss' ? 'boss' : 'live',
      node.floor,
    ),
    songThemeId: isLiveNode ? (node.songThemeId ?? null) : null,
  }
}

/** ノード完了後にマップ上の位置を進める（次ブロック生成は別関数） */
export function completeMapNode(
  state: ExplorationState,
  nodeId: string,
): ExplorationState {
  const map = state.dungeonMap
  if (!map) return state
  const node = findMapNode(map, nodeId)
  if (!node) return state

  return {
    ...resetPilesForNextNode(state),
    dungeonMap: progressMapAfterVisit(map, nodeId),
    floor: node.floor,
  }
}

/** ブロック終端で次の9階層マップを生成する */
export function ensureNextMapBlock(
  state: ExplorationState,
  random: () => number = Math.random,
): ExplorationState {
  const map = state.dungeonMap
  if (!map || map.availableNodeIds.length > 0) return state
  return {
    ...state,
    dungeonMap: advanceToNextBlock(map, random, state.tourRank ?? 0),
  }
}

/** クリア報酬バンドルを組み立て、状態へトキメキ等を即時反映する */
export function buildRewardBundle(
  state: ExplorationState,
  kind: 'live' | 'elite' | 'boss',
  remainingTurns: number,
  random: () => number = Math.random,
): { state: ExplorationState; bundle: RewardBundle } {
  const floorReward = rewardForClear(state.floor, Math.max(0, remainingTurns), {
    rate: state.rewardTokimekiRate,
    bonus:
      state.clearTokimekiBonus +
      (kind === 'boss' ? BALANCE_CONFIG.floor.BOSS_CLEAR_TOKIMEKI_BONUS : 0),
    score: state.score,
    targetScore: state.targetScore,
  })

  const drained = applyLargePartyVictoryStamina({
    ...purgeLiveTokensFromState(state),
    tokimeki: state.tokimeki + floorReward.total,
  })
  let working: ExplorationState = drained.state
  const postLive = applyPostLiveStaminaLoss(working)
  working = postLive.state
  const tourDrain = tourEffectsOf(working).postLiveStaminaExtra
  if (tourDrain > 0) {
    working = {
      ...working,
      // クリア直後の追加消費でもマップ上で即死しないよう最低1を残す
      stamina: clampStaminaOutsideLive(working.stamina - tourDrain, working.maxStamina),
    }
  }
  // B3F / B6F などブロック終端以外のボス撃破後に最大スタミナの一部を回復
  if (
    kind === 'boss' &&
    working.floor % 9 !== 0 &&
    BALANCE_CONFIG.floor.BOSS_MID_CLEAR_STAMINA_HEAL_RATE > 0
  ) {
    const heal = Math.floor(
      working.maxStamina * BALANCE_CONFIG.floor.BOSS_MID_CLEAR_STAMINA_HEAL_RATE,
    )
    if (heal > 0) {
      working = {
        ...working,
        stamina: clampGauge(working.stamina + heal, working.maxStamina),
      }
    }
  }

  const cardCandidates = pickBiasedRewardCards(working, 3, random)

  let relic: RelicDefinition | null = null
  let bossRelicCandidates: RelicDefinition[] = []
  let costumeCandidates: CostumeId[] = []
  if (kind === 'elite') {
    const unowned = listNormalRelics().filter(
      (item) => !working.relics.some((owned) => owned.id === item.id),
    )
    const pool = unowned.length > 0 ? unowned : listNormalRelics()
    const picked = shuffle(pool, random)[0]
    if (picked && !working.relics.some((owned) => owned.id === picked.id)) {
      working = grantRelic(working, picked)
      relic = picked
    }
    costumeCandidates = pickCostumeChoices(
      BALANCE_CONFIG.shop.ELITE_COSTUME_CHOICES,
      random,
    )
  } else if (kind === 'boss') {
    bossRelicCandidates = pickBossRelicChoices(working.relics, random)
  }

  let item: ItemDefinition | null = null
  const shouldItem =
    kind === 'elite' || kind === 'boss' || (kind === 'live' && random() < LIVE_ITEM_DROP_RATE)
  if (shouldItem) {
    const granted = grantRandomItem(working, random)
    working = granted.state
    if (granted.itemId) {
      item = findItemById(granted.itemId) ?? null
    }
  }

  return {
    state: working,
    bundle: {
      kind,
      floorReward,
      cardCandidates,
      relic,
      bossRelicCandidates,
      costumeCandidates,
      item,
      goToShopAfter: kind === 'boss',
      ...(drained.drain > 0 ? { largePartyStaminaDrain: drained.drain } : {}),
      ...(postLive.drain > 0 ? { bossRelicStaminaDrain: postLive.drain } : {}),
    },
  }
}

/** 報酬ドラフトでカードを1枚獲得 */
export function claimRewardCard(
  state: ExplorationState,
  card: SkillCardDefinition,
): ExplorationState {
  const used = new Set(listDeck(state).map((entry) => entry.instanceId))
  let copy = 1
  let instanceId = `${card.id}#${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${card.id}#${copy}`
  }
  return {
    ...state,
    discardPile: [...state.discardPile, { instanceId, definition: card }],
  }
}

export function shouldOfferMainClear(floor: number, isBoss: boolean, endlessMode: boolean): boolean {
  return isBoss && floor === MAIN_CLEAR_FLOOR && !endlessMode
}

/** 部室の実効回復量（ボスレリックの rest_heal_mult＋ツアーランク反映） */
export function restRecoverAmount(state: ExplorationState): number {
  const tourMult = tourEffectsOf(state).restHealMult
  return Math.round(MAP_REST_RECOVER * restHealMult(state.relics) * tourMult)
}

/** 部室：スタミナ回復 */
export function mapRestStamina(state: ExplorationState): ExplorationState {
  const amount = restRecoverAmount(state)
  return {
    ...state,
    stamina: clampGauge(state.stamina + amount, state.maxStamina),
  }
}

/** 部室：メンタル回復 */
export function mapRestMental(state: ExplorationState): ExplorationState {
  const amount = Math.round(restRecoverAmount(state) * state.schoolMentalHealRate)
  return {
    ...state,
    mental: clampGauge(state.mental + amount, state.maxMental),
  }
}
