import {
  findSchool,
  type SchoolId,
} from '../data/schools.ts'
import type { ExplorationState, MemberDefinition, OwnedMember } from '../types/game.ts'
import { MAX_MENTAL } from './survivalRules.ts'
import { createInitialExploration } from './deckManager.ts'
import {
  applySoloSupportStarterUpgrade,
  buildStarterSkillDefinitions,
  getUnitStyleBonus,
  pickDefaultCenterId,
  resolveUnitMaxStamina,
  unitPassiveMultiplier,
  unitSynergyApBonus,
} from './unitBuilder.ts'
import { resolveActiveUnit } from './rosterEngine.ts'
import { injectTourStartCurses, tourEffectsOf } from './tourRankOps.ts'

export interface SchoolStartOptions {
  schoolId: SchoolId
  starters: readonly MemberDefinition[]
  centerMemberId: string
  tourRank?: number
  random?: () => number
}

/** 学校選択＋初期ガチャ結果から探索状態を生成する */
export function createExplorationFromSchool(
  options: SchoolStartOptions,
): ExplorationState {
  const random = options.random ?? Math.random
  const selectedSchool: SchoolId = options.schoolId
  const school = findSchool(selectedSchool)

  const starters = [...options.starters]
  if (starters.length === 0) {
    throw new Error('初期メンバーを抽選できませんでした')
  }

  const activeMemberIds = starters.map((member) => member.id)
  const centerMemberId =
    starters.some((member) => member.id === options.centerMemberId)
      ? options.centerMemberId
      : pickDefaultCenterId(starters)
  const ownedMembers: OwnedMember[] = starters.map((member) => ({
    memberId: member.id,
    awakeningLv: 0,
  }))
  const unit = resolveActiveUnit(activeMemberIds)
  const style = getUnitStyleBonus(unit.length)
  const optionsByMember = new Map(
    starters.map((member) => [
      member.id,
      {
        awakeningLv: 0,
        schoolSmallUnitBonus: school.smallUnitUniqueBonus,
        schoolUniqueBaseScaleBonus: school.uniqueBaseScaleBonus,
      },
    ]),
  )
  const skills = buildStarterSkillDefinitions(unit, centerMemberId, random, optionsByMember)

  const tokimeki = school.startingTokimeki

  const maxMental = MAX_MENTAL + school.maxMentalBonus
  const tourRank = options.tourRank ?? 0
  const maxStamina = Math.max(
    1,
    resolveUnitMaxStamina(unit) + tourEffectsOf(tourRank).maxStaminaDelta,
  )
  let crossoverExtra = 0
  if (school.crossoverSynergyBonus > 0) {
    const groups = new Set(unit.map((member) => member.group))
    if (groups.size >= 3) crossoverExtra = school.crossoverSynergyBonus
  }

  const base = createInitialExploration(unit, skills, {
    random,
    tokimeki,
    centerMemberId,
    unitPassiveMult: unitPassiveMultiplier(unit) + crossoverExtra,
    unitApBonus: style.apBonus + unitSynergyApBonus(unit),
    maxStamina,
    stamina: maxStamina,
    mental: maxMental,
    poolTag: selectedSchool === 'allstar' ? '' : selectedSchool,
    selectedSchool,
    isRandomSchoolStart: false,
    ownedMembers,
    activeMemberIds,
    maxMental,
    schoolStartingVoltage: school.startingVoltage,
    schoolFirstTurnApBonus: school.firstTurnApBonus,
    schoolUniqueBaseScaleBonus: school.uniqueBaseScaleBonus,
    schoolFocusGainRate: school.focusGainRate,
    schoolMentalHealRate: school.mentalHealRate,
    schoolCarryApMax: school.carryApMax,
    schoolScoutDiscount: school.scoutCostDiscount,
    schoolSmallUnitUniqueBonus: school.smallUnitUniqueBonus,
    schoolCrossoverBonus: school.crossoverSynergyBonus,
    tourRank,
  })
  return injectTourStartCurses(applySoloSupportStarterUpgrade(base), random)
}

/** フリー編成スタートから探索状態を生成する */
export function createExplorationFromFreeUnit(
  unit: readonly import('../types/game.ts').MemberDefinition[],
  centerMemberId: string,
  poolTag: string,
  tourRank = 0,
  random: () => number = Math.random,
): ExplorationState {
  const activeMemberIds = unit.map((member) => member.id)
  const ownedMembers: OwnedMember[] = unit.map((member) => ({
    memberId: member.id,
    awakeningLv: 0,
  }))
  const style = getUnitStyleBonus(unit.length)
  const skills = buildStarterSkillDefinitions(unit, centerMemberId, random)
  const maxStamina = Math.max(
    1,
    resolveUnitMaxStamina(unit) + tourEffectsOf(tourRank).maxStaminaDelta,
  )

  const base = createInitialExploration(unit, skills, {
    random,
    centerMemberId,
    unitPassiveMult: unitPassiveMultiplier(unit),
    unitApBonus: style.apBonus + unitSynergyApBonus(unit),
    maxStamina,
    stamina: maxStamina,
    poolTag,
    selectedSchool: poolTag === '' ? 'allstar' : poolTag,
    isRandomSchoolStart: false,
    ownedMembers,
    activeMemberIds,
    maxMental: MAX_MENTAL,
    schoolStartingVoltage: 0,
    schoolFirstTurnApBonus: 0,
    schoolUniqueBaseScaleBonus: 0,
    schoolFocusGainRate: 1,
    schoolMentalHealRate: 1,
    schoolCarryApMax: 0,
    schoolScoutDiscount: 0,
    schoolSmallUnitUniqueBonus: 0,
    schoolCrossoverBonus: 0,
    tourRank,
  })
  return injectTourStartCurses(applySoloSupportStarterUpgrade(base), random)
}
