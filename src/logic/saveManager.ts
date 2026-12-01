import { findItemById, findMemberById, findRelicById, findSkillCardById } from '../data/index.ts'
import { SCHOOLS } from '../data/schools.ts'
import { findTokenCardById, stripLiveTokens } from '../data/tokenCards.ts'
import type {
  ExplorationState,
  MemberDefinition,
  RelicDefinition,
  SkillCardInstance,
} from '../types/game.ts'
import type { RunState, Screen } from './runReducer.ts'
import { createUniqueSkillCard } from './unitBuilder.ts'

const STORAGE_KEY = 'idol_deck_autosave_v1'
export const AUTOSAVE_SCHEMA_VERSION = 1

export interface AutosaveSummary {
  floor: number
  schoolLabel: string
  unitSize: number
  screen: Screen
  tokimeki: number
  savedAt: number
}

interface AutosavePayload {
  version: number
  savedAt: number
  summary: AutosaveSummary
  run: RunState
}

const RUN_SCREENS: readonly Screen[] = [
  'blessing',
  'map',
  'play',
  'shop',
  'rest',
  'event',
  'reward',
]

/** オートセーブ対象のラン進行画面か */
export function isAutosaveScreen(screen: Screen): boolean {
  return RUN_SCREENS.includes(screen)
}

function schoolLabelOf(exploration: ExplorationState | null): string {
  if (!exploration) return '不明'
  const found = SCHOOLS.find((school) => school.id === exploration.selectedSchool)
  if (found) return found.shortLabel
  if (exploration.selectedSchool === 'allstar') return 'オールスター'
  return exploration.selectedSchool || 'フリー'
}

export function summarizeRun(run: RunState): AutosaveSummary | null {
  if (!run.exploration || !isAutosaveScreen(run.screen)) return null
  return {
    floor: run.exploration.floor,
    schoolLabel: schoolLabelOf(run.exploration),
    unitSize: run.exploration.unit.length,
    screen: run.screen,
    tokimeki: run.exploration.tokimeki,
    savedAt: Date.now(),
  }
}

function rehydrateCard(
  card: SkillCardInstance,
  exploration: ExplorationState,
): SkillCardInstance | null {
  const id = card.definition?.id
  if (!id) return null

  if (card.isToken || card.definition.isToken || id.startsWith('token_')) {
    const tokenDef = findTokenCardById(id) ?? card.definition
    return {
      ...card,
      definition: tokenDef,
      isToken: true,
    }
  }

  if (id.startsWith('unique_')) {
    const memberId = card.definition.memberId ?? id.replace(/^unique_/, '')
    const member =
      exploration.unit.find((item) => item.id === memberId) ?? findMemberById(memberId)
    if (member) {
      const isCenter = exploration.centerMemberId === member.id
      const awakeningLv =
        exploration.ownedMembers.find((owned) => owned.memberId === member.id)?.awakeningLv ?? 0
      return {
        ...card,
        definition: createUniqueSkillCard(member, isCenter, exploration.unit.length, {
          awakeningLv,
          schoolSmallUnitBonus: exploration.schoolSmallUnitUniqueBonus,
          schoolUniqueBaseScaleBonus: exploration.schoolUniqueBaseScaleBonus,
        }),
      }
    }
    // メンバーが見つからない場合は保存時定義を維持
    return card
  }

  const catalog = findSkillCardById(id)
  if (!catalog) return card
  return { ...card, definition: catalog }
}

function rehydratePile(
  pile: SkillCardInstance[],
  exploration: ExplorationState,
): SkillCardInstance[] {
  return pile
    .map((card) => rehydrateCard(card, exploration))
    .filter((card): card is SkillCardInstance => card !== null)
}

function rehydrateMember(member: MemberDefinition): MemberDefinition {
  return findMemberById(member.id) ?? member
}

function rehydrateRelic(relic: RelicDefinition): RelicDefinition {
  return findRelicById(relic.id) ?? relic
}

function rehydrateExploration(exploration: ExplorationState): ExplorationState {
  const unit = exploration.unit.map(rehydrateMember)
  const relics = exploration.relics.map(rehydrateRelic)
  const items = exploration.items.filter((id) => Boolean(findItemById(id) || id))
  let next: ExplorationState = {
    ...exploration,
    unit,
    relics,
    items,
    tourRank: exploration.tourRank ?? 0,
  }
  next = {
    ...next,
    hand: rehydratePile(exploration.hand, next),
    drawPile: rehydratePile(exploration.drawPile, next),
    discardPile: rehydratePile(exploration.discardPile, next),
    exhaustedPile: rehydratePile(exploration.exhaustedPile, next),
  }

  // ライブ外画面ではトークンをデッキへ残さない
  if (exploration.remainingTurns <= 0) {
    next = {
      ...next,
      hand: [],
      discardPile: [],
      exhaustedPile: [],
      drawPile: stripLiveTokens([
        ...next.drawPile,
        ...next.hand,
        ...next.discardPile,
        ...next.exhaustedPile,
      ]),
    }
  }

  return next
}

/** 保存直前の安全化（エフェクト破棄・ライブ中の整合） */
export function prepareRunForAutosave(run: RunState): RunState | null {
  if (!run.exploration || !isAutosaveScreen(run.screen)) return null

  let exploration = run.exploration
  // ライブ中は現在状態を保存（山札側だけトークン混入を掃除）
  if (run.screen === 'play') {
    exploration = {
      ...exploration,
      drawPile: stripLiveTokens(exploration.drawPile),
    }
  } else if (exploration.remainingTurns > 0) {
    // ライブ直後の残留をマップ／報酬／ショップへ持ち込まない
    exploration = {
      ...exploration,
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
      score: 0,
      isTargetCleared: false,
    }
  } else {
    exploration = {
      ...exploration,
      drawPile: stripLiveTokens([
        ...exploration.drawPile,
        ...exploration.hand,
        ...exploration.discardPile,
        ...exploration.exhaustedPile,
      ]),
      hand: [],
      discardPile: [],
      exhaustedPile: [],
    }
  }

  return {
    ...run,
    exploration,
    effect: null,
    mapPeek: false,
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function looksLikeRun(value: unknown): value is RunState {
  if (!isObject(value)) return false
  return typeof value.screen === 'string' && 'exploration' in value && 'progress' in value
}

/** オートセーブを書き込む */
export function saveAutosave(run: RunState): AutosaveSummary | null {
  const prepared = prepareRunForAutosave(run)
  if (!prepared) return null
  const summary = summarizeRun(prepared)
  if (!summary) return null
  const payload: AutosavePayload = {
    version: AUTOSAVE_SCHEMA_VERSION,
    savedAt: summary.savedAt,
    summary,
    run: prepared,
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    return null
  }
  return summary
}

/** オートセーブを破棄 */
export function clearAutosave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

/** サマリーだけ読む（タイトル表示用） */
export function loadAutosaveSummary(): AutosaveSummary | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isObject(parsed)) return null
    if (parsed.version !== AUTOSAVE_SCHEMA_VERSION) return null
    const summary = parsed.summary
    if (!isObject(summary)) return null
    if (typeof summary.floor !== 'number' || typeof summary.schoolLabel !== 'string') return null
    if (typeof summary.unitSize !== 'number' || typeof summary.screen !== 'string') return null
    if (typeof summary.tokimeki !== 'number' || typeof summary.savedAt !== 'number') return null
    return {
      floor: summary.floor,
      schoolLabel: summary.schoolLabel,
      unitSize: summary.unitSize,
      screen: summary.screen as AutosaveSummary['screen'],
      tokimeki: summary.tokimeki,
      savedAt: summary.savedAt,
    }
  } catch {
    return null
  }
}

/** ラン状態を復元。失敗時は null（呼び出し側でセーブ破棄） */
export function loadAutosave(): RunState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isObject(parsed)) return null
    if (parsed.version !== AUTOSAVE_SCHEMA_VERSION) {
      clearAutosave()
      return null
    }
    if (!looksLikeRun(parsed.run)) {
      clearAutosave()
      return null
    }
    const run = parsed.run
    if (!run.exploration || !isAutosaveScreen(run.screen)) {
      clearAutosave()
      return null
    }
    const exploration = rehydrateExploration(run.exploration)
    return {
      ...run,
      exploration,
      effect: null,
      mapPeek: false,
    }
  } catch {
    clearAutosave()
    return null
  }
}

export function formatAutosaveLabel(summary: AutosaveSummary): string {
  return `前回のライブツアーを再開（B${summary.floor}F / ${summary.schoolLabel}・${summary.unitSize}人）`
}
