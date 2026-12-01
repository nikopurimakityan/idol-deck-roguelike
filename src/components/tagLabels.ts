const TAG_LABELS: Record<string, string> = {
  group_muse: "μ's",
  group_aqours: 'Aqours',
  group_nijigasaki: '虹ヶ咲',
  group_liella: 'Liella!',
  group_hasunosora: '蓮ノ空',
  group_musical: 'ミュージカル',
  group_ikizulive: 'イキヅライブ',
  vocal: 'Vo',
  dance: 'Da',
  visual: 'Vi',
  unit_printemps: 'Printemps',
  unit_lily_white: 'lily white',
  unit_bibi: 'BiBi',
  unit_cyaron: 'CYaRon!',
  unit_azalea: 'AZALEA',
  unit_guilty_kiss: 'Guilty Kiss',
  unit_azuna: 'A・ZU・NA',
  unit_qu4rtz: 'QU4RTZ',
  unit_diverdiva: 'DiverDiva',
  unit_r3birth: 'R3BIRTH',
  unit_renchons: 'R3BIRTH',
  unit_kaleidoscore: 'KALEIDOSCORE',
  unit_5yncri5e: '5yncri5e!',
  unit_edel_note: 'Edel Note',
  unit_sunny_passion: 'Sunny Passion',
  unit_catchu: 'CatChu!',
  unit_catChu: 'CatChu!',
  unit_cerise_bouquet: 'スリーズブーケ',
  unit_dolce: 'ドルチェストラ',
  unit_miracos: 'みらくらぱーてぃー',
  unit_tasogareno_rinkou: '夕暮れ乃リンカーナ',
  unit_tsubakisakuhana: '椿咲花',
  unit_takizakura: '滝桜',
  unit_chaki: 'CHAKI!',
  unit_minoritea: 'Mi×Nori=Tea',
  unit_plumina: 'Plumina',
  unit_sh1on: 'SH1ON',
  'grade_1年': '1年',
  'grade_2年': '2年',
  'grade_3年': '3年',
  'grade_その他': 'その他',
  'generation_102期': '102期',
  'generation_103期': '103期',
  'generation_104期': '104期',
  'generation_105期': '105期',
  'generation_106期': '106期',
}

/** タグIDを画面用の短い表記にする */
export function tagLabel(tag: string): string {
  if (TAG_LABELS[tag]) return TAG_LABELS[tag]!
  if (tag.startsWith('unit_')) return tag.slice(5)
  if (tag.startsWith('grade_')) return tag.slice(6)
  if (tag.startsWith('generation_')) return tag.slice('generation_'.length)
  return tag
}

/** ユニットIDの表示名 */
export function unitLabel(unitId: string): string {
  return tagLabel(`unit_${unitId}`)
}

/**
 * 学年・期生の表示文言。
 * 卒業生（102/103期）は「卒業生（102期）」形式、それ以外は学年＋期生を併記。
 */
export function formatMemberGrade(member: {
  grade?: string
  generation?: string
}): string | null {
  if (!member.grade && !member.generation) return null
  if (
    member.grade === 'その他' &&
    (member.generation === '102期' || member.generation === '103期')
  ) {
    return `卒業生（${member.generation}）`
  }
  const parts: string[] = []
  if (member.grade) parts.push(member.grade)
  if (member.generation) parts.push(member.generation)
  return parts.join(' / ')
}
