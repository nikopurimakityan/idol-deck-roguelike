import { findMemberById } from '../data/index.ts'
import type {
  ExplorationState,
  MemberDefinition,
  OwnedMember,
  SkillCardDefinition,
  SkillCardInstance,
} from '../types/game.ts'
import { MIN_UNIT_SIZE } from '../types/game.ts'
import { resolveStageSlotLimit } from './partyBalance.ts'
import {
  createUniqueSkillCard,
  evaluateUnitPassives,
  getUnitStyleBonus,
  pickDefaultCenterId,
  resolveUnitMaxStamina,
  unitPassiveMultiplier,
  unitSynergyApBonus,
} from './unitBuilder.ts'
import type { SchoolId } from '../data/schools.ts'
import { findSchool } from '../data/schools.ts'

/** activeMemberIds から unit 実体を解決する */
export function resolveActiveUnit(activeMemberIds: readonly string[]): MemberDefinition[] {
  return activeMemberIds.map((id) => {
    const member = findMemberById(id)
    if (!member) {
      throw new Error(`未知のメンバーです: ${id}`)
    }
    return member
  })
}

export function getOwned(
  ownedMembers: readonly OwnedMember[],
  memberId: string,
): OwnedMember | undefined {
  return ownedMembers.find((owned) => owned.memberId === memberId)
}

export function awakeningOf(state: ExplorationState, memberId: string): number {
  return getOwned(state.ownedMembers, memberId)?.awakeningLv ?? 0
}

/** 固有カード生成（覚醒・学校ソロデュオ補正込み） */
export function buildUniqueForState(
  member: MemberDefinition,
  state: Pick<
    ExplorationState,
    | 'activeMemberIds'
    | 'centerMemberId'
    | 'ownedMembers'
    | 'schoolSmallUnitUniqueBonus'
    | 'schoolUniqueBaseScaleBonus'
    | 'selectedSchool'
  >,
): SkillCardDefinition {
  const awakeningLv = getOwned(state.ownedMembers, member.id)?.awakeningLv ?? 0
  const unitSize = state.activeMemberIds.length
  const isCenter = member.id === state.centerMemberId
  return createUniqueSkillCard(member, isCenter, unitSize, {
    awakeningLv,
    schoolSmallUnitBonus: state.schoolSmallUnitUniqueBonus,
    schoolUniqueBaseScaleBonus: state.schoolUniqueBaseScaleBonus,
  })
}

/** デッキ内の該当メンバー固有カードを覚醒後の定義へ差し替える */
export function refreshUniqueCardsInDeck(
  state: ExplorationState,
  memberId: string,
): ExplorationState {
  const member = findMemberById(memberId)
  if (!member) return state
  const nextDef = buildUniqueForState(member, state)
  const mapPile = (pile: SkillCardInstance[]) =>
    pile.map((card) =>
      card.definition.memberId === memberId ? { ...card, definition: nextDef } : card,
    )
  return {
    ...state,
    hand: mapPile(state.hand),
    drawPile: mapPile(state.drawPile),
    discardPile: mapPile(state.discardPile),
    exhaustedPile: mapPile(state.exhaustedPile),
  }
}

/** 編成変更後に unit / パッシブ / 固有カードを同期 */
export function syncRosterDerived(state: ExplorationState): ExplorationState {
  const unit = resolveActiveUnit(state.activeMemberIds)
  let centerMemberId = state.centerMemberId
  if (!state.activeMemberIds.includes(centerMemberId) && state.activeMemberIds.length > 0) {
    centerMemberId = pickDefaultCenterId(unit)
  }
  const style = getUnitStyleBonus(unit.length)
  let crossoverExtra = 0
  if (state.schoolCrossoverBonus > 0) {
    const groups = new Set(unit.map((member) => member.group))
    if (groups.size >= 3) {
      crossoverExtra = state.schoolCrossoverBonus
    }
  }
  let next: ExplorationState = {
    ...state,
    unit,
    centerMemberId,
    unitPassiveMult: unitPassiveMultiplier(unit) + crossoverExtra,
    unitApBonus: style.apBonus + unitSynergyApBonus(unit),
    maxStamina: resolveUnitMaxStamina(unit),
  }
  for (const member of unit) {
    next = refreshUniqueCardsInDeck(next, member.id)
  }
  return next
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

export function toggleActiveMember(
  state: ExplorationState,
  memberId: string,
): ExplorationState | null {
  const owned = getOwned(state.ownedMembers, memberId)
  if (!owned) return null
  const isActive = state.activeMemberIds.includes(memberId)
  let activeMemberIds: string[]
  if (isActive) {
    if (state.activeMemberIds.length <= MIN_UNIT_SIZE) return null
    activeMemberIds = state.activeMemberIds.filter((id) => id !== memberId)
    return syncRosterDerived({ ...state, activeMemberIds })
  }
  const slotLimit = resolveStageSlotLimit(state)
  if (state.activeMemberIds.length >= slotLimit) return null
  activeMemberIds = [...state.activeMemberIds, memberId]
  let next = syncRosterDerived({ ...state, activeMemberIds })
  const member = findMemberById(memberId)
  if (member) {
    const unique = buildUniqueForState(member, next)
    const already = [...next.hand, ...next.drawPile, ...next.discardPile, ...next.exhaustedPile].some(
      (card) => card.definition.id === unique.id,
    )
    if (!already) {
      next = {
        ...next,
        discardPile: [
          ...next.discardPile,
          { instanceId: nextInstanceId(next, unique.id), definition: unique },
        ],
      }
    }
  }
  return next
}

export function setCenterMember(
  state: ExplorationState,
  memberId: string,
): ExplorationState | null {
  if (!state.activeMemberIds.includes(memberId)) return null
  return syncRosterDerived({ ...state, centerMemberId: memberId })
}

export function schoolPassiveSummary(schoolId: SchoolId, isRandom: boolean): string {
  const school = findSchool(schoolId)
  return isRandom
    ? `${school.bonusDescription} ＋ ランダムボーナス（初期トキメキ+25）`
    : school.bonusDescription
}

export function listPassivesForDisplay(state: ExplorationState) {
  return evaluateUnitPassives(state.unit)
}
