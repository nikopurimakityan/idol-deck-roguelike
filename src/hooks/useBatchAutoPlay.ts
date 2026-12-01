import { useCallback, useEffect, useRef } from 'react'
import {
  pickEqualSchoolIncludingAllstar,
  type SchoolId,
} from '../data/schools.ts'
import {
  buildBatchRunLogEntry,
  type BatchEndReason,
  type BatchRunLogEntry,
} from '../logic/batchAutoPlayLog.ts'
import type { RunAction, RunState } from '../logic/runReducer.ts'
import {
  createEmptyRunTrackMeta,
  detectBatchRunAbort,
  flushLiveStatsIfPlaying,
  noteBatchAutoAction,
  observeBatchRunTransition,
  toBatchMetaSnapshot,
  type RunTrackMeta,
} from './batchRunTracker.ts'

/** 連続オートの学校指定（固定 or 全校均等ランダム） */
export type BatchSchoolChoice = SchoolId | 'random_all'

export interface BatchAutoPlayConfig {
  active: boolean
  total: number
  done: number
  clears: number
  fails: number
  defeatScore: number
  defeatStamina: number
  defeatMental: number
  partySize: 1 | 2 | 3 | 4
  tourRank: number
  /** UI上の学校指定 */
  schoolChoice: BatchSchoolChoice
  /** 今ラン／次ランの具体的な学校ID（セットアップ用） */
  schoolId: SchoolId
  logs: BatchRunLogEntry[]
  endReason: BatchEndReason
  abortedByLoop: number
  abortedByError: number
}

export const EMPTY_BATCH: BatchAutoPlayConfig = {
  active: false,
  total: 0,
  done: 0,
  clears: 0,
  fails: 0,
  defeatScore: 0,
  defeatStamina: 0,
  defeatMental: 0,
  partySize: 3,
  tourRank: 0,
  schoolChoice: 'group_muse',
  schoolId: 'group_muse',
  logs: [],
  endReason: 'idle',
  abortedByLoop: 0,
  abortedByError: 0,
}

export function resolveBatchSchoolId(choice: BatchSchoolChoice): SchoolId {
  if (choice === 'random_all') return pickEqualSchoolIncludingAllstar()
  return choice
}

interface UseBatchAutoPlayOptions {
  batch: BatchAutoPlayConfig
  setBatch: (updater: (prev: BatchAutoPlayConfig) => BatchAutoPlayConfig) => void
  run: RunState
  dispatch: (action: RunAction) => void
  speedDelayMs: number
  onFinished: () => void
}

/**
 * 回数指定の連続フルラン＋診断メタ収集。
 * 戻り値の onAutoAction を useAutoPlay に渡して祝福選択などを記録する。
 */
export function useBatchAutoPlay({
  batch,
  setBatch,
  run,
  dispatch,
  speedDelayMs,
  onFinished,
}: UseBatchAutoPlayOptions): {
  onAutoAction: (action: RunAction, state: RunState) => void
} {
  const handledResultRef = useRef(false)
  const finishingRef = useRef(false)
  const abortingRef = useRef(false)
  const prevRunRef = useRef<RunState | null>(null)
  const metaRef = useRef<RunTrackMeta>(createEmptyRunTrackMeta())

  const onAutoAction = useCallback((action: RunAction, state: RunState) => {
    noteBatchAutoAction(metaRef.current, action, state)
    if (action.type === 'pick-start-blessing' && state.blessingSession) {
      const blessing = state.blessingSession.options.find(
        (item) => item.id === action.blessingId,
      )
      metaRef.current.blessingName = blessing?.name ?? action.blessingId
    }
  }, [])

  useEffect(() => {
    if (!batch.active) {
      prevRunRef.current = run
      abortingRef.current = false
      return
    }

    const meta = metaRef.current
    observeBatchRunTransition(meta, prevRunRef.current, run)

    const abortReason = detectBatchRunAbort(meta)
    if (
      !abortingRef.current &&
      abortReason &&
      run.screen !== 'result' &&
      run.screen !== 'title'
    ) {
      abortingRef.current = true
      const exploration = run.exploration
      flushLiveStatsIfPlaying(meta, run)
      setBatch((prevBatch) => {
        if (!prevBatch.active) return prevBatch
        const entry = buildBatchRunLogEntry({
          index: prevBatch.done + 1,
          isClear: false,
          floor: exploration?.floor ?? 1,
          runScore: run.runScore,
          tourRank: exploration?.tourRank ?? prevBatch.tourRank,
          exploration,
          meta: toBatchMetaSnapshot(meta),
          abortReason,
        })
        return {
          ...prevBatch,
          active: false,
          done: prevBatch.done + 1,
          abortedByLoop: prevBatch.abortedByLoop + (abortReason === 'loop' ? 1 : 0),
          abortedByError: prevBatch.abortedByError + (abortReason === 'error' ? 1 : 0),
          endReason: abortReason === 'loop' ? 'loop_guard' : 'error',
          logs: [...prevBatch.logs, entry],
        }
      })
      metaRef.current = createEmptyRunTrackMeta()
      handledResultRef.current = true
      onFinished()
      dispatch({ type: 'title' })
    }

    prevRunRef.current = run
  }, [batch.active, run, dispatch, setBatch, onFinished])

  useEffect(() => {
    if (!batch.active) {
      handledResultRef.current = false
      finishingRef.current = false
      return
    }
    if (run.screen !== 'result' || !run.result) {
      if (run.screen !== 'result') handledResultRef.current = false
      return
    }
    if (handledResultRef.current) return
    handledResultRef.current = true

    const result = run.result
    const exploration = run.exploration
    const meta = toBatchMetaSnapshot(metaRef.current)
    const timer = window.setTimeout(() => {
      setBatch((prev) => {
        if (!prev.active) return prev
        const entry = buildBatchRunLogEntry({
          index: prev.done + 1,
          isClear: Boolean(result.isClear),
          floor: result.floor,
          runScore: result.score,
          tourRank: result.tourRank,
          exploration,
          meta,
        })
        return {
          ...prev,
          done: prev.done + 1,
          clears: prev.clears + (entry.outcome === 'clear' ? 1 : 0),
          fails: prev.fails + (entry.outcome === 'defeat' ? 1 : 0),
          defeatScore: prev.defeatScore + (entry.defeatReason === 'score' ? 1 : 0),
          defeatStamina:
            prev.defeatStamina + (entry.defeatReason === 'stamina' ? 1 : 0),
          defeatMental:
            prev.defeatMental + (entry.defeatReason === 'mental' ? 1 : 0),
          logs: [...prev.logs, entry],
        }
      })
      metaRef.current = createEmptyRunTrackMeta()
      abortingRef.current = false
      dispatch({ type: 'title' })
    }, Math.max(16, speedDelayMs))

    return () => window.clearTimeout(timer)
  }, [batch.active, run.screen, run.result, run.exploration, dispatch, setBatch, speedDelayMs])

  useEffect(() => {
    if (!batch.active) return
    if (run.screen !== 'title') return

    if (batch.done >= batch.total && batch.total > 0) {
      if (finishingRef.current) return
      finishingRef.current = true
      setBatch((prev) => ({
        ...prev,
        active: false,
        endReason:
          prev.endReason === 'manual' ||
          prev.endReason === 'loop_guard' ||
          prev.endReason === 'error'
            ? prev.endReason
            : 'planned',
      }))
      onFinished()
      return
    }

    const nextSchool = resolveBatchSchoolId(batch.schoolChoice)
    metaRef.current = createEmptyRunTrackMeta()
    handledResultRef.current = false
    abortingRef.current = false
    setBatch((prev) =>
      prev.schoolId === nextSchool ? prev : { ...prev, schoolId: nextSchool },
    )
    const timer = window.setTimeout(() => {
      dispatch({ type: 'open-school' })
    }, Math.max(16, speedDelayMs))
    return () => window.clearTimeout(timer)
  }, [
    batch.active,
    batch.done,
    batch.total,
    batch.schoolChoice,
    run.screen,
    dispatch,
    setBatch,
    onFinished,
    speedDelayMs,
  ])

  return { onAutoAction }
}
