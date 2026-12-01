/** ラブライブ！全76名＋お邪魔2種の cards.json を生成する */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ATTRS = ['vocal', 'dance', 'visual']
const MULTS = [0.1, 0.15, 0.2, 0.25, 0.3]

/**
 * @param {number} index
 * @param {number} total
 */
function statsFor(index, total) {
  const t = total <= 1 ? 0 : index / (total - 1)
  const baseScore = Math.round(35 + t * 30)
  const baseMult = MULTS[index % MULTS.length]
  const attr = ATTRS[index % ATTRS.length]
  return { baseScore, baseMult, attr }
}

/**
 * @typedef {{ id: string, name: string, color: string }} Member
 * @typedef {{ tag: string, label: string, members: Member[] }} Group
 */

/** @type {Group[]} */
const GROUPS = [
  {
    tag: 'group_muse',
    label: "μ's",
    members: [
      { id: 'muse_honoka', name: '高坂穂乃果', color: '#F38500' },
      { id: 'muse_eli', name: '絢瀬絵里', color: '#7AEEFF' },
      { id: 'muse_kotori', name: '南ことり', color: '#CEBFBF' },
      { id: 'muse_umi', name: '園田海未', color: '#1769FF' },
      { id: 'muse_rin', name: '星空凛', color: '#FFF832' },
      { id: 'muse_maki', name: '西木野真姫', color: '#FF503E' },
      { id: 'muse_nozomi', name: '東條希', color: '#C455F6' },
      { id: 'muse_hanayo', name: '小泉花陽', color: '#6AE673' },
      { id: 'muse_nico', name: '矢澤にこ', color: '#FF4F91' },
    ],
  },
  {
    tag: 'group_aqours',
    label: 'Aqours',
    members: [
      { id: 'aqours_chika', name: '高海千歌', color: '#FF9547' },
      { id: 'aqours_riko', name: '桜内梨子', color: '#FF9EAC' },
      { id: 'aqours_kanan', name: '松浦果南', color: '#27C1B7' },
      { id: 'aqours_dia', name: '黒澤ダイヤ', color: '#DB0839' },
      { id: 'aqours_you', name: '渡辺曜', color: '#66C0FF' },
      { id: 'aqours_yoshiko', name: '津島善子', color: '#C1CAD4' },
      { id: 'aqours_hanamaru', name: '国木田花丸', color: '#FFD010' },
      { id: 'aqours_mari', name: '小原鞠莉', color: '#C252C6' },
      { id: 'aqours_ruby', name: '黒澤ルビィ', color: '#FF6FBE' },
    ],
  },
  {
    tag: 'group_nijigasaki',
    label: '虹ヶ咲学園スクールアイドル同好会',
    members: [
      { id: 'niji_ayumu', name: '上原歩夢', color: '#ED7D95' },
      { id: 'niji_kasumi', name: '中須かすみ', color: '#E7D600' },
      { id: 'niji_shizuku', name: '桜坂しずく', color: '#01B7ED' },
      { id: 'niji_karin', name: '朝香果林', color: '#485EC6' },
      { id: 'niji_ai', name: '宮下愛', color: '#FF5800' },
      { id: 'niji_kanata', name: '近江彼方', color: '#A664A0' },
      { id: 'niji_setsuna', name: '優木せつ菜', color: '#D81C2F' },
      { id: 'niji_emma', name: 'エマ・ヴェルデ', color: '#84C36E' },
      { id: 'niji_rina', name: '天王寺璃奈', color: '#9CA5B9' },
      { id: 'niji_shioriko', name: '三船栞子', color: '#37B484' },
      { id: 'niji_mia', name: 'ミア・テイラー', color: '#A99E98' },
      { id: 'niji_lanzhu', name: '鍾嵐珠', color: '#F8C8C4' },
      { id: 'niji_yu', name: '高咲侑', color: '#1D1D1D' },
    ],
  },
  {
    tag: 'group_liella',
    label: 'Liella!',
    members: [
      { id: 'liella_kanon', name: '澁谷かのん', color: '#FF7F27' },
      { id: 'liella_keke', name: '唐可可', color: '#A0FFF9' },
      { id: 'liella_chisato', name: '嵐千砂都', color: '#FF6E90' },
      { id: 'liella_sumire', name: '平安名すみれ', color: '#74F466' },
      { id: 'liella_ren', name: '葉月恋', color: '#0000A0' },
      { id: 'liella_kinako', name: '桜小路きな子', color: '#FFF442' },
      { id: 'liella_mei', name: '米女メイ', color: '#FF3535' },
      { id: 'liella_shiki', name: '若菜四季', color: '#B2FFDD' },
      { id: 'liella_natsumi', name: '鬼塚夏美', color: '#FF51C4' },
      { id: 'liella_margarete', name: 'ウィーン・マルガレーテ', color: '#E49DFD' },
      { id: 'liella_tomari', name: '鬼塚冬毬', color: '#76DDDF' },
    ],
  },
  {
    tag: 'group_hasunosora',
    label: '蓮ノ空女学院スクールアイドルクラブ',
    members: [
      { id: 'hasu_kaho', name: '日野下花帆', color: '#F8B500' },
      { id: 'hasu_sayaka', name: '村野さやか', color: '#5383C3' },
      { id: 'hasu_kozue', name: '乙宗梢', color: '#68BE8D' },
      { id: 'hasu_tsuzuri', name: '夕霧綴理', color: '#BA2636' },
      { id: 'hasu_rurino', name: '大沢瑠璃乃', color: '#E7609E' },
      { id: 'hasu_megumi', name: '藤島慈', color: '#C8C2C6' },
      { id: 'hasu_ginko', name: '百生吟子', color: '#A2D7DD' },
      { id: 'hasu_kosuzu', name: '徒町小鈴', color: '#FAD764' },
      { id: 'hasu_hime', name: '安養寺姫芽', color: '#9D8DE2' },
      { id: 'hasu_ceras', name: 'セラス・柳田・リリエンフェルト', color: '#F56455' },
      { id: 'hasu_izumi', name: '桂城泉', color: '#1EBECD' },
      { id: 'hasu_mica', name: '錦上マイカ', color: '#FF9900' },
      { id: 'hasu_aoi', name: '令沢葵', color: '#EEFBC3' },
      { id: 'hasu_mion', name: '紫輪みおん', color: '#6461BF' },
    ],
  },
  {
    tag: 'group_musical',
    label: 'スクールアイドルミュージカル',
    members: [
      { id: 'musical_rurika', name: 'ルリカ', color: '#73B8E2' },
      { id: 'musical_yuzuha', name: 'ユズハ', color: '#EFEFEF' },
      { id: 'musical_yukino', name: 'ユキノ', color: '#F58220' },
      { id: 'musical_hikaru', name: 'ヒカル', color: '#3C6854' },
      { id: 'musical_maya', name: 'マーヤ', color: '#E48898' },
      { id: 'musical_anzu', name: 'アンズ', color: '#D81F35' },
      { id: 'musical_misuzu', name: 'ミスズ', color: '#004C71' },
      { id: 'musical_toa', name: 'トア', color: '#FF8C90' },
      { id: 'musical_rena', name: 'レナ', color: '#ABC900' },
      { id: 'musical_sayaka', name: 'サヤカ', color: '#FFEE50' },
    ],
  },
  {
    tag: 'group_ikizulive',
    label: 'イキヅライブ！',
    members: [
      { id: 'iki_polka', name: '高橋ポルカ', color: '#FFFF66' },
      { id: 'iki_mai', name: '麻布麻衣', color: '#4D93D9' },
      { id: 'iki_rei', name: '五桐玲', color: '#B5E6A2' },
      { id: 'iki_hanabi', name: '駒形花火', color: '#FF4747' },
      { id: 'iki_kiseki', name: '金澤奇跡', color: '#FFB6C1' },
      { id: 'iki_noriko', name: '調布のりこ', color: '#CC66FF' },
      { id: 'iki_yukuri', name: '春宮ゆくり', color: '#C0E6F5' },
      { id: 'iki_kaguya', name: '此花輝夜', color: '#FF5B9D' },
      { id: 'iki_midori', name: '山田真緑', color: '#3FBF7F' },
      { id: 'iki_shione', name: '佐々木翔音', color: '#F2F2F2' },
    ],
  },
]

const cards = []

for (const group of GROUPS) {
  group.members.forEach((member, index) => {
    const { baseScore, baseMult, attr } = statsFor(index, group.members.length)
    cards.push({
      id: member.id,
      name: member.name,
      color: member.color,
      baseScore,
      baseMult,
      tags: [group.tag, attr],
      description: `${group.label}のメンバー。属性は${attr === 'vocal' ? 'Vo' : attr === 'dance' ? 'Da' : 'Vi'}。`,
    })
  })
}

cards.push(
  {
    id: 'curse_fatigue',
    name: '疲労',
    color: '#64748B',
    baseScore: 0,
    baseMult: 0,
    tags: [],
    description: '体が重い。スコアにならず手札を塞ぐお邪魔カード。',
    isCurse: true,
  },
  {
    id: 'curse_anxiety',
    name: '不安',
    color: '#475569',
    baseScore: 0,
    baseMult: 0,
    tags: [],
    description: '心がざわつく。スコアにならず手札を塞ぐお邪魔カード。',
    isCurse: true,
  },
)

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'cards.json')
writeFileSync(out, `${JSON.stringify(cards, null, 2)}\n`, 'utf8')
console.log(`wrote ${cards.length} cards to ${out}`)
