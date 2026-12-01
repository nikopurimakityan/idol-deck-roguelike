import { useMemo, useState } from 'react'
import { findBossById } from '../data/bosses.ts'
import { findItemById, findMemberById } from '../data/index.ts'
import { resolveStageSlotLimit } from '../logic/partyBalance.ts'
import { evaluateUnitPassives, getUnitStyleBonus } from '../logic/unitBuilder.ts'
import { findSongThemeById } from '../data/songThemes.ts'
import { mapNodeIcon, mapNodeLabel } from '../logic/mapGenerator.ts'
import type { ExplorationState, MapNode } from '../types/game.ts'
import { MAX_ITEM_SLOTS, MAP_BLOCK_SIZE } from '../types/game.ts'
import { DeckViewModal } from './DeckViewModal.tsx'
import { MemberDetailPanel } from './MemberDetailPanel.tsx'
import { PartySizeBadges } from './PartySizeBadges.tsx'
import { SynergyPassiveList } from './SynergyPassiveList.tsx'
import { formatMemberGrade, tagLabel, unitLabel } from './tagLabels.ts'

interface MapViewProps {
  state: ExplorationState
  rosterOpen: boolean
  readOnly?: boolean
  onSelectNode: (nodeId: string) => void
  onToggleRoster: () => void
  onRosterToggle: (memberId: string) => void
  onRosterCenter: (memberId: string) => void
  onClosePeek?: () => void
}

const ROW_H = 88
const NODE_R = 22
const PAD_X = 28
const PAD_Y = 36

function nodeX(column: number, count: number, width: number): number {
  if (count <= 1) return width / 2
  const usable = width - PAD_X * 2
  return PAD_X + (usable * column) / (count - 1)
}

function nodeY(row: number, totalRows: number): number {
  // 下が B1F（row0）、上が最終行
  return PAD_Y + (totalRows - 1 - row) * ROW_H
}

/** Slay the Spire 風ツリーマップ */
export function MapView({
  state,
  rosterOpen,
  readOnly = false,
  onSelectNode,
  onToggleRoster,
  onRosterToggle,
  onRosterCenter,
  onClosePeek,
}: MapViewProps) {
  const map = state.dungeonMap
  const [deckOpen, setDeckOpen] = useState(false)
  const [bossPreview, setBossPreview] = useState<MapNode | null>(null)
  const [inspectMemberId, setInspectMemberId] = useState<string | null>(null)
  const width = 340
  const height = PAD_Y * 2 + (MAP_BLOCK_SIZE - 1) * ROW_H

  const nodesByRow = useMemo(() => {
    const rows: MapNode[][] = Array.from({ length: MAP_BLOCK_SIZE }, () => [])
    if (!map) return rows
    for (const node of map.nodes) {
      rows[node.row]?.push(node)
    }
    for (const row of rows) row.sort((a, b) => a.column - b.column)
    return rows
  }, [map])

  const positions = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>()
    if (!map) return pos
    for (let row = 0; row < MAP_BLOCK_SIZE; row += 1) {
      const rowNodes = nodesByRow[row] ?? []
      for (const node of rowNodes) {
        pos.set(node.id, {
          x: nodeX(node.column, rowNodes.length, width),
          y: nodeY(row, MAP_BLOCK_SIZE),
        })
      }
    }
    return pos
  }, [map, nodesByRow])

  if (!map) {
    return (
      <section className="p-4">
        <p className="text-sm text-rose-300">マップデータがありません</p>
      </section>
    )
  }

  const available = new Set(map.availableNodeIds)
  const visited = new Set(map.visitedNodeIds)
  const style = getUnitStyleBonus(state.activeMemberIds.length)
  const passives = evaluateUnitPassives(state.unit)
  const slotLimit = resolveStageSlotLimit(state)
  const stageFull = state.activeMemberIds.length >= slotLimit

  return (
    <section className="relative flex min-h-svh flex-col pb-8">
      <header className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2 pr-12">
          <div>
            <p className="text-xs text-slate-400">
              BLOCK {map.blockIndex + 1} · B{map.blockIndex * MAP_BLOCK_SIZE + 1}F〜B
              {(map.blockIndex + 1) * MAP_BLOCK_SIZE}F
            </p>
            <h1 className="text-2xl font-black">{readOnly ? 'マップ確認' : 'ダンジョンマップ'}</h1>
          </div>
          {readOnly && onClosePeek && (
            <button
              type="button"
              className="min-h-10 rounded-xl bg-slate-800 px-3 text-sm font-bold"
              onClick={onClosePeek}
            >
              閉じる
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <Stat label="スタミナ" value={`${state.stamina}/${state.maxStamina}`} />
          <Stat label="メンタル" value={`${state.mental}/${state.maxMental}`} />
          <Stat label="トキメキ" value={`${state.tokimeki}`} />
        </div>

        <div className="flex gap-1.5">
          {Array.from({ length: MAX_ITEM_SLOTS }, (_, index) => {
            const item = state.items[index] ? findItemById(state.items[index]!) : null
            return (
              <div
                key={`map-item-${index}`}
                className="min-h-9 flex-1 rounded-lg bg-slate-900 px-1 py-1 text-center text-[10px] font-bold text-sky-100 ring-1 ring-white/10"
              >
                {item?.name ?? '―'}
              </div>
            )
          })}
        </div>

        {!readOnly && (
          <div className="flex gap-2">
            <button
              type="button"
              className="min-h-11 flex-1 rounded-xl bg-amber-300/90 text-sm font-black text-slate-950"
              onClick={onToggleRoster}
            >
              編成（控室）
            </button>
            <button
              type="button"
              className="min-h-11 flex-1 rounded-xl bg-slate-800 text-sm font-bold"
              onClick={() => setDeckOpen(true)}
            >
              デッキ・レリック
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto w-full max-w-[360px] overflow-x-hidden px-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="mx-auto block w-full"
          role="img"
          aria-label="ダンジョンマップ"
        >
          {map.edges.map((edge) => {
            const from = positions.get(edge.from)
            const to = positions.get(edge.to)
            if (!from || !to) return null
            const pathVisited = visited.has(edge.from) && visited.has(edge.to)
            const pathActive =
              map.currentNodeId === edge.from ||
              (visited.has(edge.from) && available.has(edge.to))
            const dimmed = !pathVisited && !pathActive && visited.size > 0
            return (
              <line
                key={`${edge.from}->${edge.to}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={pathVisited ? '#fbbf24' : pathActive ? '#94a3b8' : '#334155'}
                strokeWidth={pathVisited ? 3 : 2}
                strokeOpacity={dimmed ? 0.25 : 0.9}
              />
            )
          })}

          {map.nodes.map((node) => {
            const pos = positions.get(node.id)
            if (!pos) return null
            const isAvailable = available.has(node.id)
            const isVisited = visited.has(node.id)
            const isCurrent = map.currentNodeId === node.id
            const unreachable =
              !isAvailable && !isVisited && visited.size > 0 && map.currentNodeId !== null
            const future = !isAvailable && !isVisited && !unreachable

            return (
              <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`}>
                {isAvailable && !readOnly && (
                  <circle r={NODE_R + 6} fill="none" stroke="#fbbf24" strokeWidth={2} opacity={0.85}>
                    <animate
                      attributeName="r"
                      values={`${NODE_R + 4};${NODE_R + 8};${NODE_R + 4}`}
                      dur="1.6s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                <circle
                  r={NODE_R}
                  fill={nodeFill(node, isCurrent, isAvailable, isVisited)}
                  stroke={isAvailable ? '#fde68a' : isVisited ? '#fbbf24' : '#64748b'}
                  strokeWidth={isAvailable || isCurrent ? 3 : 1.5}
                  opacity={unreachable ? 0.28 : future ? 0.55 : 1}
                  className={isAvailable && !readOnly ? 'cursor-pointer' : ''}
                  onClick={() => {
                    if (node.type === 'boss') {
                      setBossPreview(node)
                      return
                    }
                    if (!readOnly && isAvailable) onSelectNode(node.id)
                  }}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="14"
                  className="pointer-events-none select-none"
                >
                  {mapNodeIcon(node.type)}
                </text>
                <text
                  y={NODE_R + 12}
                  textAnchor="middle"
                  fontSize="9"
                  fill={unreachable ? '#64748b' : '#e2e8f0'}
                  className="pointer-events-none select-none"
                >
                  {mapNodeLabel(node.type)}
                </text>
                {node.type === 'boss' && (
                  <text
                    y={NODE_R + 22}
                    textAnchor="middle"
                    fontSize="8"
                    fill="#fda4af"
                    className="pointer-events-none select-none"
                  >
                    予習
                  </text>
                )}
                {node.songThemeId && (
                  <title>{findSongThemeById(node.songThemeId)?.description ?? ''}</title>
                )}
                {node.songThemeId && (
                  <text
                    y={node.type === 'boss' ? NODE_R + 31 : NODE_R + 22}
                    textAnchor="middle"
                    fontSize="7"
                    fill="#c4b5fd"
                    className="pointer-events-none select-none"
                  >
                    {findSongThemeById(node.songThemeId)?.badge ?? '♪'}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
        <p className="mt-1 text-center text-[11px] text-slate-500">
          下（開始）から上へ進む · 光るマスをタップ
        </p>
      </div>

      {rosterOpen && !readOnly && (
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[70vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-slate-950 p-3 ring-1 ring-white/15">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-amber-200">{style.label}</p>
              <p className="text-[11px] text-slate-400">{style.description}</p>
              <div className="mt-1">
                <PartySizeBadges
                  unitSize={state.activeMemberIds.length}
                  stageSlotLimit={state.stageSlotLimit}
                />
              </div>
              {stageFull && (
                <p className="mt-1 text-[11px] text-rose-200">
                  ショップでステージ拡張が必要です
                </p>
              )}
            </div>
            <button
              type="button"
              className="rounded-xl bg-slate-800 px-3 py-2 text-sm font-bold"
              onClick={onToggleRoster}
            >
              閉じる
            </button>
          </div>
          <SynergyPassiveList passives={passives} compact />
          {inspectMemberId && findMemberById(inspectMemberId) && (
            <MemberDetailPanel member={findMemberById(inspectMemberId)!} compact />
          )}
          <div className="grid grid-cols-3 gap-2">
            {state.ownedMembers.map((owned) => {
              const member = findMemberById(owned.memberId)
              if (!member) return null
              const active = state.activeMemberIds.includes(owned.memberId)
              const isCenter = state.centerMemberId === owned.memberId
              const gradeLabel = formatMemberGrade(member)
              const blocked = !active && stageFull
              return (
                <div
                  key={owned.memberId}
                  className={[
                    'rounded-xl p-2 ring-1',
                    active
                      ? 'bg-slate-900 ring-amber-300/70'
                      : 'bg-slate-950/60 opacity-70 ring-white/10',
                  ].join(' ')}
                >
                  <button
                    type="button"
                    className="mb-1 flex aspect-square w-full items-center justify-center rounded-lg text-lg font-black text-slate-950"
                    style={{ backgroundColor: member.color }}
                    onClick={() => setInspectMemberId(owned.memberId)}
                  >
                    {member.name.slice(0, 1)}
                  </button>
                  <p className="truncate text-[10px] font-bold">{member.name}</p>
                  <p className="text-[10px] text-amber-200">
                    {owned.awakeningLv > 0 ? `★${owned.awakeningLv}` : '未覚醒'}
                    {isCenter ? ' / CENTER' : ''}
                  </p>
                  <p className="text-[9px] text-slate-400">
                    {tagLabel(member.group)}
                    {member.unit ? ` / ${unitLabel(member.unit)}` : ''}
                    {gradeLabel ? ` / ${gradeLabel}` : ''}
                  </p>
                  <button
                    type="button"
                    className="mt-1 w-full rounded bg-slate-800 py-1 text-[10px] font-bold disabled:opacity-40"
                    disabled={blocked}
                    onClick={() => onRosterToggle(owned.memberId)}
                  >
                    {active ? '控室へ' : blocked ? '枠不足' : 'ステージへ'}
                  </button>
                  {active && !isCenter && (
                    <button
                      type="button"
                      className="mt-1 w-full rounded bg-amber-300/20 py-1 text-[10px] font-bold text-amber-200"
                      onClick={() => onRosterCenter(owned.memberId)}
                    >
                      CENTER
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {bossPreview && (
        <BossPreviewModal
          node={bossPreview}
          canEnter={!readOnly && available.has(bossPreview.id)}
          onEnter={() => {
            const id = bossPreview.id
            setBossPreview(null)
            if (!readOnly) onSelectNode(id)
          }}
          onClose={() => setBossPreview(null)}
        />
      )}

      {deckOpen && <DeckViewModal state={state} onClose={() => setDeckOpen(false)} />}
    </section>
  )
}

function nodeFill(
  node: MapNode,
  isCurrent: boolean,
  isAvailable: boolean,
  isVisited: boolean,
): string {
  if (isCurrent) return '#b45309'
  if (isAvailable) return '#0f172a'
  if (isVisited) return '#334155'
  if (node.type === 'boss') return '#4c0519'
  if (node.type === 'elite') return '#7c2d12'
  if (node.type === 'shop') return '#164e63'
  if (node.type === 'rest') return '#14532d'
  return '#1e293b'
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-900 px-2 py-1.5 ring-1 ring-white/10">
      <p className="text-[10px] text-slate-400">{label}</p>
      <p className="font-black">{value}</p>
    </div>
  )
}

function BossPreviewModal({
  node,
  canEnter,
  onEnter,
  onClose,
}: {
  node: MapNode
  canEnter: boolean
  onEnter: () => void
  onClose: () => void
}) {
  const boss = node.bossId ? findBossById(node.bossId) : undefined
  const songTheme = findSongThemeById(node.songThemeId)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-3 sm:items-center">
      <div className="w-full max-w-sm rounded-2xl bg-slate-950 p-4 ring-1 ring-rose-400/40">
        <p className="text-xs font-bold text-rose-300">BOSS PREVIEW · B{node.floor}F</p>
        <h2 className="mt-1 text-xl font-black text-rose-100">{boss?.name ?? '不明なボス'}</h2>
        <p className="mt-2 text-sm text-slate-300">{boss?.description ?? '詳細不明'}</p>
        {songTheme && (
          <p
            className="mt-2 rounded-lg bg-violet-950/70 px-2 py-1.5 text-xs font-bold text-violet-100 ring-1 ring-violet-400/30"
            title={songTheme.description}
          >
            {songTheme.badge} {songTheme.name}
            <span className="mt-0.5 block font-normal text-violet-200/90">
              {songTheme.description}
            </span>
          </p>
        )}
        {boss && boss.effects.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-slate-400">
            {boss.effects.map((effect, index) => (
              <li key={`${effect.type}-${index}`}>
                · {effect.type}
                {effect.tag ? `(${effect.tag})` : ''} {effect.value}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl bg-slate-800 font-bold"
            onClick={onClose}
          >
            閉じる
          </button>
          {canEnter && (
            <button
              type="button"
              className="min-h-11 flex-1 rounded-xl bg-rose-500 font-black text-white"
              onClick={onEnter}
            >
              挑戦する
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
