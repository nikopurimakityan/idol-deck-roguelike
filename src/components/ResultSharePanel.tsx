import { useEffect, useMemo, useState } from 'react'
import { SCHOOLS } from '../data/schools.ts'
import {
  buildResultShareUrl,
  downloadResultCard,
  generateResultCard,
  type ResultCardInput,
} from '../logic/resultCardGenerator.ts'
import { playTap, unlockAudio } from '../logic/soundEngine.ts'
import type { ExplorationState } from '../types/game.ts'

interface ResultSharePanelProps {
  exploration: ExplorationState
  runScore: number
  isClear: boolean
}

function schoolLabel(exploration: ExplorationState): string {
  const found = SCHOOLS.find((school) => school.id === exploration.selectedSchool)
  if (found) return found.shortLabel
  if (exploration.selectedSchool === 'allstar') return 'オールスター'
  return exploration.selectedSchool || 'フリー'
}

/** リザルト画像プレビュー＆保存／Xシェア */
export function ResultSharePanel({ exploration, runScore, isClear }: ResultSharePanelProps) {
  const input: ResultCardInput = useMemo(
    () => ({
      exploration,
      runScore,
      isClear,
      schoolLabel: schoolLabel(exploration),
    }),
    [exploration, runScore, isClear],
  )
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const next = generateResultCard(input)
    setCanvas(next)
    setPreviewUrl(next.toDataURL('image/png'))
  }, [input])

  return (
    <div className="space-y-2 rounded-2xl bg-slate-950/70 p-3 ring-1 ring-white/10">
      <p className="text-xs font-bold text-amber-200">ライブレポート</p>
      {previewUrl && (
        <img
          src={previewUrl}
          alt="リザルトカード"
          className="w-full rounded-xl ring-1 ring-white/10"
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="min-h-11 rounded-xl bg-slate-100 text-sm font-black text-slate-950"
          onClick={() => {
            if (!canvas) return
            unlockAudio()
            playTap()
            downloadResultCard(canvas)
          }}
        >
          リザルト画像を保存
        </button>
        <a
          className="flex min-h-11 items-center justify-center rounded-xl bg-sky-500 text-sm font-black text-white"
          href={buildResultShareUrl(input)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            unlockAudio()
            playTap()
          }}
        >
          Xでシェア
        </a>
      </div>
      <p className="text-[10px] text-slate-400">
        Xでは「画像を添付して投稿しよう！」の案内付きテキストが開きます。
      </p>
    </div>
  )
}
