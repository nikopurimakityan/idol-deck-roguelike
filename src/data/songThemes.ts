/** ライブごとに1つ適用される楽曲テーマ（セットリスト） */

export type SongThemeId =
  | 'uptempo'
  | 'emotional'
  | 'shiny'
  | 'call_response'
  | 'acoustic'
  | 'encore_rush'

export interface SongThemeDefinition {
  id: SongThemeId
  name: string
  badge: string
  description: string
}

export const SONG_THEMES: readonly SongThemeDefinition[] = [
  {
    id: 'uptempo',
    name: 'アップテンポ',
    badge: '♪アップテンポ',
    description: 'Da属性アピールのスコア +25%。1ターン目のAP +1。',
  },
  {
    id: 'emotional',
    name: 'エモーショナルバラード',
    badge: '♪バラード',
    description: 'Vo属性アピールのスコア +25%。ライブ中のメンタル消費 -30%。',
  },
  {
    id: 'shiny',
    name: 'シャイニーポップ',
    badge: '♪シャイニー',
    description: 'Vi属性アピールのスコア +25%。輝き獲得量 +25%。',
  },
  {
    id: 'call_response',
    name: 'コール＆レスポンス',
    badge: '♪コールレス',
    description: 'ボルテージ獲得量 +40%。',
  },
  {
    id: 'acoustic',
    name: 'アコースティック',
    badge: '♪アコース',
    description: 'コスト0〜1カードの獲得スコア +20%。',
  },
  {
    id: 'encore_rush',
    name: 'アンコール・ラッシュ',
    badge: '♪アンコール',
    description: 'そのターン4枚目以降のカード使用時、獲得スコア +20%。',
  },
]

export function findSongThemeById(id: string | null | undefined): SongThemeDefinition | null {
  if (!id) return null
  return SONG_THEMES.find((item) => item.id === id) ?? null
}

/** ライブ用にテーマを1つランダム割当 */
export function pickSongTheme(random: () => number = Math.random): SongThemeId {
  const index = Math.floor(random() * SONG_THEMES.length)
  return SONG_THEMES[index]!.id
}
