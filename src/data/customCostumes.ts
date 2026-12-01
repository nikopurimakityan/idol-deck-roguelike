/** カスタム衣装（カード1枚に最大1つ）の定義 */

export type CostumeId =
  | 'opening'
  | 'standby'
  | 'quick'
  | 'chain'
  | 'sparkle'
  | 'hype'

export interface CustomCostumeDefinition {
  id: CostumeId
  name: string
  /** UI用の短いバッジ（👗開幕 など） */
  badge: string
  description: string
}

export const CUSTOM_COSTUMES: readonly CustomCostumeDefinition[] = [
  {
    id: 'opening',
    name: '開幕ドレス',
    badge: '👗開幕',
    description: '1ターン目の初手に優先して手札へ入る（オープニング相当）。',
  },
  {
    id: 'standby',
    name: '温存ケープ',
    badge: '👗温存',
    description: 'ターン終了時に捨て札へ行かず、手札に残る（スタンバイ相当）。',
  },
  {
    id: 'quick',
    name: 'ライトドレス',
    badge: '👗軽装',
    description: '消費AP -1（最低0）。代わりに使い切りになる。',
  },
  {
    id: 'chain',
    name: 'リボンコーデ',
    badge: '👗連鎖',
    description: 'このカード使用時、カードを1枚ドローする。',
  },
  {
    id: 'sparkle',
    name: 'スパンコール',
    badge: '👗輝き',
    description: 'このカード使用時、輝き +4。',
  },
  {
    id: 'hype',
    name: 'ライブパーカー',
    badge: '👗熱狂',
    description: 'このカード使用時、ボルテージ +6。',
  },
]

export function findCostumeById(id: string | null | undefined): CustomCostumeDefinition | null {
  if (!id) return null
  return CUSTOM_COSTUMES.find((item) => item.id === id) ?? null
}

/** 重複なしでランダムに n 種を選ぶ */
export function pickCostumeChoices(
  count: number,
  random: () => number = Math.random,
): CostumeId[] {
  const pool = [...CUSTOM_COSTUMES]
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  return pool.slice(0, Math.max(0, Math.min(count, pool.length))).map((item) => item.id)
}
