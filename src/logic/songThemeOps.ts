import { findSongThemeById, type SongThemeId } from '../data/songThemes.ts'
import type { SkillCardDefinition, SkillCardInstance } from '../types/game.ts'

/** 1ターン目AP加算（アップテンポ） */
export function songThemeFirstTurnApBonus(themeId: SongThemeId | null | undefined): number {
  return themeId === 'uptempo' ? 1 : 0
}

/** ボルテージ獲得倍率 */
export function songThemeVoltageMult(themeId: SongThemeId | null | undefined): number {
  return themeId === 'call_response' ? 1.4 : 1
}

/** 輝き獲得倍率 */
export function songThemeFocusMult(themeId: SongThemeId | null | undefined): number {
  return themeId === 'shiny' ? 1.25 : 1
}

/** メンタル消費倍率（エモーショナル） */
export function songThemeMentalCostMult(themeId: SongThemeId | null | undefined): number {
  return themeId === 'emotional' ? 0.7 : 1
}

/**
 * アピール／獲得スコアへのテーマ倍率。
 * cardsPlayedBefore: このカード使用前の枚数（0始まり。3なら本プレイが4枚目）
 */
export function songThemeScoreMult(
  themeId: SongThemeId | null | undefined,
  card: SkillCardInstance | SkillCardDefinition,
  effectiveCost: number,
  cardsPlayedBefore: number,
): number {
  const theme = findSongThemeById(themeId)
  if (!theme) return 1

  const definition = 'definition' in card ? card.definition : card
  const attr = definition.attribute
  const isAppealLike =
    definition.category === 'appeal' ||
    (definition.baseScore ?? 0) > 0 ||
    definition.category === 'anthem'

  let mult = 1
  if (themeId === 'uptempo' && isAppealLike && attr === 'dance') mult *= 1.25
  if (themeId === 'emotional' && isAppealLike && attr === 'vocal') mult *= 1.25
  if (themeId === 'shiny' && isAppealLike && attr === 'visual') mult *= 1.25
  if (themeId === 'acoustic' && effectiveCost <= 1) mult *= 1.2
  if (themeId === 'encore_rush' && cardsPlayedBefore >= 3) mult *= 1.2
  return mult
}
