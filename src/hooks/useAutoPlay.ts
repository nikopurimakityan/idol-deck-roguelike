import { useEffect, useRef } from 'react'
import {
  decideNextAutoAction,
  type AutoPlaySetupPrefs,
} from '../logic/autoPlayStep.ts'
import type { RunAction, RunState } from '../logic/runReducer.ts'

export type AutoPlaySpeed = '1x' | '4x' | 'ultra'
export type AutoPlayScope = 'live' | 'full'

const DELAY_MS: Record<AutoPlaySpeed, number> = {
  '1x': 450,
  '4x': 100,
  ultra: 20,
}

export function autoPlayDelayMs(speed: AutoPlaySpeed): number {
  return DELAY_MS[speed]
}

interface UseAutoPlayOptions {
  enabled: boolean
  speed: AutoPlaySpeed
  scope: AutoPlayScope
  run: RunState
  dispatch: (action: RunAction) => void
  onStop?: () => void
  /** 連続オート中は result/title で止めず、セットアップも進める */
  batchActive?: boolean
  setupPrefs?: AutoPlaySetupPrefs | null
  /** dispatch 直前の観測（祝福選択の記録など） */
  onAutoAction?: (action: RunAction, state: RunState) => void
}

/**
 * DEVオートプレイ：autoPlayer の判断を実機 dispatch へ流し込む。
 * OFFで即停止。通常フルランは result/title で停止。連続時はバッチ側に委譲。
 */
export function useAutoPlay({
  enabled,
  speed,
  scope,
  run,
  dispatch,
  onStop,
  batchActive = false,
  setupPrefs = null,
  onAutoAction,
}: UseAutoPlayOptions): void {
  const busyRef = useRef(false)

  useEffect(() => {
    if (!enabled) {
      busyRef.current = false
      return
    }

    // 連続オートの区切りは useBatchAutoPlay が処理する
    if (batchActive && (run.screen === 'result' || run.screen === 'title')) {
      return
    }

    if (run.screen === 'result' || run.screen === 'title') {
      onStop?.()
      return
    }

    if (scope === 'live' && run.screen !== 'play' && !run.effect) {
      return
    }

    // 通常フルランはセットアップ手動。連続オート時のみ AI が進める
    if (
      !batchActive &&
      scope === 'full' &&
      (run.screen === 'school' || run.screen === 'unit')
    ) {
      return
    }

    const delay = DELAY_MS[speed]
    const timer = window.setTimeout(() => {
      if (busyRef.current) return
      const action = decideNextAutoAction(
        run,
        batchActive && setupPrefs ? { setup: setupPrefs } : {},
      )
      if (!action) return
      busyRef.current = true
      onAutoAction?.(action, run)
      dispatch(action)
      busyRef.current = false
    }, delay)

    return () => window.clearTimeout(timer)
  }, [
    enabled,
    speed,
    scope,
    run,
    dispatch,
    onStop,
    batchActive,
    setupPrefs,
    onAutoAction,
  ])
}
