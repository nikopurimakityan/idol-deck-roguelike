import { clampTourRank, MAX_TOUR_RANK } from '../data/tourRanks.ts'
import { withShareFooter } from './shareText.ts'

/** 図鑑と記録。ラン中の所持金とは別に localStorage へ残す */
export interface ProgressSave {
  highScore: number
  /** 到達した最も深い階層 */
  deepestFloor: number
  /** これまでに獲得したトキメキの累計（消費では減らない） */
  totalTokimeki: number
  /** B9Fクリア回数 */
  clearCount: number
  /** 解放済みのカード・レリックID */
  unlockedIds: string[]
  /** 解放済みの最高ツアーランク（0〜10） */
  maxUnlockedTourRank: number
  /** 前回スタート時に選んだツアーランク（解放上限でクランプ） */
  lastSelectedTourRank: number
}

const STORAGE_KEY = 'school-idol-dungeon-save'

export const EMPTY_PROGRESS: ProgressSave = {
  highScore: 0,
  deepestFloor: 0,
  totalTokimeki: 0,
  clearCount: 0,
  unlockedIds: [],
  maxUnlockedTourRank: 0,
  lastSelectedTourRank: 0,
}

function isProgressSave(value: unknown): value is ProgressSave {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.highScore === 'number' &&
    typeof record.deepestFloor === 'number' &&
    typeof record.totalTokimeki === 'number' &&
    Array.isArray(record.unlockedIds) &&
    record.unlockedIds.every((id) => typeof id === 'string')
  )
}

export function loadProgress(): ProgressSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return EMPTY_PROGRESS
    const parsed: unknown = JSON.parse(raw)
    if (!isProgressSave(parsed)) return EMPTY_PROGRESS
    const maxUnlockedTourRank =
      typeof (parsed as ProgressSave).maxUnlockedTourRank === 'number'
        ? clampTourRank((parsed as ProgressSave).maxUnlockedTourRank)
        : 0
    const rawLast =
      typeof (parsed as ProgressSave).lastSelectedTourRank === 'number'
        ? (parsed as ProgressSave).lastSelectedTourRank
        : 0
    const lastSelectedTourRank = clampTourRank(Math.min(rawLast, maxUnlockedTourRank))
    return {
      ...parsed,
      clearCount: typeof (parsed as ProgressSave).clearCount === 'number' ? parsed.clearCount : 0,
      maxUnlockedTourRank,
      lastSelectedTourRank,
    }
  } catch {
    return EMPTY_PROGRESS
  }
}

export function saveProgress(progress: ProgressSave): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
}

export function unlockIds(progress: ProgressSave, ids: readonly string[]): ProgressSave {
  const merged = new Set(progress.unlockedIds)
  let changed = false
  for (const id of ids) {
    if (merged.has(id)) continue
    merged.add(id)
    changed = true
  }
  if (!changed) return progress
  return { ...progress, unlockedIds: [...merged] }
}

export function addEarnedTokimeki(progress: ProgressSave, amount: number): ProgressSave {
  if (amount <= 0) return progress
  return { ...progress, totalTokimeki: progress.totalTokimeki + amount }
}

export function recordDepth(progress: ProgressSave, floor: number): ProgressSave {
  if (floor <= progress.deepestFloor) return progress
  return { ...progress, deepestFloor: floor }
}

export function recordClear(progress: ProgressSave): ProgressSave {
  return { ...progress, clearCount: progress.clearCount + 1 }
}

/** クリアしたツアーランクの次を解放（最大10） */
export function unlockNextTourRank(progress: ProgressSave, clearedRank: number): ProgressSave {
  const next = Math.min(MAX_TOUR_RANK, clampTourRank(clearedRank) + 1)
  if (next <= (progress.maxUnlockedTourRank ?? 0)) return progress
  return { ...progress, maxUnlockedTourRank: next }
}

/** DEV: 全ランク一時解放 */
export function unlockAllTourRanks(progress: ProgressSave): ProgressSave {
  return { ...progress, maxUnlockedTourRank: MAX_TOUR_RANK }
}

/** 前回選択したツアーランクを記録（解放上限内にクランプ） */
export function rememberSelectedTourRank(
  progress: ProgressSave,
  rank: number,
): ProgressSave {
  const max = progress.maxUnlockedTourRank ?? 0
  const next = clampTourRank(Math.min(rank, max))
  if ((progress.lastSelectedTourRank ?? 0) === next) return progress
  return { ...progress, lastSelectedTourRank: next }
}

/** 起動時などに使う「前回選択ランク」（解放上限内） */
export function resolvePreferredTourRank(progress: ProgressSave): number {
  const max = progress.maxUnlockedTourRank ?? 0
  return clampTourRank(Math.min(progress.lastSelectedTourRank ?? 0, max))
}

export function buildShareUrl(
  floor: number,
  score: number,
  synergyNames: readonly string[],
  options: { clearCount?: number; isClear?: boolean } = {},
): string {
  const lines = [
    'スクールアイドル・ダンジョン探索',
    options.isClear ? 'ダンジョン踏破クリア！' : null,
    `到達階層: B${floor}F`,
    `最終スコア: ${score}pt`,
    options.clearCount !== undefined ? `通算クリア: ${options.clearCount}回` : null,
    `主なシナジー: ${synergyNames.length > 0 ? synergyNames.join(' / ') : 'なし'}`,
  ].filter((line): line is string => line !== null)
  return `https://x.com/intent/tweet?text=${encodeURIComponent(withShareFooter(lines.join('\n')))}`
}
