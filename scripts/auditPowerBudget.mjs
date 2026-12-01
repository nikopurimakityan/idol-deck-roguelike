/**
 * パワーバジェット監査スクリプト
 * 実行: node scripts/auditPowerBudget.mjs
 *
 * 追加パッケージ不要。members.json / skillCards.json を読み、
 * 推定総価値・1AP価値を算出して診断レポートのみ出力する（JSONは改変しない）。
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

const members = JSON.parse(readFileSync(join(root, 'src/data/members.json'), 'utf8'))
const skillCards = JSON.parse(readFileSync(join(root, 'src/data/skillCards.json'), 'utf8'))

/** @type {string[]} */
const warnings = []

const KNOWN_EFFECT_TYPES = new Set([
  'base_score',
  'voltage',
  'focus',
  'draw',
  'ap',
  'mental',
  'stamina_cost',
  'exhaust_self',
  'score_per_cards_played',
  'mult_per_cards_played',
  'zero_cost_other_hand',
  'exhaust_other',
  'score_per_exhausted',
  'mult_per_exhausted',
  'mult_per_curse',
  'score_per_curse',
  'next_turn_ap',
  'next_turn_draw',
  'next_appeal_mult',
  'spawn_token',
  'reshuffle_hand',
  'extend_hand',
  'blessing_hand',
  'change_part',
  'turn_mult_bonus',
  'next_voltage_mult',
  'next_focus_mult',
  'calm_down',
  'mental_cost',
  'next_turn_ap_loss',
  'mental_barrier',
  'belief',
  'stage_mode',
  'imitation',
])

const ANTHEM_TYPES = new Set([
  'turn_focus',
  'turn_voltage',
  'on_play_score',
  'on_play_voltage',
  'on_play_ap_every_3',
  'turn_draw',
  'turn_ap',
])

/**
 * @param {unknown} value
 * @param {string} label
 */
function num(value, label) {
  if (value === undefined || value === null) return 0
  if (typeof value !== 'number' || Number.isNaN(value)) {
    warnings.push(`数値不正: ${label} = ${JSON.stringify(value)}`)
    return 0
  }
  return value
}

/**
 * @param {Record<string, unknown>} card
 * @param {string} label
 */
function scoreEffects(card, label) {
  let value = 0
  const effects = card.effects
  if (effects === undefined) return 0
  if (!Array.isArray(effects)) {
    warnings.push(`effectsが配列でない: ${label}`)
    return 0
  }

  for (let i = 0; i < effects.length; i += 1) {
    const effect = effects[i]
    const elabel = `${label}.effects[${i}]`
    if (!effect || typeof effect !== 'object') {
      warnings.push(`effect不正: ${elabel}`)
      continue
    }
    const type = /** @type {{ type?: string }} */ (effect).type
    if (typeof type !== 'string') {
      warnings.push(`effect.type欠損: ${elabel}`)
      continue
    }
    if (!KNOWN_EFFECT_TYPES.has(type)) {
      warnings.push(`未対応effect.type: ${elabel} type=${type}`)
      continue
    }

    const e = /** @type {Record<string, unknown>} */ (effect)
    switch (type) {
      case 'base_score':
        value += num(e.value, `${elabel}.value`) * 1.0
        break
      case 'voltage':
        value += num(e.value, `${elabel}.value`) * 4.5
        break
      case 'focus':
        value += num(e.value, `${elabel}.value`) * 5.0
        break
      case 'draw':
        value += num(e.value, `${elabel}.value`) * 22
        break
      case 'ap':
        value += num(e.value, `${elabel}.value`) * 45
        break
      case 'mental':
        value += num(e.value, `${elabel}.value`) * 1.5
        break
      case 'stamina_cost':
        value += num(e.value, `${elabel}.value`) * -1.8
        break
      case 'exhaust_self':
        // exhaust フラグ側で減点するためここでは加点しない
        break
      case 'score_per_cards_played':
        value += num(e.value, `${elabel}.value`) * 3.5
        break
      case 'mult_per_cards_played':
        value += num(e.value, `${elabel}.value`) * 180
        break
      case 'zero_cost_other_hand':
        value += 45
        break
      case 'exhaust_other': {
        const reward = e.reward
        const v = num(e.value, `${elabel}.value`)
        if (reward === 'ap') value += v * 35
        else if (reward === 'score') value += v * 0.8
        else warnings.push(`exhaust_other.reward不正: ${elabel} reward=${JSON.stringify(reward)}`)
        break
      }
      case 'score_per_exhausted':
        value += num(e.value, `${elabel}.value`) * 2.5
        break
      case 'mult_per_exhausted':
        value += num(e.value, `${elabel}.value`) * 140
        break
      case 'score_per_curse':
        value += num(e.value, `${elabel}.value`) * 2.0
        break
      case 'mult_per_curse':
        value += num(e.value, `${elabel}.value`) * 110
        break
      case 'next_turn_ap':
        value += num(e.value, `${elabel}.value`) * 35
        break
      case 'next_turn_draw':
        value += num(e.value, `${elabel}.value`) * 18
        break
      case 'next_appeal_mult':
        value += (num(e.value, `${elabel}.value`) - 1) * 75
        break
      case 'spawn_token': {
        const count = num(e.count, `${elabel}.count`)
        let tokenValue = count * 28
        if (e.destination === 'hand') tokenValue *= 1.2
        else if (e.destination !== 'deck') {
          warnings.push(`spawn_token.destination不正: ${elabel}`)
        }
        value += tokenValue
        break
      }
      case 'reshuffle_hand':
        value += 32
        break
      case 'extend_hand':
        value += num(e.value, `${elabel}.value`) * 18
        break
      case 'blessing_hand': {
        let bless = num(e.value, `${elabel}.value`) * 48
        if (e.targetAttribute && e.targetAttribute !== 'all') bless *= 0.7
        value += bless
        break
      }
      case 'change_part':
        value += e.part === 'all' ? 45 : 30
        break
      case 'turn_mult_bonus':
        value += num(e.value, `${elabel}.value`) * 65
        break
      case 'next_voltage_mult':
      case 'next_focus_mult':
        value += (num(e.value, `${elabel}.value`) - 1) * 40
        break
      case 'calm_down':
        value += num(e.value, `${elabel}.value`) * -2.2
        break
      case 'mental_cost':
        value += num(e.value, `${elabel}.value`) * -1.6
        break
      case 'next_turn_ap_loss':
        value += num(e.value, `${elabel}.value`) * -35
        break
      case 'mental_barrier':
        value += num(e.value, `${elabel}.value`) * 1.8
        break
      case 'belief':
        value += 28
        break
      case 'stage_mode':
        if (e.mode === 'toggle') value += 35
        else if (e.mode === 'high_tension') value += 28
        else if (e.mode === 'cool') value += 24
        else if (e.mode === 'none') value += 0
        else warnings.push(`stage_mode.mode不正: ${elabel} mode=${JSON.stringify(e.mode)}`)
        break
      case 'imitation': {
        const absorb = num(e.absorbRate, `${elabel}.absorbRate`)
        const release = num(e.releaseMult, `${elabel}.releaseMult`)
        value += absorb * (release - 1) * 160
        break
      }
      default:
        warnings.push(`未処理effect.type: ${elabel} type=${type}`)
        break
    }
  }
  return value
}

/**
 * @param {Record<string, unknown>} card
 * @param {string} label
 */
function scoreAnthem(card, label) {
  const anthem = card.anthemEffect
  if (!anthem) return 0
  if (typeof anthem !== 'object') {
    warnings.push(`anthemEffect不正: ${label}`)
    return 0
  }
  const a = /** @type {Record<string, unknown>} */ (anthem)
  const type = a.type
  if (typeof type !== 'string') {
    warnings.push(`anthemEffect.type欠損: ${label}`)
    return 0
  }
  if (!ANTHEM_TYPES.has(type)) {
    warnings.push(`未対応anthemEffect.type: ${label} type=${type}`)
    return 0
  }
  const v = num(a.value, `${label}.anthemEffect.value`)
  switch (type) {
    case 'turn_focus':
      return v * 14
    case 'turn_voltage':
      return v * 12
    case 'on_play_score':
      return v * 10
    case 'on_play_voltage':
      return v * 35
    case 'on_play_ap_every_3':
      return v * 90
    case 'turn_draw':
      return v * 55
    case 'turn_ap':
      return v * 110
    default:
      return 0
  }
}

/**
 * @param {Record<string, unknown>} card
 * @param {string} label
 */
function evaluateCard(card, label) {
  let raw =
    num(card.baseScore, `${label}.baseScore`) * 1.0 +
    num(card.voltageGain, `${label}.voltageGain`) * 4.5 +
    num(card.focusGain, `${label}.focusGain`) * 5.0 +
    num(card.drawCount, `${label}.drawCount`) * 22 +
    num(card.apGain, `${label}.apGain`) * 45 +
    num(card.mentalGain, `${label}.mentalGain`) * 1.5 +
    num(card.staminaCost, `${label}.staminaCost`) * -1.8

  raw += scoreEffects(card, label)
  raw += scoreAnthem(card, label)

  if (card.standby === true) raw += 12
  if (card.opening === true) raw += 15

  const isAnthem = card.category === 'anthem'
  if (card.exhaust === true && !isAnthem) {
    raw *= 0.85
  }

  const costRaw = num(card.cost, `${label}.cost`)
  const effectiveCost = costRaw === 0 ? 0.5 : costRaw
  const valuePerAp = raw / effectiveCost

  if (costRaw === 0 && valuePerAp > 200) {
    warnings.push(`0コスト過大候補: ${label} valuePerAp=${valuePerAp.toFixed(1)} raw=${raw.toFixed(1)}`)
  }
  if (costRaw < 0) {
    warnings.push(`負コスト: ${label} cost=${costRaw}`)
  }

  return {
    rawValue: raw,
    valuePerAp,
    effectiveCost,
    cost: costRaw,
  }
}

/**
 * @param {number[]} values
 */
function stats(values) {
  if (values.length === 0) {
    return { mean: 0, median: 0, stdev: 0, n: 0 }
  }
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  const mean = sorted.reduce((s, v) => s + v, 0) / n
  const mid = Math.floor(n / 2)
  const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
  const variance = sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n
  return { mean, median, stdev: Math.sqrt(variance), n }
}

/**
 * @param {string} text
 * @param {number} width
 */
function pad(text, width) {
  const s = String(text)
  if (s.length >= width) return s
  return s + ' '.repeat(width - s.length)
}

/**
 * @param {Array<Record<string, string | number>>} rows
 * @param {string[]} columns
 * @param {Record<string, number>} widths
 */
function printTable(rows, columns, widths) {
  console.log(columns.map((c) => pad(c, widths[c] ?? 12)).join(' | '))
  console.log(columns.map((c) => '-'.repeat(widths[c] ?? 12)).join('-+-'))
  for (const row of rows) {
    console.log(columns.map((c) => pad(row[c] ?? '', widths[c] ?? 12)).join(' | '))
  }
}

// ---- メンバー固有スキル ----
/** @type {Array<{ id: string, name: string, skill: string, rarity: string, cost: number, rawValue: number, valuePerAp: number }>} */
const uniqueRows = []

for (const member of members) {
  if (!member || typeof member !== 'object') {
    warnings.push('members.json に不正な要素があります')
    continue
  }
  const m = /** @type {Record<string, unknown>} */ (member)
  const id = String(m.id ?? '?')
  const name = String(m.name ?? '?')
  const unique = m.uniqueSkill
  if (!unique || typeof unique !== 'object') {
    warnings.push(`uniqueSkill欠損: ${id} (${name})`)
    continue
  }
  const skill = /** @type {Record<string, unknown>} */ (unique)
  const label = `unique:${id}/${String(skill.name ?? '?')}`
  if (skill.isCurse === true) continue
  const scored = evaluateCard(skill, label)
  uniqueRows.push({
    id,
    name,
    skill: String(skill.name ?? '?'),
    rarity: String(skill.rarity ?? '-'),
    cost: scored.cost,
    rawValue: scored.rawValue,
    valuePerAp: scored.valuePerAp,
  })
}

uniqueRows.sort((a, b) => b.valuePerAp - a.valuePerAp)
const uniqueStats = stats(uniqueRows.map((r) => r.valuePerAp))
const uniqueTop = uniqueRows.slice(0, 8)
const uniqueBottom = [...uniqueRows].sort((a, b) => a.valuePerAp - b.valuePerAp).slice(0, 8)

// ---- 汎用スキル ----
/** @type {Array<{ id: string, name: string, rarity: string, cost: number, rawValue: number, valuePerAp: number }>} */
const genericRows = []

for (const card of skillCards) {
  if (!card || typeof card !== 'object') {
    warnings.push('skillCards.json に不正な要素があります')
    continue
  }
  const c = /** @type {Record<string, unknown>} */ (card)
  if (c.isCurse === true) continue
  const id = String(c.id ?? '?')
  const name = String(c.name ?? '?')
  const label = `skill:${id}`
  const scored = evaluateCard(c, label)
  genericRows.push({
    id,
    name,
    rarity: String(c.rarity ?? 'N'),
    cost: scored.cost,
    rawValue: scored.rawValue,
    valuePerAp: scored.valuePerAp,
  })
}

const rarities = ['N', 'R', 'SR', 'UR']
/** @type {Record<string, typeof genericRows>} */
const byRarity = Object.fromEntries(rarities.map((r) => [r, []]))
for (const row of genericRows) {
  const key = rarities.includes(row.rarity) ? row.rarity : 'N'
  byRarity[key].push(row)
}

console.log('='.repeat(72))
console.log('パワーバジェット監査レポート')
console.log('='.repeat(72))
console.log(`対象: 固有スキル ${uniqueRows.length} / 汎用スキル ${genericRows.length}（お邪魔除外）`)
console.log('')

console.log('■ 1. メンバー固有スキル（全76名想定）')
console.log(
  `件数=${uniqueStats.n}  平均1AP=${uniqueStats.mean.toFixed(2)}  中央値=${uniqueStats.median.toFixed(2)}  標準偏差=${uniqueStats.stdev.toFixed(2)}`,
)
console.log('')
console.log('【上位8名・強すぎ候補】')
printTable(
  uniqueTop.map((r, i) => ({
    '#': i + 1,
    member: `${r.name}`,
    id: r.id,
    skill: r.skill,
    cost: r.cost,
    raw: r.rawValue.toFixed(1),
    perAp: r.valuePerAp.toFixed(1),
  })),
  ['#', 'member', 'id', 'skill', 'cost', 'raw', 'perAp'],
  { '#': 2, member: 14, id: 22, skill: 18, cost: 4, raw: 8, perAp: 8 },
)
console.log('')
console.log('【下位8名・弱すぎ候補】')
printTable(
  uniqueBottom.map((r, i) => ({
    '#': i + 1,
    member: `${r.name}`,
    id: r.id,
    skill: r.skill,
    cost: r.cost,
    raw: r.rawValue.toFixed(1),
    perAp: r.valuePerAp.toFixed(1),
  })),
  ['#', 'member', 'id', 'skill', 'cost', 'raw', 'perAp'],
  { '#': 2, member: 14, id: 22, skill: 18, cost: 4, raw: 8, perAp: 8 },
)

console.log('')
console.log('■ 2. 汎用スキルカード（レアリティ別）')
for (const rarity of rarities) {
  const rows = byRarity[rarity]
  const s = stats(rows.map((r) => r.valuePerAp))
  console.log('')
  console.log(
    `--- ${rarity}（${s.n}枚）平均1AP=${s.mean.toFixed(2)} 中央値=${s.median.toFixed(2)} σ=${s.stdev.toFixed(2)} ---`,
  )
  if (rows.length === 0) {
    console.log('(該当なし)')
    continue
  }
  const sorted = [...rows].sort((a, b) => b.valuePerAp - a.valuePerAp)
  const topN = Math.min(3, sorted.length)
  const bottomN = Math.min(3, sorted.length)
  console.log('上位（異常に強い候補）:')
  printTable(
    sorted.slice(0, topN).map((r, i) => ({
      '#': i + 1,
      name: r.name,
      id: r.id,
      cost: r.cost,
      raw: r.rawValue.toFixed(1),
      perAp: r.valuePerAp.toFixed(1),
    })),
    ['#', 'name', 'id', 'cost', 'raw', 'perAp'],
    { '#': 2, name: 20, id: 28, cost: 4, raw: 8, perAp: 8 },
  )
  console.log('下位（異常に弱い候補）:')
  printTable(
    [...sorted]
      .sort((a, b) => a.valuePerAp - b.valuePerAp)
      .slice(0, bottomN)
      .map((r, i) => ({
        '#': i + 1,
        name: r.name,
        id: r.id,
        cost: r.cost,
        raw: r.rawValue.toFixed(1),
        perAp: r.valuePerAp.toFixed(1),
      })),
    ['#', 'name', 'id', 'cost', 'raw', 'perAp'],
    { '#': 2, name: 20, id: 28, cost: 4, raw: 8, perAp: 8 },
  )
}

console.log('')
console.log('■ 3. スキーマ警告')
if (warnings.length === 0) {
  console.log('警告なし')
} else {
  const uniqueWarnings = [...new Set(warnings)]
  console.log(`警告 ${uniqueWarnings.length} 件:`)
  for (const w of uniqueWarnings) {
    console.log(`- ${w}`)
  }
}

console.log('')
console.log('（診断のみ。JSONの数値は変更していません）')
