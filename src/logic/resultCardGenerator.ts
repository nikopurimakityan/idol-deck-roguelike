import type { ExplorationState } from '../types/game.ts'
import { listDeck } from './explorationActions.ts'
import { withShareFooter } from './shareText.ts'

export interface ResultCardInput {
  exploration: ExplorationState
  runScore: number
  isClear: boolean
  schoolLabel: string
}

const W = 1200
const H = 630

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawConfetti(ctx: CanvasRenderingContext2D, colors: string[]): void {
  for (let i = 0; i < 48; i += 1) {
    const x = (i * 97) % W
    const y = (i * 53) % (H * 0.55)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(((i * 37) % 360) * (Math.PI / 180))
    ctx.fillStyle = colors[i % colors.length] ?? '#fbbf24'
    ctx.globalAlpha = 0.75
    ctx.fillRect(-4, -2, i % 3 === 0 ? 14 : 6, i % 3 === 0 ? 3 : 6)
    ctx.restore()
  }
}

/** 1200×630 のリザルトカードを Canvas 生成 */
export function generateResultCard(input: ResultCardInput): HTMLCanvasElement {
  const { exploration, runScore, isClear, schoolLabel } = input
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const center =
    exploration.unit.find((member) => member.id === exploration.centerMemberId) ??
    exploration.unit[0]
  const accent = center?.color ?? '#f472b6'
  const palette = exploration.unit.map((member) => member.color)

  const grad = ctx.createLinearGradient(0, 0, W, H)
  grad.addColorStop(0, '#020617')
  grad.addColorStop(0.45, '#111827')
  grad.addColorStop(1, '#0f172a')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  const glow = ctx.createRadialGradient(W * 0.72, H * 0.35, 20, W * 0.72, H * 0.35, 320)
  glow.addColorStop(0, `${accent}aa`)
  glow.addColorStop(1, 'transparent')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  drawConfetti(ctx, palette.length > 0 ? palette : ['#fbbf24', '#f472b6', '#38bdf8'])

  ctx.fillStyle = 'rgba(15,23,42,0.55)'
  roundRect(ctx, 48, 40, W - 96, H - 80, 28)
  ctx.fill()

  ctx.fillStyle = '#f8fafc'
  ctx.font = 'bold 28px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText('スクールアイドル・ダンジョン探索', 80, 100)

  ctx.fillStyle = isClear ? '#fbbf24' : '#e2e8f0'
  ctx.font = 'black 64px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText(isClear ? 'TOUR CLEAR!' : 'TOUR RESULT', 80, 175)

  ctx.fillStyle = '#c4b5fd'
  ctx.font = 'bold 32px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText(`TOUR RANK ${exploration.tourRank ?? 0}  ·  ${schoolLabel}`, 80, 225)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '24px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText(`到達階層  B${exploration.floor}F`, 80, 280)
  ctx.fillStyle = '#fde68a'
  ctx.font = 'bold 40px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText(`SCORE  ${runScore}`, 80, 335)

  // 編成
  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 22px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText('FINAL UNIT', 80, 395)

  const chipY = 420
  exploration.unit.forEach((member, index) => {
    const x = 80 + (index % 8) * 130
    const y = chipY + Math.floor(index / 8) * 56
    ctx.fillStyle = member.color
    roundRect(ctx, x, y, 120, 42, 12)
    ctx.fill()
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 16px "Segoe UI", "Hiragino Sans", sans-serif'
    const label =
      member.id === exploration.centerMemberId ? `👑 ${member.name}` : member.name
    ctx.fillText(label.slice(0, 8), x + 10, y + 27)
  })

  const deck = listDeck(exploration)
  const costumeCount = deck.filter((card) => Boolean(card.costumeId)).length
  const relicText =
    exploration.relics.length > 0
      ? exploration.relics
          .map((relic) => relic.name)
          .slice(0, 6)
          .join(' / ')
      : 'なし'

  ctx.fillStyle = '#94a3b8'
  ctx.font = '18px "Segoe UI", "Hiragino Sans", sans-serif'
  ctx.fillText(
    `レリック: ${relicText}${exploration.relics.length > 6 ? ' …' : ''}`,
    80,
    560,
  )
  ctx.fillText(
    `デッキ ${deck.length}枚  ·  カスタム衣装 ${costumeCount}枚`,
    80,
    590,
  )

  return canvas
}

export function downloadResultCard(canvas: HTMLCanvasElement, filename?: string): void {
  const stamp = new Date()
  const y = stamp.getFullYear()
  const m = String(stamp.getMonth() + 1).padStart(2, '0')
  const d = String(stamp.getDate()).padStart(2, '0')
  const name = filename ?? `live-report-${y}${m}${d}.png`
  const url = canvas.toDataURL('image/png')
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
}

export function buildResultTweetText(input: ResultCardInput): string {
  const center =
    input.exploration.unit.find((member) => member.id === input.exploration.centerMemberId)
      ?.name ?? '不明'
  const lines = [
    'スクールアイドル・ダンジョン探索',
    input.isClear ? 'TOUR CLEAR!' : 'TOUR RESULT',
    `学校: ${input.schoolLabel}`,
    `編成: ${input.exploration.unit.length}人 / CENTER ${center}`,
    `ツアーランク: Rank ${input.exploration.tourRank ?? 0}`,
    `到達: B${input.exploration.floor}F`,
    `スコア: ${input.runScore}`,
    '',
    '画像を添付して投稿しよう！',
  ]
  return withShareFooter(lines.join('\n'))
}

export function buildResultShareUrl(input: ResultCardInput): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(buildResultTweetText(input))}`
}
