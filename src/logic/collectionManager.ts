import { members } from '../data/index.ts'
import { SCHOOLS } from '../data/schools.ts'
import type { ExplorationState, MemberDefinition } from '../types/game.ts'
import { listDeck } from './explorationActions.ts'

const STORAGE_KEY = 'idol_deck_collection_v1'
const SCHEMA_VERSION = 1
const HALL_LIMIT = 10

export interface MemberClearRecord {
  clearedCount: number
  centerCleared: boolean
  bestScore: number
  maxTourRank: number
  lastClearedAt: string
}

export interface HallOfFameEntry {
  id: string
  schoolLabel: string
  memberIds: string[]
  memberNames: string[]
  centerId: string
  centerName: string
  tourRank: number
  finalScore: number
  floor: number
  relicNames: string[]
  deckCount: number
  costumeCount: number
  clearedAt: string
}

export interface CollectionSave {
  version: number
  members: Record<string, MemberClearRecord>
  hallOfFame: HallOfFameEntry[]
}

const EMPTY: CollectionSave = {
  version: SCHEMA_VERSION,
  members: {},
  hallOfFame: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function loadCollection(): CollectionSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...EMPTY, members: {}, hallOfFame: [] }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.version !== SCHEMA_VERSION) return { ...EMPTY }
    const memberMap = isRecord(parsed.members) ? parsed.members : {}
    const membersOut: Record<string, MemberClearRecord> = {}
    for (const [id, value] of Object.entries(memberMap)) {
      if (!isRecord(value)) continue
      if (typeof value.clearedCount !== 'number') continue
      membersOut[id] = {
        clearedCount: value.clearedCount,
        centerCleared: Boolean(value.centerCleared),
        bestScore: typeof value.bestScore === 'number' ? value.bestScore : 0,
        maxTourRank: typeof value.maxTourRank === 'number' ? value.maxTourRank : 0,
        lastClearedAt: typeof value.lastClearedAt === 'string' ? value.lastClearedAt : '',
      }
    }
    const hall = Array.isArray(parsed.hallOfFame)
      ? (parsed.hallOfFame as HallOfFameEntry[]).filter((entry) => isRecord(entry))
      : []
    return { version: SCHEMA_VERSION, members: membersOut, hallOfFame: hall.slice(0, HALL_LIMIT) }
  } catch {
    return { ...EMPTY, members: {}, hallOfFame: [] }
  }
}

export function saveCollection(collection: CollectionSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collection))
  } catch {
    // ignore
  }
}

function schoolLabelOf(exploration: ExplorationState): string {
  const found = SCHOOLS.find((school) => school.id === exploration.selectedSchool)
  if (found) return found.shortLabel
  if (exploration.selectedSchool === 'allstar') return 'オールスター'
  return exploration.selectedSchool || 'フリー'
}

/** F9全クリ時に図鑑と殿堂入りを更新 */
export function recordTourClear(
  exploration: ExplorationState,
  runScore: number,
): CollectionSave {
  const current = loadCollection()
  const now = new Date().toISOString()
  const tourRank = exploration.tourRank ?? 0
  const nextMembers = { ...current.members }

  for (const member of exploration.unit) {
    const prev = nextMembers[member.id] ?? {
      clearedCount: 0,
      centerCleared: false,
      bestScore: 0,
      maxTourRank: 0,
      lastClearedAt: '',
    }
    nextMembers[member.id] = {
      clearedCount: prev.clearedCount + 1,
      centerCleared: prev.centerCleared || member.id === exploration.centerMemberId,
      bestScore: Math.max(prev.bestScore, runScore),
      maxTourRank: Math.max(prev.maxTourRank, tourRank),
      lastClearedAt: now,
    }
  }

  const deck = listDeck(exploration)
  const costumeCount = deck.filter((card) => Boolean(card.costumeId)).length
  const entry: HallOfFameEntry = {
    id: `hof_${Date.now()}`,
    schoolLabel: schoolLabelOf(exploration),
    memberIds: exploration.unit.map((member) => member.id),
    memberNames: exploration.unit.map((member) => member.name),
    centerId: exploration.centerMemberId,
    centerName:
      exploration.unit.find((member) => member.id === exploration.centerMemberId)?.name ??
      '不明',
    tourRank,
    finalScore: runScore,
    floor: exploration.floor,
    relicNames: exploration.relics.map((relic) => relic.name),
    deckCount: deck.length,
    costumeCount,
    clearedAt: now,
  }

  const next: CollectionSave = {
    version: SCHEMA_VERSION,
    members: nextMembers,
    hallOfFame: [entry, ...current.hallOfFame].slice(0, HALL_LIMIT),
  }
  saveCollection(next)
  return next
}

export function collectionProgress(collection: CollectionSave = loadCollection()): {
  cleared: number
  total: number
  centerCleared: number
  percent: number
} {
  const total = members.length
  let cleared = 0
  let centerCleared = 0
  for (const member of members) {
    const record = collection.members[member.id]
    if (record && record.clearedCount > 0) cleared += 1
    if (record?.centerCleared) centerCleared += 1
  }
  return {
    cleared,
    total,
    centerCleared,
    percent: total > 0 ? Math.round((cleared / total) * 1000) / 10 : 0,
  }
}

export function memberReading(member: MemberDefinition): string {
  return member.reading ?? member.name
}

export const GROUP_FILTERS: readonly { id: string; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'group_muse', label: "μ's" },
  { id: 'group_aqours', label: 'Aqours' },
  { id: 'group_nijigasaki', label: '虹ヶ咲' },
  { id: 'group_liella', label: 'Liella!' },
  { id: 'group_hasunosora', label: '蓮ノ空' },
  { id: 'group_musical', label: 'ミュージカル' },
  { id: 'group_ikizulive', label: 'イキヅライブ' },
]
