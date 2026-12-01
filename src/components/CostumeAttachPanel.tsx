import { useMemo, useState } from 'react'
import {
  findCostumeById,
  type CostumeId,
  type CustomCostumeDefinition,
} from '../data/customCostumes.ts'
import { canWearCostume } from '../logic/costumeOps.ts'
import type { SkillCardInstance } from '../types/game.ts'
import { DeckCardPicker } from './DeckCardPicker.tsx'
import { SkillDetailModal } from './SkillDetailModal.tsx'

interface CostumeAttachPanelProps {
  costumes: readonly CostumeId[]
  deck: readonly SkillCardInstance[]
  confirmLabel: string
  onConfirm: (costumeId: CostumeId, instanceId: string) => void
  onSkip?: () => void
  skipLabel?: string
}

/** カスタム衣装3択 → デッキカード選択（上書き確認付き） */
export function CostumeAttachPanel({
  costumes,
  deck,
  confirmLabel,
  onConfirm,
  onSkip,
  skipLabel = 'スキップ',
}: CostumeAttachPanelProps) {
  const [selectedCostumeId, setSelectedCostumeId] = useState<CostumeId | null>(null)
  const [pendingCard, setPendingCard] = useState<SkillCardInstance | null>(null)
  const wearable = useMemo(() => deck.filter((card) => canWearCostume(card)), [deck])
  const selectedCostume: CustomCostumeDefinition | null = findCostumeById(selectedCostumeId)

  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-fuchsia-200">カスタム衣装（3択）</p>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        {costumes.map((id) => {
          const costume = findCostumeById(id)
          if (!costume) return null
          const selected = selectedCostumeId === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSelectedCostumeId(id)
                setPendingCard(null)
              }}
              className={[
                'rounded-xl px-2.5 py-2 text-left ring-1 transition',
                selected
                  ? 'bg-fuchsia-300 text-slate-950 ring-fuchsia-100'
                  : 'bg-slate-900 text-slate-100 ring-fuchsia-400/30',
              ].join(' ')}
            >
              <p className="text-xs font-black">
                {costume.badge} {costume.name}
              </p>
              <p className={['mt-0.5 text-[10px] leading-snug', selected ? 'text-slate-800' : 'text-slate-400'].join(' ')}>
                {costume.description}
              </p>
            </button>
          )
        })}
      </div>

      {selectedCostume && (
        <div className="space-y-2 rounded-xl bg-slate-950/60 p-2 ring-1 ring-white/10">
          <p className="text-xs font-bold text-fuchsia-100">
            「{selectedCostume.name}」を付けるカードを選んでください
          </p>
          <DeckCardPicker
            cards={wearable}
            mode="select"
            confirmLabel={confirmLabel}
            onConfirm={(instanceId) => {
              const card = wearable.find((entry) => entry.instanceId === instanceId)
              if (!card || !selectedCostumeId) return
              if (card.costumeId && card.costumeId !== selectedCostumeId) {
                setPendingCard(card)
                return
              }
              onConfirm(selectedCostumeId, instanceId)
            }}
          />
        </div>
      )}

      {onSkip && (
        <button
          type="button"
          className="min-h-10 w-full rounded-xl bg-slate-800 text-sm font-bold"
          onClick={onSkip}
        >
          {skipLabel}
        </button>
      )}

      {pendingCard && selectedCostume && selectedCostumeId && (
        <SkillDetailModal
          card={pendingCard}
          mode="view"
          confirmLabel="上書きして付ける"
          cancelLabel="戻る"
          onClose={() => setPendingCard(null)}
          onConfirm={() => {
            const instanceId = pendingCard.instanceId
            setPendingCard(null)
            onConfirm(selectedCostumeId, instanceId)
          }}
        />
      )}
    </div>
  )
}
