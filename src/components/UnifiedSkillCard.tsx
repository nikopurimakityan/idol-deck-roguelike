import { findCostumeById, type CostumeId } from '../data/customCostumes.ts'
import { displayCardName, resolveSkillRuntime } from '../logic/effectHelpers.ts'
import type { SkillCardDefinition, SkillCardInstance } from '../types/game.ts'
import { tagLabel } from './tagLabels.ts'

type UnifiedCard = SkillCardDefinition | SkillCardInstance

interface UnifiedSkillCardProps {
  card: UnifiedCard
  variant?: 'full' | 'hand' | 'pick'
  disabled?: boolean
  dimmed?: boolean
  highlight?: boolean
  selected?: boolean
  displayCost?: number
  costDiscounted?: boolean
  onClick?: () => void
  className?: string
}

export const CATEGORY_LABEL: Record<SkillCardDefinition['category'], string> = {
  appeal: 'アピール',
  voltage: 'Volt',
  focus: '輝き',
  support: 'サポート',
  curse: 'お邪魔',
  anthem: 'アンセム',
}

export const CATEGORY_GRADIENT: Record<SkillCardDefinition['category'], string> = {
  appeal: 'from-rose-500 via-orange-400 to-amber-300',
  support: 'from-emerald-500 via-green-400 to-lime-300',
  voltage: 'from-amber-400 via-orange-400 to-orange-300',
  focus: 'from-cyan-400 via-sky-400 to-blue-400',
  anthem: 'from-violet-500 via-fuchsia-500 to-purple-500',
  curse: 'from-slate-700 via-slate-800 to-purple-950',
}

function asInstance(card: UnifiedCard): { definition: SkillCardDefinition; upgraded?: boolean } {
  if ('definition' in card) return card
  return { definition: card, upgraded: false }
}

export function buildSkillSummaryLines(
  definition: SkillCardDefinition,
  upgraded?: boolean,
  limit = 6,
  compact = false,
): string[] {
  const runtime = resolveSkillRuntime(definition, upgraded)
  const lines: string[] = []
  if (runtime.baseScore) {
    lines.push(compact ? `基${runtime.baseScore}` : `基礎${runtime.baseScore}`)
  }
  if (runtime.voltageGain) {
    lines.push(compact ? `Volt+${runtime.voltageGain}` : `Volt+${runtime.voltageGain}`)
  }
  if (runtime.focusGain) {
    lines.push(compact ? `輝+${runtime.focusGain}` : `輝き+${runtime.focusGain}`)
  }
  if (runtime.drawCount) {
    lines.push(compact ? `ドロ+${runtime.drawCount}` : `ドロ+${runtime.drawCount}`)
  }
  if (runtime.apGain) {
    lines.push(compact ? `AP+${runtime.apGain}` : `AP+${runtime.apGain}`)
  }
  if (runtime.mentalGain) {
    lines.push(compact ? `メン+${runtime.mentalGain}` : `メン+${runtime.mentalGain}`)
  }
  if (runtime.staminaCost) {
    lines.push(compact ? `スタ-${runtime.staminaCost}` : `スタ-${runtime.staminaCost}`)
  }
  if (runtime.mentalBarrier) {
    lines.push(compact ? `バリア+${runtime.mentalBarrier}` : `バリア+${runtime.mentalBarrier}`)
  }
  if (runtime.changePart) {
    lines.push(compact ? 'パート' : `パート ${runtime.changePart}`)
  }
  if (runtime.stageMode) {
    const mode =
      runtime.stageMode === 'high_tension'
        ? compact
          ? 'ハイテン'
          : 'ハイテンション'
        : runtime.stageMode === 'cool'
          ? 'クール'
          : 'モード切替'
    lines.push(mode)
  }
  if (runtime.imitation) lines.push(compact ? 'イミテ' : 'イミテーション')
  if (runtime.belief) lines.push(compact ? 'ビリーフ' : 'ビリーフ')
  if (runtime.spawnTokens.length > 0) {
    const total = runtime.spawnTokens.reduce((sum, item) => sum + item.count, 0)
    lines.push(compact ? `TK×${total}` : `トークン×${total}`)
  }
  if (runtime.exhaustSelf) lines.push(compact ? '使い切' : '使い切り')
  return lines.slice(0, limit)
}

export function buildSkillKeywords(
  definition: SkillCardDefinition,
  upgraded?: boolean,
  costumeId?: CostumeId | null,
): string[] {
  const runtime = resolveSkillRuntime(definition, upgraded)
  const costume = findCostumeById(costumeId)
  const tags: string[] = []
  if (costume) tags.push(costume.badge)
  if (definition.standby || costumeId === 'standby') tags.push('スタンバイ')
  if (definition.opening || costumeId === 'opening') tags.push('オープニング')
  if (definition.category === 'anthem') tags.push('アンセム')
  if (runtime.imitation) tags.push('イミテーション')
  if (runtime.belief) tags.push('ビリーフ')
  if (definition.isToken) tags.push('TOKEN')
  if (runtime.exhaustSelf || definition.exhaust || costumeId === 'quick') tags.push('使い切り')
  if (definition.isCurse) tags.push('お邪魔')
  return tags
}

export function buildSkillKeywordNotes(
  definition: SkillCardDefinition,
  upgraded?: boolean,
  costumeId?: CostumeId | null,
): string[] {
  const runtime = resolveSkillRuntime(definition, upgraded)
  const costume = findCostumeById(costumeId)
  const notes: string[] = []
  if (costume) notes.push(`${costume.name}: ${costume.description}`)
  if (definition.standby || costumeId === 'standby') {
    notes.push('スタンバイ: ターン終了時も手札に残ります。')
  }
  if (definition.opening || costumeId === 'opening') {
    notes.push('オープニング: 1ターン目の初手に優先して入ります。')
  }
  if (definition.category === 'anthem') notes.push('アンセム: 使用後、永続的な歌唱効果が残ります。')
  if (runtime.imitation) {
    notes.push('イミテーション: アピールスコアを吸収し、条件でまとめて放出します。')
  }
  if (runtime.belief) {
    notes.push('ビリーフ: このターンのスタミナ／メンタル減少を無効化します。')
  }
  if (definition.isToken) notes.push('TOKEN: ライブ中のみ生成される一時カードです。')
  if (runtime.exhaustSelf || definition.exhaust || costumeId === 'quick') {
    notes.push('使い切り: 使用後は捨て札ではなく除外へ送られます。')
  }
  return notes
}

function HandCardBody({
  definition,
  upgraded,
  shownCost,
  costDiscounted,
  selected,
  summaryLines,
}: {
  definition: SkillCardDefinition
  upgraded?: boolean
  shownCost: number
  costDiscounted: boolean
  selected: boolean
  summaryLines: string[]
}) {
  return (
    <>
      <div className="relative flex items-start justify-between gap-0.5">
        <span
          className={[
            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ring-1',
            costDiscounted
              ? 'bg-emerald-300 text-slate-950 ring-emerald-100'
              : 'bg-slate-950/85 text-white ring-white/20',
          ].join(' ')}
        >
          {shownCost}
        </span>
        <span className="max-w-[2.4rem] truncate rounded bg-black/35 px-1 py-0.5 text-[8px] font-black text-white">
          {tagLabel(definition.attribute)}
        </span>
      </div>

      <p className="relative mt-1 line-clamp-2 break-words text-[10px] font-bold leading-tight text-white drop-shadow sm:text-[11px]">
        {displayCardName(definition, upgraded)}
      </p>

      <p className="relative mt-auto overflow-hidden text-[9px] font-semibold leading-tight text-white/95 sm:text-[10px]">
        {summaryLines.slice(0, 2).join(' / ') || '効果なし'}
      </p>

      {selected && (
        <p className="relative mt-0.5 text-center text-[8px] font-black tracking-[0.18em] text-amber-100">
          SELECT
        </p>
      )}
    </>
  )
}

function PickCardBody({
  definition,
  upgraded,
  shownCost,
  costDiscounted,
  keywords,
  summaryLines,
  rarity,
}: {
  definition: SkillCardDefinition
  upgraded?: boolean
  shownCost: number
  costDiscounted: boolean
  keywords: string[]
  summaryLines: string[]
  rarity: string
}) {
  return (
    <>
      <div className="relative flex items-start justify-between gap-1">
        <span
          className={[
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ring-1',
            costDiscounted
              ? 'bg-emerald-300 text-slate-950 ring-emerald-100'
              : 'bg-slate-950/85 text-white ring-white/20',
          ].join(' ')}
        >
          {shownCost}
        </span>
        <div className="flex min-w-0 flex-wrap justify-end gap-0.5">
          <span className="rounded bg-black/30 px-1 py-0.5 text-[8px] font-black text-white/95">
            {CATEGORY_LABEL[definition.category]}
          </span>
          <span className="rounded bg-black/30 px-1 py-0.5 text-[8px] font-black text-white/95">
            {rarity}
          </span>
        </div>
      </div>

      {keywords.length > 0 && (
        <div className="relative mt-1 flex flex-wrap gap-0.5">
          {keywords.slice(0, 2).map((keyword) => (
            <span
              key={keyword}
              className="rounded bg-white/22 px-1 py-0.5 text-[8px] font-black text-white"
            >
              {keyword}
            </span>
          ))}
        </div>
      )}

      <p className="relative mt-1 line-clamp-2 text-[11px] font-black leading-tight text-white drop-shadow">
        {displayCardName(definition, upgraded)}
      </p>
      <p className="relative mt-0.5 text-[9px] font-bold text-white/90">
        {tagLabel(definition.attribute)}
        {summaryLines.length > 0 ? ` · ${summaryLines.slice(0, 2).join(' / ')}` : ''}
      </p>
      <p className="relative mt-1 line-clamp-2 text-[9px] leading-snug text-white/90">
        {definition.description}
      </p>
    </>
  )
}

function FullCardBody({
  definition,
  upgraded,
  shownCost,
  costDiscounted,
  keywords,
  summaryLines,
  rarity,
}: {
  definition: SkillCardDefinition
  upgraded?: boolean
  shownCost: number
  costDiscounted: boolean
  keywords: string[]
  summaryLines: string[]
  rarity: string
}) {
  return (
    <>
      <div className="relative flex items-start justify-between gap-2">
        <span
          className={[
            'flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-2 text-sm font-black ring-1',
            costDiscounted
              ? 'bg-emerald-300 text-slate-950 ring-emerald-100'
              : 'bg-slate-950/85 text-white ring-white/20',
          ].join(' ')}
        >
          {shownCost}
        </span>
        <div className="flex min-w-0 flex-wrap justify-end gap-1">
          <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-black text-white/95">
            {CATEGORY_LABEL[definition.category]}
          </span>
          <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-black text-white/95">
            {rarity}
          </span>
        </div>
      </div>

      <div className="relative mt-2 flex min-h-0 flex-1 flex-col">
        {keywords.length > 0 && (
          <div className="mb-1.5 flex flex-wrap gap-1">
            {keywords.map((keyword) => (
              <span
                key={keyword}
                className="rounded-full bg-white/22 px-1.5 py-0.5 text-[10px] font-black text-white"
              >
                {keyword}
              </span>
            ))}
          </div>
        )}

        <p className="text-base font-black leading-tight text-white drop-shadow">
          {displayCardName(definition, upgraded)}
        </p>
        <p className="mt-1 text-xs font-bold text-white/90">
          {tagLabel(definition.attribute)} · {summaryLines.join(' / ') || '効果なし'}
        </p>

        <div className="mt-2 min-h-0 flex-1 rounded-xl bg-black/12 px-2 py-1.5">
          <div className="max-h-full overflow-y-auto pr-1 text-[11px] leading-relaxed text-white/95">
            <p>{definition.description}</p>
          </div>
        </div>
      </div>
    </>
  )
}

export function UnifiedSkillCard({
  card,
  variant = 'full',
  disabled = false,
  dimmed = false,
  highlight = false,
  selected = false,
  displayCost,
  costDiscounted = false,
  onClick,
  className = '',
}: UnifiedSkillCardProps) {
  const { definition, upgraded } = asInstance(card)
  const costumeId = 'definition' in card ? card.costumeId : undefined
  const costume = findCostumeById(costumeId)
  const runtime = resolveSkillRuntime(definition, upgraded)
  const quickCut = costumeId === 'quick' ? 1 : 0
  const shownCost = displayCost ?? Math.max(0, runtime.cost - quickCut)
  const keywords = buildSkillKeywords(definition, upgraded, costumeId)
  const summaryLines = buildSkillSummaryLines(
    definition,
    upgraded,
    variant === 'hand' || variant === 'pick' ? 3 : 8,
    variant === 'hand' || variant === 'pick',
  )
  const rarity = definition.rarity ?? 'N'
  const accent = upgraded ? '#34d399' : (definition.color ?? '#ffffff')
  const baseClass =
    variant === 'hand'
      ? 'h-[104px] w-[68px] rounded-xl p-1.5 sm:h-[116px] sm:w-[82px] sm:p-2'
      : variant === 'pick'
        ? 'h-full min-h-[10.75rem] w-full rounded-xl p-2'
        : 'h-[15.5rem] w-full rounded-2xl p-3'

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={[
        'relative flex flex-col overflow-hidden text-left shadow-[0_10px_28px_rgba(15,23,42,0.28)] transition',
        'bg-gradient-to-br text-white ring-1 ring-white/20',
        CATEGORY_GRADIENT[definition.category],
        baseClass,
        className,
        selected || highlight ? 'z-[2] -translate-y-0.5 scale-[1.02] ring-2 ring-amber-200' : '',
        dimmed || disabled ? 'opacity-55' : 'hover:brightness-105',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
      ].join(' ')}
      style={{
        boxShadow: `0 10px 22px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.32), inset 3px 0 0 ${definition.memberId ? accent : 'transparent'}`,
      }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.18),transparent_30%)]" />
      {costume && (
        <span className="absolute right-1 top-1 z-[3] rounded bg-fuchsia-300/95 px-1 py-0.5 text-[8px] font-black text-slate-950 shadow-[0_0_8px_rgba(240,171,252,0.8)]">
          {costume.badge}
        </span>
      )}
      {variant === 'hand' ? (
        <HandCardBody
          definition={definition}
          upgraded={upgraded}
          shownCost={shownCost}
          costDiscounted={costDiscounted || quickCut > 0}
          selected={selected}
          summaryLines={summaryLines}
        />
      ) : variant === 'pick' ? (
        <PickCardBody
          definition={definition}
          upgraded={upgraded}
          shownCost={shownCost}
          costDiscounted={costDiscounted}
          keywords={keywords}
          summaryLines={summaryLines}
          rarity={rarity}
        />
      ) : (
        <FullCardBody
          definition={definition}
          upgraded={upgraded}
          shownCost={shownCost}
          costDiscounted={costDiscounted}
          keywords={keywords}
          summaryLines={summaryLines}
          rarity={rarity}
        />
      )}
    </button>
  )
}
