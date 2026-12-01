import { bosses } from '../data/bosses.ts'
import { pickSongTheme } from '../data/songThemes.ts'
import { resolveTourRankEffects } from '../data/tourRanks.ts'
import type { DungeonMap, MapEdge, MapNode, MapNodeType } from '../types/game.ts'
import { MAP_BLOCK_SIZE } from '../types/game.ts'
import { shuffle } from './deckManager.ts'
import { pickBossForFloor } from './routeManager.ts'

const NON_BOSS_TYPES: readonly MapNodeType[] = ['live', 'elite', 'event', 'shop', 'rest']

function nodeId(blockIndex: number, row: number, column: number): string {
  return `b${blockIndex}-r${row}-c${column}`
}

function absoluteFloor(blockIndex: number, row: number): number {
  return blockIndex * MAP_BLOCK_SIZE + row + 1
}

function isBossRow(row: number): boolean {
  return row === 2 || row === 5 || row === 8
}

function pickCount(row: number, random: () => number): number {
  if (row === 0) return 3
  if (isBossRow(row)) return 1
  return random() < 0.55 ? 4 : 3
}

/**
 * セグメント（ボス間）に shop/rest を最低1つずつ含めつつ、
 * live/event/elite を偏らせすぎないタイプ配列を作る。
 */
function assignTypesForRow(
  count: number,
  needs: { shop: boolean; rest: boolean },
  random: () => number,
  eliteWeightBonus = 0,
): MapNodeType[] {
  const types: MapNodeType[] = []
  if (needs.shop && count > 0) {
    types.push('shop')
    needs.shop = false
  }
  if (needs.rest && count > types.length) {
    types.push('rest')
    needs.rest = false
  }

  const weights: MapNodeType[] = [
    'live',
    'live',
    'live',
    'event',
    'event',
    'elite',
    'shop',
    'rest',
    ...Array.from({ length: Math.max(0, eliteWeightBonus) }, () => 'elite' as const),
  ]
  while (types.length < count) {
    const pool = shuffle([...weights], random)
    const next = pool[0] ?? 'live'
    // 同一行に shop/rest を増やしすぎない
    if ((next === 'shop' || next === 'rest') && types.filter((t) => t === next).length >= 1) {
      types.push(random() < 0.5 ? 'live' : 'event')
    } else {
      types.push(next)
    }
  }
  return shuffle(types, random)
}

function connectRows(
  fromNodes: MapNode[],
  toNodes: MapNode[],
  random: () => number,
): MapEdge[] {
  const edges: MapEdge[] = []
  const incoming = new Map<string, number>()
  for (const node of toNodes) incoming.set(node.id, 0)

  // 各 from から近い column の to へ 1〜2 本
  for (const from of fromNodes) {
    const sorted = [...toNodes].sort(
      (a, b) =>
        Math.abs(a.column - from.column) - Math.abs(b.column - from.column) ||
        a.column - b.column,
    )
    const linkCount = Math.min(toNodes.length, random() < 0.45 ? 2 : 1)
    const chosen = sorted.slice(0, linkCount)
    for (const to of chosen) {
      edges.push({ from: from.id, to: to.id })
      incoming.set(to.id, (incoming.get(to.id) ?? 0) + 1)
    }
  }

  // 到達不能な to を救済：最も近い from から接続
  for (const to of toNodes) {
    if ((incoming.get(to.id) ?? 0) > 0) continue
    const nearest = [...fromNodes].sort(
      (a, b) => Math.abs(a.column - to.column) - Math.abs(b.column - to.column),
    )[0]
    if (nearest) {
      edges.push({ from: nearest.id, to: to.id })
      incoming.set(to.id, 1)
    }
  }

  return edges
}

/**
 * 9階層ブロックのツリーマップを生成する。
 * ボス行（相対 3/6/9 = row 2/5/8）は1ノードで、直前行の全ノードが合流する。
 */
export function generateDungeonMap(
  blockIndex: number,
  random: () => number = Math.random,
  tourRank = 0,
): DungeonMap {
  const nodes: MapNode[] = []
  const edges: MapEdge[] = []
  const rows: MapNode[][] = []
  const eliteWeightBonus = resolveTourRankEffects(tourRank).eliteWeightBonus

  // セグメントごとに shop/rest を必ず入れる（行0-1 / 3-4 / 6-7）
  const segmentNeeds = [
    { shop: true, rest: true },
    { shop: true, rest: true },
    { shop: true, rest: true },
  ]

  for (let row = 0; row < MAP_BLOCK_SIZE; row += 1) {
    const floor = absoluteFloor(blockIndex, row)
    const count = pickCount(row, random)
    const rowNodes: MapNode[] = []

    if (isBossRow(row)) {
      const boss = pickBossForFloor(floor, random)
      rowNodes.push({
        id: nodeId(blockIndex, row, 0),
        floor,
        row,
        column: 0,
        type: 'boss',
        bossId: boss.id,
        songThemeId: pickSongTheme(random),
      })
    } else {
      const segmentIndex = row < 2 ? 0 : row < 5 ? 1 : 2
      const needs = segmentNeeds[segmentIndex]!
      // 行の前半で shop/rest を消化しきれない場合に備える
      const types =
        row === 0
          ? shuffle(
              (['live', 'live', 'event'] as MapNodeType[]).slice(0, count),
              random,
            )
          : assignTypesForRow(count, needs, random, eliteWeightBonus)

      for (let column = 0; column < count; column += 1) {
        const type = types[column] ?? 'live'
        rowNodes.push({
          id: nodeId(blockIndex, row, column),
          floor,
          row,
          column,
          type,
          ...(type === 'live' || type === 'elite'
            ? { songThemeId: pickSongTheme(random) }
            : {}),
        })
      }
    }

    nodes.push(...rowNodes)
    rows.push(rowNodes)

    if (row > 0) {
      const prev = rows[row - 1]!
      if (isBossRow(row)) {
        // 直前階層の全ノード → ボスへ合流
        for (const from of prev) {
          edges.push({ from: from.id, to: rowNodes[0]!.id })
        }
      } else if (isBossRow(row - 1)) {
        // ボスから次行へ：全ノードへ接続（分岐再開）
        for (const to of rowNodes) {
          edges.push({ from: prev[0]!.id, to: to.id })
        }
      } else {
        edges.push(...connectRows(prev, rowNodes, random))
      }
    }
  }

  // 未使用ボス定義がないかのガード
  if (bosses.length === 0) {
    throw new Error('ボス定義がありません')
  }

  const startIds = rows[0]?.map((node) => node.id) ?? []
  return {
    blockIndex,
    nodes,
    edges,
    currentNodeId: null,
    visitedNodeIds: [],
    availableNodeIds: startIds,
  }
}

export function findMapNode(map: DungeonMap, nodeId: string): MapNode | undefined {
  return map.nodes.find((node) => node.id === nodeId)
}

export function getOutgoing(map: DungeonMap, nodeId: string): string[] {
  return map.edges.filter((edge) => edge.from === nodeId).map((edge) => edge.to)
}

/** ノード完了後のマップ進行状態を返す */
export function progressMapAfterVisit(map: DungeonMap, nodeId: string): DungeonMap {
  const visited = map.visitedNodeIds.includes(nodeId)
    ? map.visitedNodeIds
    : [...map.visitedNodeIds, nodeId]
  const nextIds = getOutgoing(map, nodeId)
  return {
    ...map,
    currentNodeId: nodeId,
    visitedNodeIds: visited,
    availableNodeIds: nextIds,
  }
}

/** ブロック最終ボス後に次ブロックを生成し、開始ノードを選択可能にする */
export function advanceToNextBlock(
  map: DungeonMap,
  random: () => number = Math.random,
  tourRank = 0,
): DungeonMap {
  return generateDungeonMap(map.blockIndex + 1, random, tourRank)
}

export function isBlockFinalBoss(node: MapNode): boolean {
  return node.type === 'boss' && node.row === MAP_BLOCK_SIZE - 1
}

export function mapNodeLabel(type: MapNodeType): string {
  switch (type) {
    case 'live':
      return 'ライブ'
    case 'elite':
      return '強敵'
    case 'event':
      return 'イベント'
    case 'shop':
      return 'ショップ'
    case 'rest':
      return '部室'
    case 'boss':
      return 'ボス'
  }
}

export function mapNodeIcon(type: MapNodeType): string {
  switch (type) {
    case 'live':
      return '🎤'
    case 'elite':
      return '🔥'
    case 'event':
      return '❓'
    case 'shop':
      return '🛍️'
    case 'rest':
      return '🍵'
    case 'boss':
      return '👑'
  }
}

/** デバッグ／検証用：全ノードが開始から到達可能か */
export function assertMapReachable(map: DungeonMap): void {
  const start = map.nodes.filter((node) => node.row === 0)
  const seen = new Set<string>()
  const queue = start.map((node) => node.id)
  while (queue.length > 0) {
    const id = queue.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    for (const next of getOutgoing(map, id)) queue.push(next)
  }
  if (seen.size !== map.nodes.length) {
    throw new Error(`到達不能ノードがあります: ${seen.size}/${map.nodes.length}`)
  }
  // 未使用警告抑制
  void NON_BOSS_TYPES
}
