import { findMemberById, members, rewardSkillCards } from '../data/index.ts'
import type { SchoolId } from '../data/schools.ts'
import type {
  ExplorationState,
  MemberDefinition,
  OwnedMember,
  SkillCardDefinition,
  SkillCardInstance,
  SkillRarity,
} from '../types/game.ts'
import {
  SHOP_RECRUIT_BASE_COST,
  SHOP_RECRUIT_PER_MEMBER_COST,
} from '../types/game.ts'
import { resolveStageSlotLimit } from './partyBalance.ts'
import { shuffle } from './deckManager.ts'
import { resolveMemberPool, type ChallengeMode } from './challengeMode.ts'
import { scaledShopCost } from './relicPassives.ts'
import {
  buildUniqueForState,
  refreshUniqueCardsInDeck,
  syncRosterDerived,
} from './rosterEngine.ts'

export const SCOUT_SAME_COST = SHOP_RECRUIT_BASE_COST
export const SCOUT_CROSS_COST = SHOP_RECRUIT_BASE_COST
export const SKILL_PACK_COST = 15
export const SKILL_PACK_SKIP_REFUND = 5

/** スキルパックのレアリティ抽選重み */
const RARITY_WEIGHTS: { rarity: SkillRarity; weight: number }[] = [
  { rarity: 'N', weight: 55 },
  { rarity: 'R', weight: 30 },
  { rarity: 'SR', weight: 12 },
  { rarity: 'UR', weight: 3 },
]

export type ScoutKind = 'same' | 'cross'

export interface ScoutResult {
  state: ExplorationState
  member: MemberDefinition
  kind: 'new' | 'awaken'
  awakeningLv: number
  uniqueCard: SkillCardDefinition
  costPaid: number
}

export interface SkillPackOffer {
  candidates: SkillCardDefinition[]
}

function nextInstanceId(state: ExplorationState, definitionId: string): string {
  const used = new Set(
    [...state.hand, ...state.drawPile, ...state.discardPile, ...state.exhaustedPile].map(
      (card) => card.instanceId,
    ),
  )
  let copy = 1
  let instanceId = `${definitionId}#${copy}`
  while (used.has(instanceId)) {
    copy += 1
    instanceId = `${definitionId}#${copy}`
  }
  return instanceId
}

function appendCard(state: ExplorationState, definition: SkillCardDefinition): ExplorationState {
  const instance: SkillCardInstance = {
    instanceId: nextInstanceId(state, definition.id),
    definition,
  }
  return { ...state, discardPile: [...state.discardPile, instance] }
}

export function resolveScoutCost(state: ExplorationState, kind: ScoutKind): number {
  void kind
  const unitCost = state.activeMemberIds.length * SHOP_RECRUIT_PER_MEMBER_COST
  const scaling = (state.shopRecruitUses ?? 0) * SHOP_RECRUIT_PER_MEMBER_COST
  const base = SHOP_RECRUIT_BASE_COST + unitCost + scaling
  const withRelic = scaledShopCost(base, state.relics, state.tourRank ?? 0)
  if (state.scoutDiscountAvailable && state.schoolScoutDiscount > 0) {
    return Math.max(1, withRelic - state.schoolScoutDiscount)
  }
  return withRelic
}

function pickScoutPool(state: ExplorationState, kind: ScoutKind, random: () => number): MemberDefinition[] {
  if (kind === 'cross') {
    return [...members]
  }
  const school = state.selectedSchool as ChallengeMode
  if (school === 'allstar') {
    // オールスター同校スカウト：ランダムな1グループに絞る
    const groups = [...new Set(members.map((member) => member.group))]
    const group = groups[Math.floor(random() * groups.length)] ?? 'group_muse'
    return members.filter((member) => member.group === group)
  }
  return resolveMemberPool(school)
}

/** 部員スカウトを実行する */
export function performScout(
  state: ExplorationState,
  kind: ScoutKind,
  random: () => number = Math.random,
): ScoutResult | null {
  const cost = resolveScoutCost(state, kind)
  if (state.tokimeki < cost) return null

  const pool = pickScoutPool(state, kind, random)
  if (pool.length === 0) return null
  const member = shuffle([...pool], random)[0]
  if (!member) return null

  let working: ExplorationState = {
    ...state,
    tokimeki: state.tokimeki - cost,
    scoutDiscountAvailable: false,
    shopRecruitUses: state.shopRecruitUses + 1,
  }

  const existing = working.ownedMembers.find((owned) => owned.memberId === member.id)
  if (existing) {
    const ownedMembers: OwnedMember[] = working.ownedMembers.map((owned) =>
      owned.memberId === member.id
        ? { ...owned, awakeningLv: owned.awakeningLv + 1 }
        : owned,
    )
    working = { ...working, ownedMembers }
    working = refreshUniqueCardsInDeck(working, member.id)
    const uniqueCard = buildUniqueForState(member, working)
    return {
      state: working,
      member,
      kind: 'awaken',
      awakeningLv: existing.awakeningLv + 1,
      uniqueCard,
      costPaid: cost,
    }
  }

  const ownedMembers = [...working.ownedMembers, { memberId: member.id, awakeningLv: 0 }]
  let activeMemberIds = working.activeMemberIds
  const slotLimit = resolveStageSlotLimit(working)
  if (activeMemberIds.length < slotLimit && !activeMemberIds.includes(member.id)) {
    activeMemberIds = [...activeMemberIds, member.id]
  }
  working = syncRosterDerived({ ...working, ownedMembers, activeMemberIds })
  const uniqueCard = buildUniqueForState(member, working)
  // ステージ参加時は固有カードをデッキへ追加（既に編成同期で差し替え済みでも枚数は増やす）
  if (activeMemberIds.includes(member.id)) {
    working = appendCard(working, uniqueCard)
  }

  return {
    state: working,
    member,
    kind: 'new',
    awakeningLv: 0,
    uniqueCard,
    costPaid: cost,
  }
}

/** 休憩マス向け：指定メンバーを無料で勧誘（3択候補から選択） */
export function recruitSpecificMemberFree(
  state: ExplorationState,
  member: MemberDefinition,
): ScoutResult {
  let working: ExplorationState = { ...state }
  const existing = working.ownedMembers.find((owned) => owned.memberId === member.id)
  if (existing) {
    const ownedMembers: OwnedMember[] = working.ownedMembers.map((owned) =>
      owned.memberId === member.id
        ? { ...owned, awakeningLv: owned.awakeningLv + 1 }
        : owned,
    )
    working = { ...working, ownedMembers }
    working = refreshUniqueCardsInDeck(working, member.id)
    const uniqueCard = buildUniqueForState(member, working)
    return {
      state: working,
      member,
      kind: 'awaken',
      awakeningLv: existing.awakeningLv + 1,
      uniqueCard,
      costPaid: 0,
    }
  }

  const ownedMembers = [...working.ownedMembers, { memberId: member.id, awakeningLv: 0 }]
  let activeMemberIds = working.activeMemberIds
  const slotLimit = resolveStageSlotLimit(working)
  if (activeMemberIds.length < slotLimit && !activeMemberIds.includes(member.id)) {
    activeMemberIds = [...activeMemberIds, member.id]
  }
  working = syncRosterDerived({ ...working, ownedMembers, activeMemberIds })
  const uniqueCard = buildUniqueForState(member, working)
  if (activeMemberIds.includes(member.id)) {
    working = appendCard(working, uniqueCard)
  }
  return {
    state: working,
    member,
    kind: 'new',
    awakeningLv: 0,
    uniqueCard,
    costPaid: 0,
  }
}

function rollRarity(random: () => number): SkillRarity {
  const total = RARITY_WEIGHTS.reduce((sum, item) => sum + item.weight, 0)
  let roll = random() * total
  for (const item of RARITY_WEIGHTS) {
    roll -= item.weight
    if (roll <= 0) return item.rarity
  }
  return 'N'
}

/** スキルパックを開封し、3枚の候補を返す（支払いは呼び出し側で済んでいる前提でも可） */
export function openSkillPack(
  state: ExplorationState,
  random: () => number = Math.random,
): { state: ExplorationState; offer: SkillPackOffer } | null {
  if (state.tokimeki < SKILL_PACK_COST) return null
  const paid: ExplorationState = {
    ...state,
    tokimeki: state.tokimeki - SKILL_PACK_COST,
  }

  const candidates: SkillCardDefinition[] = []
  for (let i = 0; i < 3; i += 1) {
    const rarity = rollRarity(random)
    const pool = rewardSkillCards.filter((card) => (card.rarity ?? 'N') === rarity)
    const fallback = rewardSkillCards
    const bag = pool.length > 0 ? pool : fallback
    const picked = shuffle([...bag], random)[0]
    if (picked) candidates.push(picked)
  }
  while (candidates.length < 3 && rewardSkillCards.length > 0) {
    candidates.push(rewardSkillCards[candidates.length % rewardSkillCards.length]!)
  }

  return { state: paid, offer: { candidates } }
}

export function pickSkillPackCard(
  state: ExplorationState,
  card: SkillCardDefinition,
): ExplorationState {
  return appendCard(state, card)
}

export function skipSkillPack(state: ExplorationState): ExplorationState {
  return { ...state, tokimeki: state.tokimeki + SKILL_PACK_SKIP_REFUND }
}

/** 学校スタート用の初期メンバー抽選 */
export function rollStarterMembers(
  schoolId: SchoolId,
  starterCount: number,
  random: () => number = Math.random,
): MemberDefinition[] {
  const pool =
    schoolId === 'allstar' ? [...members] : resolveMemberPool(schoolId as ChallengeMode)
  const shuffled = shuffle([...pool], random)
  const picked: MemberDefinition[] = []
  for (const member of shuffled) {
    if (picked.length >= starterCount) break
    if (!picked.some((item) => item.id === member.id)) {
      picked.push(member)
    }
  }
  return picked
}

export function findMemberOrThrow(memberId: string): MemberDefinition {
  const member = findMemberById(memberId)
  if (!member) throw new Error(`メンバーが見つかりません: ${memberId}`)
  return member
}
