import { SCHOOLS } from '../data/schools.ts'
import { findSongThemeById } from '../data/songThemes.ts'
import type { ExplorationState, MapNodeType } from '../types/game.ts'
import { listDeck } from './explorationActions.ts'
import { stripLiveTokens } from '../data/tokenCards.ts'
import { calcScorePercent } from './floorRules.ts'

export type BatchDefeatReason = 'none' | 'score' | 'stamina' | 'mental'
export type BatchRunOutcome = 'clear' | 'defeat' | 'abort'
export type BatchAbortReason = 'loop' | 'error'
export type BatchEndReason =
  | 'idle'
  | 'running'
  | 'planned'
  | 'manual'
  | 'loop_guard'
  | 'error'

export type BatchLiveKind = '通常' | '強敵' | 'ボス' | '-'

export interface BatchBossEncounter {
  bossId: string
  bossName: string
  cleared: boolean
}

export interface BatchRouteCounts {
  live: number
  elite: number
  rest: number
  shop: number
  event: number
  boss: number
}

export interface BatchRunLogEntry {
  index: number
  outcome: BatchRunOutcome
  defeatReason: BatchDefeatReason
  abortReason?: BatchAbortReason
  floor: number
  tourRank: number
  runScore: number
  liveScore: number
  liveTarget: number
  livePercent: number
  liveKind: BatchLiveKind
  songThemeId: string
  songThemeName: string
  schoolId: string
  schoolName: string
  startCenterName: string
  startCenterAttr: string
  blessingName: string
  partySize: number
  deckCount: number
  upgradeCount: number
  costumeCount: number
  relicCount: number
  tokimeki: number
  stamina: number
  mental: number
  cardsPlayedLastLive: number
  surplusApLastLive: number
  entryStaminaLastLive: number
  exitStaminaLastLive: number
  exitMentalLastLive: number
  bossGimmickName: string
  maxVoltageLastLive: number
  maxFocusLastLive: number
  uniqueSkillUsesLastLive: number
  burstUsesLastLive: number
  centerSpotlightMatchTurns: number
  routeCounts: BatchRouteCounts
  routeSummary: string
  shopUpgradeUses: number
  shopDeleteUses: number
  shopCostumeUses: number
  shopRecruitUses: number
  restUpgradeCount: number
  restRemoveCount: number
  restScoutCount: number
  totalUpgradeActions: number
  totalRemoveActions: number
  totalCostumeActions: number
  totalRecruitActions: number
  bossEncounters: BatchBossEncounter[]
  line: string
}

export interface BatchRunMetaSnapshot {
  blessingName: string
  startCenterName: string
  startCenterAttr: string
  cardsPlayedLastLive: number
  surplusApLastLive: number
  maxVoltageLastLive: number
  maxFocusLastLive: number
  uniqueSkillUsesLastLive: number
  burstUsesLastLive: number
  entryStaminaLastLive: number
  exitStaminaLastLive: number
  exitMentalLastLive: number
  bossGimmickName: string
  centerSpotlightMatchTurns: number
  restUpgradeCount: number
  restRemoveCount: number
  restScoutCount: number
  bossEncounters: BatchBossEncounter[]
}

const DEFEAT_LABEL: Record<Exclude<BatchDefeatReason, 'none'>, string> = {
  score: 'スコア不足',
  stamina: 'スタミナ切れ',
  mental: 'メンタル崩壊',
}

const ATTR_LABEL: Record<string, string> = {
  vocal: 'Vo',
  dance: 'Da',
  visual: 'Vi',
}

const EMPTY_ROUTE: BatchRouteCounts = {
  live: 0,
  elite: 0,
  rest: 0,
  shop: 0,
  event: 0,
  boss: 0,
}

export function classifyBatchDefeat(
  exploration: ExplorationState | null | undefined,
  isClear: boolean,
): BatchDefeatReason {
  if (isClear) return 'none'
  if (!exploration) return 'score'
  if (exploration.stamina <= 0) return 'stamina'
  if (exploration.mental <= 0) return 'mental'
  return 'score'
}

export function resolveLiveKind(
  exploration: ExplorationState | null | undefined,
): BatchLiveKind {
  if (!exploration) return '-'
  if (exploration.isBoss || exploration.routeType === 'boss') return 'ボス'
  if (exploration.routeType === 'elite_stage') return '強敵'
  if (exploration.routeType === 'event_and_stage') return '通常'
  return '-'
}

function attrShort(attribute: string): string {
  return ATTR_LABEL[attribute] ?? attribute
}

function countVisitedRoutes(exploration: ExplorationState | null | undefined): BatchRouteCounts {
  const counts: BatchRouteCounts = { ...EMPTY_ROUTE }
  const map = exploration?.dungeonMap
  if (!map) return counts
  for (const nodeId of map.visitedNodeIds) {
    const node = map.nodes.find((entry) => entry.id === nodeId)
    if (!node) continue
    const key = node.type as MapNodeType
    if (key in counts) counts[key] += 1
  }
  return counts
}

function formatRouteSummary(counts: BatchRouteCounts): string {
  return `ルート:通${counts.live}/強${counts.elite}/休${counts.rest}/店${counts.shop}/イ${counts.event}`
}

/** リザルト時点の探索状態＋ラン中メタから1件分の診断エントリを作る */
export function buildBatchRunLogEntry(input: {
  index: number
  isClear: boolean
  floor: number
  runScore: number
  tourRank: number
  exploration: ExplorationState | null | undefined
  meta: BatchRunMetaSnapshot
  abortReason?: BatchAbortReason
}): BatchRunLogEntry {
  const aborted = Boolean(input.abortReason)
  const outcome: BatchRunOutcome = aborted
    ? 'abort'
    : input.isClear
      ? 'clear'
      : 'defeat'
  const defeatReason = aborted
    ? 'none'
    : classifyBatchDefeat(input.exploration, input.isClear)

  const exploration = input.exploration
  const deck = exploration ? stripLiveTokens(listDeck(exploration)) : []
  const upgradeCount = deck.filter((card) => card.upgraded).length
  const costumeCount = deck.filter((card) => Boolean(card.costumeId)).length
  const schoolId = exploration?.selectedSchool ?? ''
  const schoolName =
    SCHOOLS.find((school) => school.id === schoolId)?.shortLabel ?? (schoolId || '-')
  const theme = findSongThemeById(exploration?.songThemeId)
  const liveScore = exploration?.score ?? 0
  const liveTarget = exploration?.targetScore ?? 0
  const livePercent =
    liveTarget > 0 ? calcScorePercent(liveScore, liveTarget) : 0
  const liveKind = resolveLiveKind(exploration)
  const centerName = input.meta.startCenterName || exploration?.unit.find(
    (member) => member.id === exploration.centerMemberId,
  )?.name || '-'
  const centerAttrRaw =
    input.meta.startCenterAttr ||
    exploration?.unit.find((member) => member.id === exploration.centerMemberId)
      ?.attribute ||
    ''
  const centerAttr = centerAttrRaw ? attrShort(centerAttrRaw) : '-'
  const blessingName = input.meta.blessingName || '-'
  const partySize = exploration?.activeMemberIds.length ?? 0
  const relicCount = exploration?.relics.length ?? 0
  const tokimeki = exploration?.tokimeki ?? 0
  const stamina = exploration?.stamina ?? 0
  const mental = exploration?.mental ?? input.meta.exitMentalLastLive
  const routeCounts = countVisitedRoutes(exploration)
  const routeSummary = formatRouteSummary(routeCounts)
  const shopUpgradeUses = exploration?.shopUpgradeUses ?? 0
  const shopDeleteUses = exploration?.shopDeleteUses ?? 0
  const shopCostumeUses = exploration?.shopCostumeUses ?? 0
  const shopRecruitUses = exploration?.shopRecruitUses ?? 0
  const restUpgradeCount = input.meta.restUpgradeCount
  const restRemoveCount = input.meta.restRemoveCount
  const restScoutCount = input.meta.restScoutCount
  const totalUpgradeActions = shopUpgradeUses + restUpgradeCount
  const totalRemoveActions = shopDeleteUses + restRemoveCount
  const totalCostumeActions = shopCostumeUses
  const totalRecruitActions = shopRecruitUses + restScoutCount
  const bossGimmickName = input.meta.bossGimmickName
  const bossTag = bossGimmickName ? `[${bossGimmickName}]` : ''

  const resultLabel = aborted
    ? `打ち切り（${input.abortReason === 'loop' ? 'ループ検知' : 'エラー'}）`
    : outcome === 'clear'
      ? '完走'
      : `敗北（${DEFEAT_LABEL[defeatReason as Exclude<BatchDefeatReason, 'none'>]}）`

  const line = [
    `#${input.index} ${resultLabel}`,
    `B${input.floor}F/${liveKind}/${theme?.name ?? '-'}${bossTag ? `/${bossTag}` : ''}`,
    `ライブ${liveScore}/${liveTarget}(${livePercent}%)`,
    `累計${input.runScore}`,
    `${schoolName}/${centerName}(${centerAttr})/${blessingName}`,
    `人数${partySize} デッキ${deck.length}(+${upgradeCount}/👗${costumeCount}) レリック${relicCount} 残♥${tokimeki}`,
    `STA${input.meta.entryStaminaLastLive}→${input.meta.exitStaminaLastLive} メンタル${input.meta.exitMentalLastLive || mental}`,
    routeSummary,
    `店休:強化${totalUpgradeActions}/削除${totalRemoveActions}/衣装${totalCostumeActions}/勧誘${totalRecruitActions}`,
    `最終戦:Volt${input.meta.maxVoltageLastLive}/輝${input.meta.maxFocusLastLive}/固有${input.meta.uniqueSkillUsesLastLive}/必殺${input.meta.burstUsesLastLive}/一致T${input.meta.centerSpotlightMatchTurns}`,
    `AI:プレイ${input.meta.cardsPlayedLastLive} 余剰AP${input.meta.surplusApLastLive}`,
  ].join(' | ')

  return {
    index: input.index,
    outcome,
    defeatReason,
    abortReason: input.abortReason,
    floor: input.floor,
    tourRank: input.tourRank,
    runScore: input.runScore,
    liveScore,
    liveTarget,
    livePercent,
    liveKind,
    songThemeId: exploration?.songThemeId ?? '',
    songThemeName: theme?.name ?? '-',
    schoolId,
    schoolName,
    startCenterName: centerName,
    startCenterAttr: centerAttr,
    blessingName,
    partySize,
    deckCount: deck.length,
    upgradeCount,
    costumeCount,
    relicCount,
    tokimeki,
    stamina,
    mental: input.meta.exitMentalLastLive || mental,
    cardsPlayedLastLive: input.meta.cardsPlayedLastLive,
    surplusApLastLive: input.meta.surplusApLastLive,
    entryStaminaLastLive: input.meta.entryStaminaLastLive,
    exitStaminaLastLive: input.meta.exitStaminaLastLive,
    exitMentalLastLive: input.meta.exitMentalLastLive,
    bossGimmickName,
    maxVoltageLastLive: input.meta.maxVoltageLastLive,
    maxFocusLastLive: input.meta.maxFocusLastLive,
    uniqueSkillUsesLastLive: input.meta.uniqueSkillUsesLastLive,
    burstUsesLastLive: input.meta.burstUsesLastLive,
    centerSpotlightMatchTurns: input.meta.centerSpotlightMatchTurns,
    routeCounts,
    routeSummary,
    shopUpgradeUses,
    shopDeleteUses,
    shopCostumeUses,
    shopRecruitUses,
    restUpgradeCount,
    restRemoveCount,
    restScoutCount,
    totalUpgradeActions,
    totalRemoveActions,
    totalCostumeActions,
    totalRecruitActions,
    bossEncounters: input.meta.bossEncounters.map((entry) => ({ ...entry })),
    line,
  }
}
