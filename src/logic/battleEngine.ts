import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { findSkillCardById } from '../data/index.ts'
import {
  songThemeFirstTurnApBonus,
  songThemeFocusMult,
  songThemeMentalCostMult,
  songThemeScoreMult,
  songThemeVoltageMult,
} from './songThemeOps.ts'
import {
  isLiveTokenCard,
  purgeLiveTokensFromState,
} from '../data/tokenCards.ts'
import type {
  ActiveImitation,
  ExplorationState,
  MemberDefinition,
  SkillCardDefinition,
  SkillCardInstance,
  SkillEffect,
  SpotlightPart,
  StageMode,
  TriggeredSynergy,
} from '../types/game.ts'
import {
  AP_PER_TURN,
  BASE_DRAW_COUNT,
  CENTER_BURST_SCALE,
  TURNS_PER_LIVE,
  YELL_GAUGE_MAX,
  YELL_PER_CARD,
  YELL_VOLTAGE_BONUS,
} from '../types/game.ts'
import {
  applyBlessingHand,
  extendHandLimit,
  resolveMaxHandSize,
  resolvePlayCost,
  reshuffleNonStandbyHand,
  spawnTokens,
} from './cardOps.ts'
import {
  discardHandKeepingStandby,
  drawCards,
  drawSmartFirstTurnHand,
  instantiateDefinitions,
  shuffle,
} from './deckManager.ts'
import {
  displayCardName,
  normalizeRelicEffects,
  resolveSkillRuntime,
  skillNeedsTarget,
  type SkillRuntime,
} from './effectHelpers.ts'
import type { FloorReward } from './floorRules.ts'
import {
  anthemTurnApBonus,
  anthemTurnDrawBonus,
  appealSpotlightMult,
  applyAnthemOnPlay,
  applyAnthemTurnStart,
  currentSpotlightPart,
  currentTurnNumber,
  generatePartForecast,
  spotlightPartLabel,
  toActiveAnthem,
} from './liveBoosts.ts'
import { ensureSmallPartyUniqueInHand } from './partyBalance.ts'
import { buildUniqueForState } from './rosterEngine.ts'
import { calculateAppeal, curseCountInDeck } from './scoreEngine.ts'
import {
  ANXIETY_CARD_ID,
  STAMINA_FATIGUE_THRESHOLD,
  applyMentalDamage,
  clampGauge,
  isExhausted,
  isUnstableMental,
} from './survivalRules.ts'
import {
  centerMember,
  evaluateUnitPassives,
  getUnitStyleBonus,
  isSoloSupportScoreBoostActive,
  SOLO_SUPPORT_SCORE_MULT,
  unitSynergyStartingFocus,
  unitSynergyStartingVoltage,
  unitSynergyTurnStartFocus,
  unitSynergyTurnStartVoltage,
} from './unitBuilder.ts'
import {
  applyStartLiveCurses,
  resolveLiveHandSizeCap,
  sumRelicValue,
} from './relicPassives.ts'
import {
  generateVenueTroubleSchedule,
  resolveVenueTroublesForTurn,
} from './venueTrouble.ts'

const HIGH_TENSION_SCORE_MULT = BALANCE_CONFIG.stageMode.HIGH_TENSION_SCORE_MULT
const HIGH_TENSION_END_TURN_MENTAL_LOSS =
  BALANCE_CONFIG.stageMode.HIGH_TENSION_END_TURN_MENTAL_LOSS
const COOL_EXIT_AP_GAIN = BALANCE_CONFIG.stageMode.COOL_EXIT_AP_GAIN

/** アピールスコアをイミテーションへ吸収し、入るスコアを減算する */
function absorbScoreIntoImitations(
  imitations: readonly ActiveImitation[],
  score: number,
): { imitations: ActiveImitation[]; remainingScore: number; absorbed: number } {
  if (score <= 0 || imitations.length === 0) {
    return { imitations: [...imitations], remainingScore: score, absorbed: 0 }
  }
  let remaining = score
  const next = imitations.map((im) => ({ ...im }))
  for (const im of next) {
    if (remaining <= 0) break
    const want = Math.floor(score * im.absorbRate)
    const take = Math.min(want, remaining)
    if (take > 0) {
      im.storedScore += take
      remaining -= take
    }
  }
  return {
    imitations: next,
    remainingScore: remaining,
    absorbed: score - remaining,
  }
}

/** 条件に合うイミテーションを放出し、スコア加算する */
function releaseImitations(
  state: ExplorationState,
  predicate: (im: ActiveImitation) => boolean,
): { state: ExplorationState; logs: string[]; released: number } {
  const keep: ActiveImitation[] = []
  const logs: string[] = []
  let released = 0
  for (const im of state.activeImitations) {
    if (!predicate(im)) {
      keep.push(im)
      continue
    }
    const gain = Math.floor(im.storedScore * im.releaseMult)
    released += gain
    logs.push(
      `イミテーション「${im.name}」放出！ +${gain}（蓄積${im.storedScore}×${im.releaseMult}）`,
    )
  }
  if (released <= 0 && logs.length === 0) {
    return { state, logs: [], released: 0 }
  }
  return {
    state: {
      ...state,
      score: state.score + released,
      activeImitations: keep,
      isTargetCleared: state.isTargetCleared || state.score + released >= state.targetScore,
    },
    logs,
    released,
  }
}

function shouldReleaseAtTurnStart(im: ActiveImitation, turnNumber: number): boolean {
  if (im.trigger === 'next_turn') return turnNumber > im.createdTurn
  if (im.trigger === 'final_turn') return turnNumber === TURNS_PER_LIVE
  return false
}

function resolveNextStageMode(
  current: StageMode,
  mode: 'high_tension' | 'cool' | 'toggle' | 'none',
): StageMode {
  if (mode === 'toggle') {
    return current === 'high_tension' ? 'cool' : 'high_tension'
  }
  return mode
}

export interface LiveEffect {
  score: number
  voltageGain: number
  focusGain: number
  synergies: TriggeredSynergy[]
  cleared: boolean
  failed: boolean
  exhausted?: boolean
  /** このプレイで初めて目標達成した（FEVER突入・バトルは続行） */
  feverReached?: boolean
  cardName: string
  memberId: string | null
  memberName: string | null
  color: string | null
  category: SkillCardDefinition['category']
  /** 固有スキルか */
  isUnique: boolean
  /** URレアか */
  isUr: boolean
  /** このターン何枚目の使用か（コンボSE用） */
  comboCount: number
  /** センター・バースト発動か */
  isCenterBurst?: boolean
  /** バトルログ（アンコール・ドローなど） */
  battleLog?: string[]
}

export interface PlayCardOutcome {
  state: ExplorationState
  effect: LiveEffect
  reward: FloorReward | null
  unlockedCardIds: string[]
}

export type PlayCardResult =
  | { kind: 'played'; outcome: PlayCardOutcome }
  | { kind: 'needs_target'; mode: 'exhaust_other' | 'zero_cost_other'; sourceInstanceId: string }

/** カード選択時の副作用なしプレビュー差分 */
export interface CardPlayPreview {
  canPlay: boolean
  reason?: string
  scoreDelta: number
  imitationStoredDelta: number
  voltageDelta: number
  focusDelta: number
  mentalDelta: number
  barrierDelta: number
  staminaDelta: number
  apDelta: number
  nextTurnApDelta: number
  nextStageMode?: StageMode
  nextPart?: SpotlightPart
}

function listAllCards(state: ExplorationState): SkillCardInstance[] {
  return [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile]
}

function nextInstanceId(state: ExplorationState, definitionId: string): string {
  const used = new Set(listAllCards(state).map((card) => card.instanceId))
  let copy = 1
  let instanceId = `${definitionId}#${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${definitionId}#${copy}`
  }
  return instanceId
}

function createAnxietyInstance(state: ExplorationState): SkillCardInstance {
  const definition = findSkillCardById(ANXIETY_CARD_ID)
  if (!definition) {
    throw new Error('お邪魔カード「不安」が見つかりません')
  }
  return {
    instanceId: nextInstanceId(state, definition.id),
    definition,
  }
}

function hasRetriggerRelic(state: ExplorationState): boolean {
  for (const relic of state.relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'retrigger_first_if_unit_le' && state.unit.length <= effect.maxUnit) {
        return true
      }
    }
  }
  return false
}

function firstTurnApBonus(state: ExplorationState): number {
  let bonus = 0
  for (const relic of state.relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'first_turn_ap') bonus += effect.value
    }
  }
  return bonus
}

function extraDrawFromRelics(state: ExplorationState): number {
  let bonus = sumRelicValue(state.relics, 'extra_draw_always')
  for (const relic of state.relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'extra_draw_if_unit_ge' && state.unit.length >= effect.minUnit) {
        bonus += effect.value
      }
    }
  }
  return bonus
}

function relicMaxApBonus(state: ExplorationState): number {
  return sumRelicValue(state.relics, 'max_ap_bonus')
}

function applyFocusOnExhaust(state: ExplorationState, exhaustedCount: number): ExplorationState {
  if (exhaustedCount <= 0) return state
  let focusGain = 0
  for (const relic of state.relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      if (effect.type === 'focus_when_exhausted') {
        focusGain += effect.value * exhaustedCount
      }
    }
  }
  if (focusGain <= 0) return state
  return { ...state, focus: state.focus + focusGain }
}

function applyVoltageOnPlayCount(state: ExplorationState): ExplorationState {
  let voltageGain = 0
  for (const relic of state.relics) {
    for (const effect of normalizeRelicEffects(relic)) {
      // 閾値にちょうど到達したとき1回だけ発動
      if (
        effect.type === 'voltage_when_cards_played' &&
        state.cardsPlayedThisTurn === effect.threshold
      ) {
        voltageGain += effect.value
      }
    }
  }
  if (voltageGain <= 0) return state
  return { ...state, voltage: state.voltage + voltageGain }
}

/** ターン開始時のAP。疲労時は1ターン目相当で-1。ボスfixed_redrawsはturnAp上限として扱う */
export function resolveTurnAp(
  stamina: number,
  baseAp: number,
  options: { fatigueApplies?: boolean; fixedAp?: number | null } = {},
): number {
  if (options.fixedAp != null && options.fixedAp > 0) {
    return options.fixedAp
  }
  const fatigue = options.fatigueApplies !== false && stamina <= STAMINA_FATIGUE_THRESHOLD
  return Math.max(1, baseAp - (fatigue ? 1 : 0))
}

/** 使用後に除外へ送るべきか（トークン／使い切り／お邪魔／アンセム／ライトドレス） */
function shouldRemoveToExhaust(
  card: SkillCardInstance,
  runtime: SkillRuntime,
  isAnthem: boolean,
): boolean {
  if (isAnthem || card.definition.isCurse) return true
  if (runtime.exhaustSelf) return true
  if (card.exhaust || card.isToken) return true
  if (card.definition.exhaust || card.definition.isToken) return true
  if (card.costumeId === 'quick') return true
  if (isLiveTokenCard(card)) return true
  return (card.definition.effects ?? []).some((effect) => effect.type === 'exhaust_self')
}

/**
 * ライブ開始処理。山札を組み直し、手札5・AP3で1ターン目を始める。
 */
export function startLive(
  state: ExplorationState,
  random: () => number = Math.random,
  options: { fixedOpeningAp?: number | null } = {},
): ExplorationState {
  // 前ライブから残留したトークンを永続デッキへ混ぜない
  const sanitized = purgeLiveTokensFromState(state)
  const allCards = [
    ...sanitized.hand,
    ...sanitized.drawPile,
    ...sanitized.discardPile,
    ...sanitized.exhaustedPile,
  ]
  let working: ExplorationState = {
    ...sanitized,
    hand: [],
    discardPile: [],
    exhaustedPile: [],
    drawPile: shuffle(allCards, random),
    score: 0,
    isTargetCleared: false,
    remainingTurns: TURNS_PER_LIVE,
    partForecast: generatePartForecast(random),
    activeAnthems: [],
    yellGauge: 0,
    centerBurstUsed: false,
    encoreDrawsThisTurn: 0,
    mulliganUsesThisTurn: BALANCE_CONFIG.hand.MULLIGAN_USES_PER_TURN,
    voltage:
      state.schoolStartingVoltage +
      unitSynergyStartingVoltage(state.unit) +
      unitSynergyTurnStartVoltage(state.unit),
    focus: unitSynergyStartingFocus(state.unit) + unitSynergyTurnStartFocus(state.unit),
    cardsPlayedThisTurn: 0,
    lastPlayedColor: null,
    lastPlayedMemberId: null,
    carriedAp: 0,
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
    troubleSchedule: generateVenueTroubleSchedule(state, random),
    lastBattleLog: [],
    zeroCostInstanceIds: [],
    turnCostBlessings: [],
    currentMaxHandSize: resolveLiveHandSizeCap(state.relics),
    isFirstTurnOfLive: true,
    retriggerArmed: hasRetriggerRelic({ ...state, unit: state.unit }),
  }

  if (isUnstableMental(working.mental)) {
    working = {
      ...working,
      discardPile: [...working.discardPile, createAnxietyInstance(working)],
    }
  }

  working = applyStartLiveCurses(working, random)

  const baseAp =
    AP_PER_TURN +
    (working.unitApBonus || getUnitStyleBonus(working.unit.length).apBonus) +
    relicMaxApBonus(working)
  const openingAp =
    resolveTurnAp(working.stamina, baseAp, {
      fatigueApplies: true,
      fixedAp: options.fixedOpeningAp ?? working.fixedOpeningAp,
    }) +
    Math.min(state.carriedAp, state.schoolCarryApMax) +
    state.schoolFirstTurnApBonus +
    firstTurnApBonus(working) +
    songThemeFirstTurnApBonus(working.songThemeId)

  const drawCount = turnStartDrawCount(
    working,
    extraDrawFromRelics(working) + anthemTurnDrawBonus(working),
  )
  // 1ターン目はスマートドローで事故手札を防ぐ
  const dealt = drawSmartFirstTurnHand(working, drawCount, random)
  let withAnthem = applyAnthemTurnStart({ ...working, ...dealt })
  withAnthem = ensureSmallPartyUniqueInHand(withAnthem)
  return {
    ...withAnthem,
    ap: openingAp,
    turnAp: openingAp,
    cardsPlayedThisTurn: 0,
    carriedAp: 0,
    encoreDrawsThisTurn: 0,
    mulliganUsesThisTurn: BALANCE_CONFIG.hand.MULLIGAN_USES_PER_TURN,
  }
}

/** ターン開始時に引く枚数（基準ドロー＋追加・手札上限考慮） */
function turnStartDrawCount(state: ExplorationState, extraDraw: number): number {
  const handCap = resolveMaxHandSize(state)
  const desired = BASE_DRAW_COUNT + extraDraw
  return Math.max(0, Math.min(desired, handCap - state.hand.length))
}

/** 手札0枚ならアンコール・ドローを試みる */
function maybeEncoreDraw(
  state: ExplorationState,
  random: () => number,
): { state: ExplorationState; logs: string[] } {
  const logs: string[] = []
  let working = state
  const maxEncore = BALANCE_CONFIG.hand.MAX_ENCORE_DRAWS_PER_TURN
  const encoreCount = BALANCE_CONFIG.hand.ENCORE_DRAW_COUNT
  while (
    working.hand.length === 0 &&
    working.encoreDrawsThisTurn < maxEncore &&
    (working.drawPile.length > 0 || working.discardPile.length > 0)
  ) {
    const room = Math.max(0, resolveMaxHandSize(working) - working.hand.length)
    const drawCount = Math.min(encoreCount, room)
    if (drawCount <= 0) break
    const dealt = drawCards(working, drawCount, random)
    working = {
      ...working,
      ...dealt,
      encoreDrawsThisTurn: working.encoreDrawsThisTurn + 1,
    }
    logs.push(`アンコール・ドロー！手札を${drawCount}枚補充`)
  }
  return { state: working, logs }
}

function resolvePerformer(
  card: SkillCardDefinition,
  unit: readonly MemberDefinition[],
  centerMemberId: string,
): { memberId: string; color: string } {
  if (card.memberId) {
    const owner = unit.find((member) => member.id === card.memberId)
    if (owner) {
      return { memberId: owner.id, color: owner.color }
    }
  }
  const center = centerMember(unit, centerMemberId)
  return {
    memberId: center.id,
    color: card.color ?? center.color,
  }
}

function effectiveCost(card: SkillCardInstance, runtime: SkillRuntime, state: ExplorationState): number {
  return resolvePlayCost(card, runtime, state)
}

function applySinglePlay(
  state: ExplorationState,
  card: SkillCardInstance,
  runtime: SkillRuntime,
  targetInstanceId: string | undefined,
  random: () => number,
  options: { isRetrigger?: boolean; virtual?: boolean } = {},
): {
  state: ExplorationState
  scoreGain: number
  voltageGain: number
  focusGain: number
  synergies: TriggeredSynergy[]
  logs: string[]
} | null {
  const isRetrigger = Boolean(options.isRetrigger)
  const virtual = Boolean(options.virtual)
  const cost = isRetrigger || virtual ? 0 : effectiveCost(card, runtime, state)
  if (!isRetrigger && !virtual && state.ap < cost) return null
  const logs: string[] = []

  const cardsPlayedBefore = state.cardsPlayedThisTurn
  const curseCount = curseCountInDeck(listAllCards(state))
  const baseScore =
    runtime.baseScore +
    runtime.scorePerCardsPlayed * cardsPlayedBefore +
    runtime.scorePerExhausted * state.cardsExhaustedThisLive +
    runtime.scorePerCurse * curseCount

  const extraMult =
    runtime.multPerCardsPlayed * cardsPlayedBefore +
    runtime.multPerExhausted * state.cardsExhaustedThisLive +
    runtime.multPerCurse * curseCount

  const unitPassives = evaluateUnitPassives(state.unit)
  const center = centerMember(state.unit, state.centerMemberId)
  const spotlight = appealSpotlightMult(
    card.definition.attribute,
    currentSpotlightPart(state),
    center.attribute,
  )
  const shouldAppeal =
    baseScore > 0 ||
    card.definition.category === 'appeal' ||
    runtime.scorePerCardsPlayed > 0 ||
    runtime.scorePerExhausted > 0 ||
    runtime.scorePerCurse > 0

  const highTensionMult =
    state.stageMode === 'high_tension' ? HIGH_TENSION_SCORE_MULT : 1
  const appeal = shouldAppeal
    ? calculateAppeal(card.definition, state.relics, {
        focus: state.focus,
        voltage: state.voltage,
        unitPassiveMult: state.unitPassiveMult,
        mental: state.mental,
        tagBasePenalties: state.tagBasePenalties,
        unitPassives,
        baseScoreOverride: baseScore,
        effectiveCost: cost,
        extraMult: extraMult + state.turnMultBonus,
        nextAppealMult: state.nextAppealMult,
        turnScoreMult: state.turnScoreMult * highTensionMult,
        curseCount,
        spotlightMult: spotlight.total,
      })
    : null

  let scoreGain = appeal?.finalScore ?? 0
  if (scoreGain > 0) {
    scoreGain = Math.round(
      scoreGain *
        songThemeScoreMult(state.songThemeId, card, cost, cardsPlayedBefore),
    )
  }
  // イミテーション吸収前にソロ応援補正を乗せる（preview も同一）
  if (scoreGain > 0 && isSoloSupportScoreBoostActive(state)) {
    scoreGain = Math.round(scoreGain * SOLO_SUPPORT_SCORE_MULT)
  }
  const consumedNextAppeal = Boolean(appeal) && state.nextAppealMult !== 1

  // 基本gainを先に解決し、既存ブーストを消費してから後段で次ブーストを付与する
  // カスタム衣装の即時ボーナスを先に足す
  let voltageGain = runtime.voltageGain + (card.costumeId === 'hype' ? 6 : 0)
  let focusGain = Math.round(
    (runtime.focusGain + (card.costumeId === 'sparkle' ? 4 : 0)) * state.schoolFocusGainRate,
  )
  // 楽曲テーマの獲得量補正
  voltageGain = Math.round(voltageGain * songThemeVoltageMult(state.songThemeId))
  focusGain = Math.round(focusGain * songThemeFocusMult(state.songThemeId))

  let nextVoltageMult = state.nextVoltageMult
  let nextFocusMult = state.nextFocusMult
  if (voltageGain > 0 && nextVoltageMult !== 1) {
    voltageGain = Math.floor(voltageGain * nextVoltageMult)
    nextVoltageMult = 1
  }
  if (focusGain > 0 && nextFocusMult !== 1) {
    focusGain = Math.floor(focusGain * nextFocusMult)
    nextFocusMult = 1
  }
  if (runtime.nextVoltageMult > 1) {
    nextVoltageMult = Math.max(nextVoltageMult, runtime.nextVoltageMult)
  }
  if (runtime.nextFocusMult > 1) {
    nextFocusMult = Math.max(nextFocusMult, runtime.nextFocusMult)
  }

  const mentalGain = Math.round(runtime.mentalGain * state.schoolMentalHealRate)
  const beliefActive = state.beliefThisTurn || (!isRetrigger && !virtual && runtime.belief)
  const rawStaminaDrain =
    runtime.staminaCost + (isRetrigger || virtual ? 0 : state.actionStaminaCost)
  const staminaDrain = beliefActive ? 0 : rawStaminaDrain
  if (beliefActive && rawStaminaDrain > 0) {
    logs.push('ビリーフでダメージ無効！')
  }

  // 既存イミテーションへアピールスコアを吸収（このカードが後段で追加する分は含めない）
  let activeImitations = [...state.activeImitations]
  if (scoreGain > 0 && activeImitations.length > 0) {
    const absorbed = absorbScoreIntoImitations(activeImitations, scoreGain)
    activeImitations = absorbed.imitations
    scoreGain = absorbed.remainingScore
    if (absorbed.absorbed > 0) {
      logs.push(`イミテーションがスコア${absorbed.absorbed}を吸収`)
    }
  }

  let nextHand =
    isRetrigger || virtual
      ? state.hand
      : state.hand.filter((entry) => entry.instanceId !== card.instanceId)

  let exhaustedAdded = 0
  let discardPile = state.discardPile
  let exhaustedPile = state.exhaustedPile
  let apGainFromTarget = 0
  let scoreFromTarget = 0
  let zeroCostIds = [...state.zeroCostInstanceIds].filter((id) => id !== card.instanceId)
  let activeAnthems = [...state.activeAnthems]

  if (!isRetrigger && !virtual) {
    if (runtime.exhaustOther && targetInstanceId && targetInstanceId !== card.instanceId) {
      const targetIndex = nextHand.findIndex((entry) => entry.instanceId === targetInstanceId)
      if (targetIndex >= 0) {
        const target = nextHand[targetIndex]!
        nextHand = nextHand.filter((_, index) => index !== targetIndex)
        exhaustedPile = [...exhaustedPile, target]
        exhaustedAdded += 1
        if (runtime.exhaustOther.reward === 'ap') {
          apGainFromTarget += runtime.exhaustOther.value
        } else {
          scoreFromTarget += runtime.exhaustOther.value
        }
      }
    }

    if (runtime.zeroCostOtherHand && targetInstanceId && targetInstanceId !== card.instanceId) {
      if (nextHand.some((entry) => entry.instanceId === targetInstanceId)) {
        if (!zeroCostIds.includes(targetInstanceId)) {
          zeroCostIds = [...zeroCostIds, targetInstanceId]
        }
      }
    }

    const isAnthem = card.definition.category === 'anthem'
    // トークン／使い切りはカテゴリーを問わず必ず除外（捨て札へ送らない）
    const removeToExhaust = shouldRemoveToExhaust(card, runtime, isAnthem)
    if (removeToExhaust) {
      exhaustedPile = [...exhaustedPile, card]
      exhaustedAdded += 1
    } else {
      discardPile = [...discardPile, card]
    }
    if (isAnthem) {
      const active = toActiveAnthem(card.definition)
      if (active) activeAnthems = [...activeAnthems, active]
    }
  }

  const cardsPlayedThisTurn = isRetrigger
    ? state.cardsPlayedThisTurn
    : state.cardsPlayedThisTurn + 1

  const anthemGain =
    isRetrigger
      ? { score: 0, voltage: 0, ap: 0 }
      : applyAnthemOnPlay({ ...state, activeAnthems }, cardsPlayedThisTurn)

  // 除外報酬・アンセム加算にも同じソロ応援補正を適用
  let bonusScore = scoreFromTarget + anthemGain.score
  if (bonusScore > 0 && isSoloSupportScoreBoostActive(state)) {
    bonusScore = Math.round(bonusScore * SOLO_SUPPORT_SCORE_MULT)
  }
  const awardedScore = scoreGain + bonusScore

  const yellGain =
    isRetrigger || virtual
      ? 0
      : YELL_PER_CARD + (voltageGain > 0 ? YELL_VOLTAGE_BONUS : 0)

  let nextVoltage = state.voltage + voltageGain + anthemGain.voltage
  if (runtime.calmDown > 0) {
    nextVoltage = Math.max(0, nextVoltage - runtime.calmDown)
  }

  let nextMental = clampGauge(state.mental + mentalGain, state.maxMental)
  let nextBarrier = state.mentalBarrier
  const mentalCostEffective = Math.round(
    runtime.mentalCost * songThemeMentalCostMult(state.songThemeId),
  )
  if (mentalCostEffective > 0) {
    const mentalResult = applyMentalDamage(
      { mental: nextMental, mentalBarrier: nextBarrier, beliefThisTurn: beliefActive },
      mentalCostEffective,
    )
    nextMental = mentalResult.mental
    nextBarrier = mentalResult.mentalBarrier
    logs.push(...mentalResult.logs)
  }
  if (!isRetrigger && !virtual && runtime.mentalBarrier > 0) {
    nextBarrier += runtime.mentalBarrier
  }

  let nextAp = state.ap - cost + runtime.apGain + apGainFromTarget + anthemGain.ap
  let nextStageMode = state.stageMode

  let working: ExplorationState = {
    ...state,
    hand: nextHand,
    discardPile,
    exhaustedPile,
    activeAnthems,
    activeImitations,
    lastBattleLog: [],
    ap: nextAp,
    voltage: nextVoltage,
    focus: state.focus + focusGain,
    score: state.score + awardedScore,
    cardsPlayedThisTurn,
    stamina: clampGauge(state.stamina - staminaDrain, state.maxStamina),
    mental: nextMental,
    mentalBarrier: nextBarrier,
    beliefThisTurn: beliefActive,
    cardsExhaustedThisLive: state.cardsExhaustedThisLive + exhaustedAdded,
    nextTurnApBonus: state.nextTurnApBonus + runtime.nextTurnAp,
    nextTurnDrawBonus: state.nextTurnDrawBonus + runtime.nextTurnDraw,
    nextTurnApPenalty: state.nextTurnApPenalty + runtime.nextTurnApLoss,
    nextAppealMult:
      runtime.nextAppealMult > 1
        ? Math.max(state.nextAppealMult, runtime.nextAppealMult)
        : consumedNextAppeal
          ? 1
          : state.nextAppealMult,
    nextVoltageMult,
    nextFocusMult,
    turnMultBonus: state.turnMultBonus + runtime.turnMultBonus,
    zeroCostInstanceIds: zeroCostIds,
    yellGauge: Math.min(YELL_GAUGE_MAX, state.yellGauge + yellGain),
    lastPlayedColor: resolvePerformer(card.definition, state.unit, state.centerMemberId).color,
    lastPlayedMemberId: resolvePerformer(card.definition, state.unit, state.centerMemberId).memberId,
  }

  working = applyFocusOnExhaust(working, exhaustedAdded)

  // カード操作系効果（リトリガー時は再適用しない）
  if (!isRetrigger && !virtual) {
    if (runtime.belief) {
      logs.push('ビリーフ発動！このターン減少無効')
    }
    if (runtime.mentalBarrier > 0) {
      logs.push(`メンタルバリア +${runtime.mentalBarrier}`)
    }
    if (runtime.stageMode) {
      const previous = working.stageMode
      nextStageMode = resolveNextStageMode(previous, runtime.stageMode)
      let coolExitAp = 0
      if (previous === 'cool' && nextStageMode !== 'cool') {
        coolExitAp = COOL_EXIT_AP_GAIN
        nextAp = working.ap + coolExitAp
      }
      working = {
        ...working,
        stageMode: nextStageMode,
        ap: nextAp,
      }
      logs.push(
        `ステージモード → ${
          nextStageMode === 'high_tension'
            ? 'ハイテンション'
            : nextStageMode === 'cool'
              ? 'クール'
              : 'なし'
        }`,
      )
      if (coolExitAp > 0) {
        logs.push(`クール解除！AP +${coolExitAp}`)
      }
    }
    if (runtime.imitation) {
      const createdTurn = currentTurnNumber(working.remainingTurns)
      const entry: ActiveImitation = {
        id: `${card.instanceId}-im-${working.activeImitations.length}`,
        name: displayCardName(card.definition, card.upgraded),
        trigger: runtime.imitation.trigger,
        absorbRate: runtime.imitation.absorbRate,
        releaseMult: runtime.imitation.releaseMult,
        storedScore: 0,
        createdTurn,
      }
      working = {
        ...working,
        activeImitations: [...working.activeImitations, entry],
      }
      logs.push(
        `イミテーションセット（${
          runtime.imitation.trigger === 'next_turn' ? '次ターン' : '最終ターン'
        }放出 / 吸収${Math.round(runtime.imitation.absorbRate * 100)}% / ×${runtime.imitation.releaseMult}）`,
      )
    }
    if (runtime.changePart) {
      const turnIndex = currentTurnNumber(working.remainingTurns) - 1
      const forecast = [...working.partForecast]
      if (turnIndex >= 0 && turnIndex < forecast.length) {
        forecast[turnIndex] = runtime.changePart
      }
      working = {
        ...working,
        partForecast: forecast,
        partJacked: true,
      }
      logs.push(`注目パートを${spotlightPartLabel(runtime.changePart)}に変更！`)
    }
    if (runtime.turnMultBonus > 0) {
      logs.push(`今ターン倍率 +${runtime.turnMultBonus.toFixed(1)}`)
    }
    if (runtime.nextVoltageMult > 1) {
      logs.push(`次のボルテージ ×${runtime.nextVoltageMult}`)
    }
    if (runtime.nextFocusMult > 1) {
      logs.push(`次の輝き ×${runtime.nextFocusMult}`)
    }
    if (runtime.calmDown > 0) {
      logs.push(`カームダウン：Volt -${runtime.calmDown}`)
    }
    if (mentalCostEffective > 0) {
      logs.push(`アグレッシブ：メンタル -${mentalCostEffective}`)
    }
    if (runtime.nextTurnApLoss > 0) {
      logs.push(`次ターンAP -${runtime.nextTurnApLoss}`)
    }
    if (runtime.extendHand > 0) {
      working = extendHandLimit(working, runtime.extendHand)
      logs.push(`手札上限が${resolveMaxHandSize(working)}枚に拡張`)
    }
    if (runtime.blessingHand) {
      working = applyBlessingHand(
        working,
        runtime.blessingHand.value,
        runtime.blessingHand.targetAttribute,
      )
      logs.push(
        `ブレッシング：コスト-${runtime.blessingHand.value}（${runtime.blessingHand.targetAttribute}）`,
      )
    }
    if (runtime.spawnTokens.length > 0) {
      const spawned = spawnTokens(working, runtime.spawnTokens, random)
      working = spawned.state
      logs.push(...spawned.logs)
    }
    if (runtime.reshuffleHand) {
      const reshuffled = reshuffleNonStandbyHand(
        working,
        runtime.reshuffleHand.drawMode,
        random,
      )
      working = reshuffled.state
      logs.push(...reshuffled.logs)
    }
  }

  const costumeDraw = !isRetrigger && !virtual && card.costumeId === 'chain' ? 1 : 0
  const totalDraw = (!isRetrigger ? runtime.drawCount : 0) + costumeDraw
  if (totalDraw > 0) {
    const room = Math.max(0, resolveMaxHandSize(working) - working.hand.length)
    const drawn = drawCards(working, Math.min(totalDraw, room), random)
    working = { ...working, ...drawn }
    if (costumeDraw > 0) logs.push('リボンコーデ：1枚ドロー')
  }

  return {
    state: working,
    scoreGain: awardedScore,
    voltageGain: voltageGain + anthemGain.voltage,
    focusGain,
    synergies: appeal?.triggeredSynergies ?? unitPassives,
    logs,
  }
}

function scaleBurstEffect(effect: SkillEffect, scale: number): SkillEffect {
  if (effect.type === 'spawn_token') {
    return { ...effect, count: Math.max(1, Math.round(effect.count * scale)) }
  }
  if (
    effect.type === 'reshuffle_hand' ||
    effect.type === 'change_part' ||
    effect.type === 'exhaust_self' ||
    effect.type === 'zero_cost_other_hand' ||
    effect.type === 'belief' ||
    effect.type === 'stage_mode' ||
    effect.type === 'imitation'
  ) {
    return effect
  }
  if (effect.type === 'exhaust_other') {
    return { ...effect, value: Math.round(effect.value * scale) }
  }
  if (
    effect.type === 'turn_mult_bonus' ||
    effect.type === 'next_voltage_mult' ||
    effect.type === 'next_focus_mult'
  ) {
    return { ...effect, value: Math.round(effect.value * scale * 100) / 100 }
  }
  if ('value' in effect && typeof effect.value === 'number') {
    return { ...effect, value: Math.round(effect.value * scale) } as SkillEffect
  }
  return effect
}

/** センター・バースト用に数値効果を 1.8 倍した定義を作る */
export function scaleCenterBurstDefinition(definition: SkillCardDefinition): SkillCardDefinition {
  const scale = CENTER_BURST_SCALE
  const scaleNum = (value: number | undefined) =>
    value === undefined ? undefined : Math.round(value * scale)
  return {
    ...definition,
    id: `${definition.id}_burst`,
    name: `センター・バースト：${definition.name}`,
    cost: 0,
    baseScore: scaleNum(definition.baseScore),
    voltageGain: scaleNum(definition.voltageGain),
    focusGain: scaleNum(definition.focusGain),
    mentalGain: scaleNum(definition.mentalGain),
    apGain: scaleNum(definition.apGain),
    effects: definition.effects?.map((effect) => scaleBurstEffect(effect, scale)),
  }
}

/**
 * 手札の1枚を使用する。
 * ターゲットが必要なスキルは targetInstanceId 必須（未指定なら needs_target）。
 */
export function playSkillCard(
  state: ExplorationState,
  instanceId: string,
  random: () => number = Math.random,
  options: { targetInstanceId?: string } = {},
): PlayCardResult | null {
  if (state.remainingTurns <= 0) return null
  // maxPlayCards > 0 のときだけ制限（通常は無制限、ボスギミック用）
  if (state.maxPlayCards > 0 && state.cardsPlayedThisTurn >= state.maxPlayCards) return null

  const cardIndex = state.hand.findIndex((card) => card.instanceId === instanceId)
  if (cardIndex < 0) return null
  const card = state.hand[cardIndex]!
  const runtime = resolveSkillRuntime(card.definition, card.upgraded)
  const cost = effectiveCost(card, runtime, state)
  if (state.ap < cost) return null

  if (skillNeedsTarget(runtime)) {
    const others = state.hand.filter((entry) => entry.instanceId !== instanceId)
    if (others.length === 0) {
      // ターゲット無しなら効果だけスキップして通常プレイへ
    } else if (!options.targetInstanceId) {
      return {
        kind: 'needs_target',
        mode: runtime.exhaustOther ? 'exhaust_other' : 'zero_cost_other',
        sourceInstanceId: instanceId,
      }
    } else if (!others.some((entry) => entry.instanceId === options.targetInstanceId)) {
      return null
    }
  }

  const shouldRetrigger = state.retriggerArmed && hasRetriggerRelic(state)
  const first = applySinglePlay(state, card, runtime, options.targetInstanceId, random, {})
  if (!first) return null

  let working = first.state
  let scoreGain = first.scoreGain
  let voltageGain = first.voltageGain
  let focusGain = first.focusGain
  let synergies = first.synergies
  const playLogs = [...first.logs]

  if (shouldRetrigger) {
    const second = applySinglePlay(working, card, runtime, undefined, random, {
      isRetrigger: true,
    })
    if (second) {
      working = second.state
      scoreGain += second.scoreGain
      voltageGain += second.voltageGain
      focusGain += second.focusGain
      playLogs.push(...second.logs)
    }
    working = { ...working, retriggerArmed: false }
  } else if (state.retriggerArmed) {
    working = { ...working, retriggerArmed: false }
  }

  working = applyVoltageOnPlayCount(working)

  const encore = maybeEncoreDraw(working, random)
  working = encore.state
  const battleLog = [...playLogs, ...encore.logs]

  const performer = resolvePerformer(card.definition, working.unit, working.centerMemberId)
  const performerMember = working.unit.find((member) => member.id === performer.memberId)
  const comboCount = working.cardsPlayedThisTurn

  const feverReached = !working.isTargetCleared && working.score >= working.targetScore
  const targetMet =
    working.isTargetCleared || working.score >= working.targetScore
  working = {
    ...working,
    isTargetCleared: targetMet,
  }

  // 目標達成済みならスタミナ切れでも敗北にせず、勝利終了として扱う
  const exhausted = isExhausted(working.stamina)
  const failed = exhausted && !targetMet
  const cleared = exhausted && targetMet

  // トキメキ・カード等の戦利品はマップの RewardModal 側で付与する
  const reward: FloorReward | null = null
  const unlockedCardIds: string[] = []

  return {
    kind: 'played',
    outcome: {
      state: working,
      reward,
      unlockedCardIds,
      effect: {
        score: scoreGain,
        voltageGain,
        focusGain,
        synergies,
        cleared,
        failed,
        exhausted,
        feverReached,
        cardName: displayCardName(card),
        memberId: performer.memberId,
        memberName: performerMember?.name ?? null,
        color: performer.color,
        category: card.definition.category,
        isUnique: Boolean(card.definition.memberId),
        isUr: card.definition.rarity === 'UR',
        comboCount,
        ...(battleLog.length > 0 ? { battleLog } : {}),
      },
    },
  }
}

/** プレビュー用：ターゲット必須札の仮ターゲットを選ぶ */
function pickPreviewTarget(
  state: ExplorationState,
  sourceInstanceId: string,
  mode: 'exhaust_other' | 'zero_cost_other',
): string | undefined {
  const others = state.hand.filter((card) => card.instanceId !== sourceInstanceId)
  if (others.length === 0) return undefined
  const ranked = [...others].sort((left, right) => {
    const leftRuntime = resolveSkillRuntime(left.definition, left.upgraded)
    const rightRuntime = resolveSkillRuntime(right.definition, right.upgraded)
    if (mode === 'exhaust_other') {
      const leftCurse = left.definition.isCurse ? 1 : 0
      const rightCurse = right.definition.isCurse ? 1 : 0
      if (leftCurse !== rightCurse) return rightCurse - leftCurse
      return leftRuntime.baseScore - rightRuntime.baseScore
    }
    const leftCost = resolvePlayCost(left, leftRuntime, state)
    const rightCost = resolvePlayCost(right, rightRuntime, state)
    if (leftCost !== rightCost) return rightCost - leftCost
    return rightRuntime.baseScore - leftRuntime.baseScore
  })
  return ranked[0]?.instanceId
}

function imitationStoredTotal(state: ExplorationState): number {
  return state.activeImitations.reduce((sum, im) => sum + im.storedScore, 0)
}

/**
 * カード使用の副作用なしドライラン。
 * 乱数ドローは固定シード相当（常に0.5）で実行し、呼び出し元の state は変更しない。
 */
export function previewCardPlay(
  state: ExplorationState,
  cardInstanceId: string,
  options: { targetInstanceId?: string } = {},
): CardPlayPreview {
  const empty: CardPlayPreview = {
    canPlay: false,
    scoreDelta: 0,
    imitationStoredDelta: 0,
    voltageDelta: 0,
    focusDelta: 0,
    mentalDelta: 0,
    barrierDelta: 0,
    staminaDelta: 0,
    apDelta: 0,
    nextTurnApDelta: 0,
  }

  if (state.remainingTurns <= 0) {
    return { ...empty, reason: 'ライブ終了済みです' }
  }
  if (state.maxPlayCards > 0 && state.cardsPlayedThisTurn >= state.maxPlayCards) {
    return { ...empty, reason: 'このターンの使用上限です' }
  }

  const card = state.hand.find((entry) => entry.instanceId === cardInstanceId)
  if (!card) {
    return { ...empty, reason: '手札にありません' }
  }
  if (card.definition.isCurse) {
    return { ...empty, reason: 'お邪魔カードは使用できません' }
  }

  const runtime = resolveSkillRuntime(card.definition, card.upgraded)
  const cost = effectiveCost(card, runtime, state)
  if (state.ap < cost) {
    return { ...empty, reason: 'APが足りません' }
  }

  let targetInstanceId = options.targetInstanceId
  if (skillNeedsTarget(runtime)) {
    const others = state.hand.filter((entry) => entry.instanceId !== cardInstanceId)
    if (others.length > 0 && !targetInstanceId) {
      targetInstanceId = pickPreviewTarget(
        state,
        cardInstanceId,
        runtime.exhaustOther ? 'exhaust_other' : 'zero_cost_other',
      )
    }
  }

  // 固定乱数でドロー／リシャッフルを決定的にし、本番 state は触らない
  const fixedRandom = () => 0.5
  const beforeStored = imitationStoredTotal(state)
  const beforeNextAp = state.nextTurnApBonus - state.nextTurnApPenalty
  const turnIndex = currentTurnNumber(state.remainingTurns) - 1
  const beforePart = state.partForecast[turnIndex]

  const played = applySinglePlay(state, card, runtime, targetInstanceId, fixedRandom, {})
  if (!played) {
    return { ...empty, reason: '使用できません' }
  }

  let after = played.state
  // リトリガーはプレビューでも反映（決定的）
  if (state.retriggerArmed && hasRetriggerRelic(state)) {
    const second = applySinglePlay(after, card, runtime, undefined, fixedRandom, {
      isRetrigger: true,
    })
    if (second) after = second.state
  }
  after = applyVoltageOnPlayCount(after)

  const afterNextAp = after.nextTurnApBonus - after.nextTurnApPenalty
  const afterPart = after.partForecast[turnIndex]
  const preview: CardPlayPreview = {
    canPlay: true,
    scoreDelta: after.score - state.score,
    imitationStoredDelta: imitationStoredTotal(after) - beforeStored,
    voltageDelta: after.voltage - state.voltage,
    focusDelta: after.focus - state.focus,
    mentalDelta: after.mental - state.mental,
    barrierDelta: after.mentalBarrier - state.mentalBarrier,
    staminaDelta: after.stamina - state.stamina,
    apDelta: after.ap - state.ap,
    nextTurnApDelta: afterNextAp - beforeNextAp,
  }

  if (after.stageMode !== state.stageMode) {
    preview.nextStageMode = after.stageMode
  }
  if (afterPart !== beforePart) {
    preview.nextPart = afterPart
  }

  return preview
}

/** 手札1枚を捨てて1枚引き直す（AP0・1ターン1回） */
export function swapHandCard(
  state: ExplorationState,
  instanceId: string,
  random: () => number = Math.random,
): ExplorationState | null {
  if (state.remainingTurns <= 0) return null
  if (state.mulliganUsesThisTurn <= 0) return null
  const index = state.hand.findIndex((card) => card.instanceId === instanceId)
  if (index < 0) return null
  if (state.drawPile.length === 0 && state.discardPile.length === 0) return null

  const removed = state.hand[index]!
  const handWithout = state.hand.filter((card) => card.instanceId !== instanceId)
  const discarded: ExplorationState = {
    ...state,
    hand: handWithout,
    discardPile: [...state.discardPile, removed],
    mulliganUsesThisTurn: state.mulliganUsesThisTurn - 1,
  }
  const dealt = drawCards(discarded, 1, random)
  return {
    ...discarded,
    ...dealt,
  }
}

/** 目標達成後に即クリアして戦利品へ進む */
export function claimLiveClear(state: ExplorationState): EndTurnOutcome | null {
  if (!state.isTargetCleared && state.score < state.targetScore) return null
  return {
    state: {
      ...purgeLiveTokensFromState(state),
      isTargetCleared: true,
    },
    cleared: true,
    failed: false,
    exhausted: false,
    reward: null,
  }
}

/** ターン終了時のハイテンション代償（ビリーフ／バリアで軽減可） */
function applyHighTensionEndTurnCost(state: ExplorationState): ExplorationState {
  if (state.stageMode !== 'high_tension') return state
  const result = applyMentalDamage(state, HIGH_TENSION_END_TURN_MENTAL_LOSS)
  return {
    ...state,
    mental: result.mental,
    mentalBarrier: result.mentalBarrier,
  }
}

/** ターン終了：スタンバイ以外を捨て、次ターン開始 or 最終ターンで勝敗確定 */
export function endTurn(
  state: ExplorationState,
  random: () => number = Math.random,
): EndTurnOutcome {
  const endingTurn = currentTurnNumber(state.remainingTurns)
  // 会場トラブル → ハイテンション代償（いずれもビリーフ有効中）
  const trouble = resolveVenueTroublesForTurn(state, endingTurn)
  let working = applyHighTensionEndTurnCost(trouble.state)
  const turnLogs = [...trouble.logs]
  const remainingTurns = working.remainingTurns - 1

  if (remainingTurns <= 0) {
    // 5ターン目終了：未放出イミテーションを勝敗判定直前に全放出
    const flushed = releaseImitations(working, () => true)
    working = flushed.state
    const cleared = working.score >= working.targetScore || working.isTargetCleared
    const exhausted = isExhausted(working.stamina)
    // ライブ終了と同時にトークンを全消滅（永続デッキ汚染防止）
    const purged = purgeLiveTokensFromState({
      ...working,
      remainingTurns: 0,
      beliefThisTurn: false,
      lastBattleLog: turnLogs,
      isTargetCleared: cleared,
      hand: [],
      discardPile: [...working.discardPile, ...working.hand],
      activeImitations: [],
    })
    return {
      state: purged,
      cleared,
      // 目標達成済みならスタミナ切れでも敗北にしない
      failed: !cleared,
      exhausted,
      reward: null,
    }
  }

  const discarded = discardHandKeepingStandby(working)
  const carriedAp = Math.min(Math.max(0, working.ap), working.schoolCarryApMax)
  const baseAp =
    AP_PER_TURN +
    (working.unitApBonus || getUnitStyleBonus(working.unit.length).apBonus) +
    relicMaxApBonus(working)
  const turnAp = Math.max(
    1,
    resolveTurnAp(working.stamina, baseAp, { fatigueApplies: false }) +
      carriedAp +
      working.nextTurnApBonus +
      anthemTurnApBonus(working) -
      working.nextTurnApPenalty,
  )
  const primedForDraw: ExplorationState = {
    ...working,
    drawPile: discarded.drawPile,
    hand: discarded.hand,
    discardPile: discarded.discardPile,
    zeroCostInstanceIds: [],
    turnCostBlessings: [],
  }
  const drawCount = turnStartDrawCount(
    primedForDraw,
    extraDrawFromRelics(working) + working.nextTurnDrawBonus + anthemTurnDrawBonus(working),
  )
  const dealt = drawCards(primedForDraw, drawCount, random)
  const nextTurnNumber = currentTurnNumber(remainingTurns)

  let nextState: ExplorationState = {
    ...working,
    drawPile: dealt.drawPile,
    hand: dealt.hand,
    discardPile: dealt.discardPile,
    remainingTurns,
    ap: turnAp,
    turnAp,
    voltage: working.voltage + unitSynergyTurnStartVoltage(working.unit),
    focus: working.focus + unitSynergyTurnStartFocus(working.unit),
    cardsPlayedThisTurn: 0,
    carriedAp: 0,
    nextTurnApBonus: 0,
    nextTurnDrawBonus: 0,
    nextTurnApPenalty: 0,
    turnScoreMult: 1,
    turnMultBonus: 0,
    partJacked: false,
    beliefThisTurn: false,
    lastBattleLog: turnLogs,
    zeroCostInstanceIds: [],
    turnCostBlessings: [],
    isFirstTurnOfLive: false,
    retriggerArmed: hasRetriggerRelic(working),
    encoreDrawsThisTurn: 0,
    mulliganUsesThisTurn: BALANCE_CONFIG.hand.MULLIGAN_USES_PER_TURN,
  }

  // 次ターン開始時のイミテーション放出
  const released = releaseImitations(nextState, (im) =>
    shouldReleaseAtTurnStart(im, nextTurnNumber),
  )
  nextState = released.state

  nextState = applyAnthemTurnStart(nextState)
  nextState = ensureSmallPartyUniqueInHand(nextState)

  return {
    state: nextState,
    cleared: false,
    failed: false,
    exhausted: false,
    reward: null,
  }
}

/** エールゲージ満タン時のセンター・バースト（1ライブ1回・AP0） */
export function activateCenterBurst(
  state: ExplorationState,
  random: () => number = Math.random,
): PlayCardResult | null {
  if (state.remainingTurns <= 0) return null
  if (state.yellGauge < YELL_GAUGE_MAX || state.centerBurstUsed) return null

  const center = centerMember(state.unit, state.centerMemberId)
  const baseDef = buildUniqueForState(center, state)
  const burstDef = scaleCenterBurstDefinition(baseDef)
  const runtime = resolveSkillRuntime(burstDef, false)
  const burstCard: SkillCardInstance = {
    instanceId: `center_burst#${center.id}`,
    definition: burstDef,
  }

  const primed: ExplorationState = {
    ...state,
    yellGauge: 0,
    centerBurstUsed: true,
  }
  const played = applySinglePlay(primed, burstCard, runtime, undefined, random, {
    virtual: true,
  })
  if (!played) return null

  let working = played.state
  working = applyVoltageOnPlayCount(working)
  const encore = maybeEncoreDraw(working, random)
  working = encore.state

  const feverReached = !working.isTargetCleared && working.score >= working.targetScore
  const targetMet =
    working.isTargetCleared || working.score >= working.targetScore
  working = {
    ...working,
    isTargetCleared: targetMet,
  }
  const exhausted = isExhausted(working.stamina)
  const failed = exhausted && !targetMet
  const cleared = exhausted && targetMet

  return {
    kind: 'played',
    outcome: {
      state: working,
      reward: null,
      unlockedCardIds: [],
      effect: {
        score: played.scoreGain,
        voltageGain: played.voltageGain,
        focusGain: played.focusGain,
        synergies: played.synergies,
        cleared,
        failed,
        exhausted,
        feverReached,
        cardName: burstDef.name,
        memberId: center.id,
        memberName: center.name,
        color: center.color,
        category: burstDef.category,
        isUnique: true,
        isUr: false,
        comboCount: working.cardsPlayedThisTurn,
        isCenterBurst: true,
        ...(encore.logs.length > 0 ? { battleLog: encore.logs } : {}),
      },
    },
  }
}

export interface EndTurnOutcome {
  state: ExplorationState
  cleared: boolean
  failed: boolean
  exhausted: boolean
  reward: FloorReward | null
}

/** 探索開始時の山札実体化（ライブ開始前はすべて山札へ） */
export function createDeckFromDefinitions(
  definitions: readonly SkillCardDefinition[],
  random: () => number = Math.random,
): SkillCardInstance[] {
  return shuffle(instantiateDefinitions(definitions), random)
}
