import type {
  ExplorationState,
  MemberDefinition,
  OwnedMember,
  RelicDefinition,
  SkillCardDefinition,
  SkillCardInstance,
  DeckState,
} from '../types/game.ts'
import { FIRST_FLOOR_TARGET_SCORE, MAX_HAND_SIZE, MAX_PLAY_CARDS } from '../types/game.ts'
import { INITIAL_STAGE_SLOTS } from './partyBalance.ts'
import { MAX_MENTAL, MAX_STAMINA } from './survivalRules.ts'

/**
 * 配列をシャッフルした新しい配列を返す。
 * random は 0 以上 1 未満の数値を返す関数。
 */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    const current = next[index]
    next[index] = next[swapIndex]
    next[swapIndex] = current
  }
  return next
}

/** 定義からカード実体を作る。copies は各定義の枚数 */
export function instantiateDeck(
  definitions: readonly SkillCardDefinition[],
  copies = 1,
): SkillCardInstance[] {
  if (copies < 1 || !Number.isInteger(copies)) {
    throw new Error('カード枚数は1以上の整数です')
  }

  const cards: SkillCardInstance[] = []
  for (const definition of definitions) {
    for (let copy = 0; copy < copies; copy += 1) {
      cards.push({
        instanceId: `${definition.id}#${copy + 1}`,
        definition,
      })
    }
  }
  return cards
}

/** 同じ定義が複数回含まれていても、通し番号で実体化する */
export function instantiateDefinitions(
  definitions: readonly SkillCardDefinition[],
): SkillCardInstance[] {
  const counts = new Map<string, number>()
  return definitions.map((definition) => {
    const next = (counts.get(definition.id) ?? 0) + 1
    counts.set(definition.id, next)
    return {
      instanceId: `${definition.id}#${next}`,
      definition,
    }
  })
}

/**
 * 捨て札をシャッフルして山札の下へ戻す。
 * 山札の末尾（一番上）にある既存のカード順は維持する。
 */
export function reshuffleDiscardIntoDraw(
  state: DeckState,
  random: () => number = Math.random,
): DeckState {
  if (state.discardPile.length === 0) {
    return state
  }

  return {
    drawPile: [...shuffle(state.discardPile, random), ...state.drawPile],
    hand: [...state.hand],
    discardPile: [],
  }
}

/**
 * 山札の上から count 枚を手札へ加える。
 * 山札が尽きたら捨て札をリシャッフルして引き続ける。
 */
export function drawCards(
  state: DeckState,
  count: number,
  random: () => number = Math.random,
): DeckState {
  if (count <= 0) {
    return state
  }

  const drawPile = [...state.drawPile]
  let discardPile = [...state.discardPile]
  const drawn: SkillCardInstance[] = []

  while (drawn.length < count) {
    if (drawPile.length === 0) {
      if (discardPile.length === 0) {
        break
      }
      drawPile.push(...shuffle(discardPile, random))
      discardPile = []
    }

    const card = drawPile.pop()
    if (!card) {
      break
    }
    drawn.push(card)
  }

  return {
    drawPile,
    hand: [...state.hand, ...drawn],
    discardPile,
  }
}

/** 指定した instanceId のカードを手札から捨て札へ移す */
export function discardCards(state: DeckState, instanceIds: readonly string[]): DeckState {
  const pending = new Set(instanceIds)
  const hand: SkillCardInstance[] = []
  const moved: SkillCardInstance[] = []

  for (const card of state.hand) {
    if (pending.has(card.instanceId)) {
      moved.push(card)
      pending.delete(card.instanceId)
    } else {
      hand.push(card)
    }
  }

  return {
    drawPile: [...state.drawPile],
    hand,
    discardPile: [...state.discardPile, ...moved],
  }
}

/** 手札をすべて捨て札へ移す */
export function discardHand(state: DeckState): DeckState {
  if (state.hand.length === 0) {
    return state
  }
  return {
    drawPile: [...state.drawPile],
    hand: [],
    discardPile: [...state.discardPile, ...state.hand],
  }
}

/** スタンバイ以外の手札だけ捨て札へ移す（カスタム衣装の温存含む） */
export function discardHandKeepingStandby(state: DeckState): DeckState {
  if (state.hand.length === 0) return state
  const kept: SkillCardInstance[] = []
  const discarded: SkillCardInstance[] = []
  for (const card of state.hand) {
    if (card.definition.standby || card.costumeId === 'standby') kept.push(card)
    else discarded.push(card)
  }
  return {
    drawPile: [...state.drawPile],
    hand: kept,
    discardPile: [...state.discardPile, ...discarded],
  }
}

/**
 * opening カードを優先して count 枚引く。
 * 山札内の opening を先に手札へ移し、不足分は通常ドローで補う。
 */
export function drawCardsPreferOpening(
  state: DeckState,
  count: number,
  random: () => number = Math.random,
): DeckState {
  if (count <= 0) return state

  const drawPile = [...state.drawPile]
  const opening: SkillCardInstance[] = []
  const rest: SkillCardInstance[] = []
  for (const card of drawPile) {
    if (card.definition.opening || card.costumeId === 'opening') opening.push(card)
    else rest.push(card)
  }

  const preferred = shuffle(opening, random)
  const takenPreferred: SkillCardInstance[] = []
  while (takenPreferred.length < count && preferred.length > 0) {
    takenPreferred.push(preferred.pop()!)
  }

  const remainingDraw = [...preferred, ...rest]
  const afterPreferred: DeckState = {
    drawPile: remainingDraw,
    hand: [...state.hand, ...takenPreferred],
    discardPile: [...state.discardPile],
  }

  const stillNeed = count - takenPreferred.length
  if (stillNeed <= 0) return afterPreferred
  return drawCards(afterPreferred, stillNeed, random)
}

function takeMatchingCard(
  pile: SkillCardInstance[],
  predicate: (card: SkillCardInstance) => boolean,
  random: () => number,
): { card: SkillCardInstance; rest: SkillCardInstance[] } | null {
  const matches = pile
    .map((card, index) => ({ card, index }))
    .filter((entry) => predicate(entry.card))
  if (matches.length === 0) return null
  const picked = matches[Math.floor(random() * matches.length)]!
  return {
    card: picked.card,
    rest: [...pile.slice(0, picked.index), ...pile.slice(picked.index + 1)],
  }
}

/**
 * 1ターン目用スマートドロー。
 * opening → 固有 → アピール → バフ系を優先し、お邪魔は通常札がある限り後回し。
 */
export function drawSmartFirstTurnHand(
  state: DeckState,
  count: number,
  random: () => number = Math.random,
): DeckState {
  if (count <= 0) return state

  let drawPile = [...state.drawPile]
  const hand: SkillCardInstance[] = [...state.hand]

  const pushTaken = (card: SkillCardInstance) => {
    hand.push(card)
  }

  // 1. opening 全優先
  while (hand.length < count) {
    const taken = takeMatchingCard(
      drawPile,
      (card) =>
        (Boolean(card.definition.opening) || card.costumeId === 'opening') &&
        !card.definition.isCurse,
      random,
    )
    if (!taken) break
    drawPile = taken.rest
    pushTaken(taken.card)
  }

  // 2. 固有スキルが無ければ1枚
  if (
    hand.length < count &&
    !hand.some((card) => Boolean(card.definition.memberId))
  ) {
    const taken = takeMatchingCard(
      drawPile,
      (card) => Boolean(card.definition.memberId) && !card.definition.isCurse,
      random,
    )
    if (taken) {
      drawPile = taken.rest
      pushTaken(taken.card)
    }
  }

  // 3. アピールが無ければ1枚
  if (
    hand.length < count &&
    !hand.some(
      (card) => card.definition.category === 'appeal' && !card.definition.isCurse,
    )
  ) {
    const taken = takeMatchingCard(
      drawPile,
      (card) => card.definition.category === 'appeal' && !card.definition.isCurse,
      random,
    )
    if (taken) {
      drawPile = taken.rest
      pushTaken(taken.card)
    }
  }

  // 4. バフ／サポートが無ければ1枚
  const isBuff = (card: SkillCardInstance) => {
    const cat = card.definition.category
    return (
      !card.definition.isCurse &&
      (cat === 'voltage' || cat === 'focus' || cat === 'support' || cat === 'anthem')
    )
  }
  if (hand.length < count && !hand.some(isBuff)) {
    const taken = takeMatchingCard(drawPile, isBuff, random)
    if (taken) {
      drawPile = taken.rest
      pushTaken(taken.card)
    }
  }

  // 5. 残りはお邪魔以外を優先、尽きればお邪魔も可
  while (hand.length < count && drawPile.length > 0) {
    const nonCurse = takeMatchingCard(
      drawPile,
      (card) => !card.definition.isCurse,
      random,
    )
    if (nonCurse) {
      drawPile = nonCurse.rest
      pushTaken(nonCurse.card)
      continue
    }
    const any = takeMatchingCard(drawPile, () => true, random)
    if (!any) break
    drawPile = any.rest
    pushTaken(any.card)
  }

  return {
    drawPile: shuffle(drawPile, random),
    hand,
    discardPile: [...state.discardPile],
  }
}

export interface InitialExplorationOptions {
  random?: () => number
  tokimeki?: number
  relics?: readonly RelicDefinition[]
  stamina?: number
  mental?: number
  poolTag?: string
  centerMemberId: string
  unitPassiveMult?: number
  unitApBonus?: number
  maxStamina?: number
  maxMental?: number
  selectedSchool?: string
  isRandomSchoolStart?: boolean
  ownedMembers?: readonly OwnedMember[]
  activeMemberIds?: readonly string[]
  schoolStartingVoltage?: number
  schoolFirstTurnApBonus?: number
  schoolUniqueBaseScaleBonus?: number
  schoolFocusGainRate?: number
  schoolMentalHealRate?: number
  schoolCarryApMax?: number
  schoolScoutDiscount?: number
  schoolSmallUnitUniqueBonus?: number
  schoolCrossoverBonus?: number
  stageSlotLimit?: number
  tourRank?: number
}

/**
 * 編成と初期スキルデッキから探索状態を作る。
 * ライブ開始（手札ドロー）はルート選択後の startLive で行う。
 */
export function createInitialExploration(
  unit: readonly MemberDefinition[],
  skillDefinitions: readonly SkillCardDefinition[],
  options: InitialExplorationOptions,
): ExplorationState {
  const random = options.random ?? Math.random
  const maxStamina = options.maxStamina ?? MAX_STAMINA
  const maxMental = options.maxMental ?? MAX_MENTAL
  const stamina = options.stamina ?? maxStamina
  const mental = options.mental ?? maxMental
  const playable = skillDefinitions.filter((definition) => !definition.isCurse)
  const deck = shuffle(instantiateDefinitions(playable), random)
  const activeMemberIds = [...(options.activeMemberIds ?? unit.map((member) => member.id))]
  const ownedMembers: OwnedMember[] = [
    ...(options.ownedMembers ??
      unit.map((member) => ({ memberId: member.id, awakeningLv: 0 }))),
  ]

  return {
    drawPile: deck,
    hand: [],
    discardPile: [],
    exhaustedPile: [],
    floor: 1,
    targetScore: FIRST_FLOOR_TARGET_SCORE,
    score: 0,
    isTargetCleared: false,
    remainingTurns: 0,
    ap: 0,
    turnAp: 0,
    voltage: 0,
    focus: 0,
    cardsPlayedThisTurn: 0,
    tokimeki: options.tokimeki ?? 0,
    relics: [...(options.relics ?? [])],
    isBoss: false,
    stamina,
    mental,
    poolTag: options.poolTag ?? '',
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
    unit: [...unit],
    centerMemberId: options.centerMemberId,
    unitPassiveMult: options.unitPassiveMult ?? 0,
    unitApBonus: options.unitApBonus ?? 0,
    maxStamina,
    maxMental,
    lastPlayedColor: null,
    lastPlayedMemberId: null,
    selectedSchool: options.selectedSchool ?? 'allstar',
    isRandomSchoolStart: options.isRandomSchoolStart ?? false,
    ownedMembers,
    activeMemberIds,
    stageSlotLimit: options.stageSlotLimit ?? INITIAL_STAGE_SLOTS,
    carriedAp: 0,
    schoolStartingVoltage: options.schoolStartingVoltage ?? 0,
    schoolFirstTurnApBonus: options.schoolFirstTurnApBonus ?? 0,
    schoolUniqueBaseScaleBonus: options.schoolUniqueBaseScaleBonus ?? 0,
    schoolFocusGainRate: options.schoolFocusGainRate ?? 1,
    schoolMentalHealRate: options.schoolMentalHealRate ?? 1,
    schoolCarryApMax: options.schoolCarryApMax ?? 0,
    schoolScoutDiscount: options.schoolScoutDiscount ?? 0,
    schoolSmallUnitUniqueBonus: options.schoolSmallUnitUniqueBonus ?? 0,
    schoolCrossoverBonus: options.schoolCrossoverBonus ?? 0,
    scoutDiscountAvailable: true,
    shopUpgradeUses: 0,
    shopDeleteUses: 0,
    shopRecruitUses: 0,
    shopCostumeUses: 0,
    songThemeId: null,
    tourRank: options.tourRank ?? 0,
    items: [],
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
    dungeonMap: null,
  }
}
