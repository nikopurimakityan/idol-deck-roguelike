import { useEffect, useState } from 'react'
import { isStageFxEnabled, setStageFxEnabled } from '../logic/fxSettings.ts'
import {
  installAudioUnlockOnce,
  isSoundEnabled,
  playTap,
  setSoundEnabled,
  unlockAudio,
} from '../logic/soundEngine.ts'

/** 右上固定のサウンド／演出トグル */
export function SoundToggle() {
  const [enabled, setEnabled] = useState(isSoundEnabled)
  const [fxOn, setFxOn] = useState(isStageFxEnabled)

  useEffect(() => installAudioUnlockOnce(), [])

  return (
    <div className="fixed right-2 top-2 z-[60] flex items-center gap-1">
      <button
        type="button"
        aria-label={fxOn ? 'ステージ演出をオフ' : 'ステージ演出をオン'}
        aria-pressed={fxOn}
        title={fxOn ? '演出ON' : '演出OFF'}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/80 text-lg ring-1 ring-white/20 backdrop-blur touch-manipulation"
        onClick={() => {
          unlockAudio()
          const next = !fxOn
          setStageFxEnabled(next)
          setFxOn(next)
          playTap()
        }}
      >
        {fxOn ? '✨' : '💤'}
      </button>
      <button
        type="button"
        aria-label={enabled ? 'サウンドをオフ' : 'サウンドをオン'}
        aria-pressed={enabled}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/80 text-lg ring-1 ring-white/20 backdrop-blur touch-manipulation"
        onClick={() => {
          unlockAudio()
          const next = !enabled
          setSoundEnabled(next)
          setEnabled(next)
          if (next) playTap()
        }}
      >
        {enabled ? '🔊' : '🔇'}
      </button>
    </div>
  )
}
