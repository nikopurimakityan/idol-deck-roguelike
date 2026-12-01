import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { CardPlayPreview } from '../../logic/battleEngine.ts'
import { resolvePlayCost } from '../../logic/cardOps.ts'
import { resolveSkillRuntime, skillNeedsTarget } from '../../logic/effectHelpers.ts'
import { playTap, unlockAudio } from '../../logic/soundEngine.ts'
import type { ExplorationState, SkillCardInstance } from '../../types/game.ts'
import { UnifiedSkillCard } from '../UnifiedSkillCard.tsx'
import { FanCard } from './FanCard.tsx'

const LOCK_DIST = 8
const PLAY_RELEASE_DY = -40
const SCROLL_STEP = 160

type DragMode = 'pending' | 'scroll' | 'drag-play'

interface FanHandAreaProps {
  state: ExplorationState
  busy: boolean
  selectedCardId: string | null
  preview: CardPlayPreview | null
  targetSourceId: string | null
  confirmPlayRef?: MutableRefObject<(() => void) | null>
  onFeedback?: (message: string | null) => void
  onSelect: (instanceId: string | null) => void
  onPlayCard: (instanceId: string, targetInstanceId?: string) => void
  onSetTargetSource: (instanceId: string | null) => void
  onPlayDragReady?: (ready: boolean) => void
  onBackgroundTap?: () => void
}

interface DragState {
  instanceId: string
  startX: number
  startY: number
  startScrollLeft: number
  originLeft: number
  originTop: number
  dx: number
  dy: number
  pointerId: number
  mode: DragMode
  width: number
  height: number
  displayCost: number
  costDiscounted: boolean
  selectedAtStart: boolean
}

/** 横並び手札：Intent Lock で左右スクロール／上ドラッグ発動を分離 */
export function FanHandArea({
  state,
  busy,
  selectedCardId,
  preview,
  targetSourceId,
  confirmPlayRef,
  onFeedback,
  onSelect,
  onPlayCard,
  onSetTargetSource,
  onPlayDragReady,
  onBackgroundTap,
}: FanHandAreaProps) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [needsScroll, setNeedsScroll] = useState(false)
  const feedbackTimer = useRef<number | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const needsScrollRef = useRef(false)
  const hand = state.hand
  needsScrollRef.current = needsScroll

  const updateScrollHints = () => {
    const node = scrollRef.current
    if (!node) {
      setCanScrollLeft(false)
      setCanScrollRight(false)
      setNeedsScroll(false)
      return
    }
    const max = node.scrollWidth - node.clientWidth
    const overflow = max > 4
    setNeedsScroll(overflow)
    setCanScrollLeft(overflow && node.scrollLeft > 4)
    setCanScrollRight(overflow && node.scrollLeft < max - 4)
  }

  useEffect(() => {
    return () => {
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current)
    }
  }, [])

  useEffect(() => {
    setFeedback(null)
    onFeedback?.(null)
  }, [selectedCardId, state.hand.length, state.ap, onFeedback])

  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    updateScrollHints()
    const onScroll = () => updateScrollHints()
    const onWheelNative = (event: WheelEvent) => {
      if (!needsScrollRef.current) return
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return
      event.preventDefault()
      node.scrollLeft += event.deltaY
      updateScrollHints()
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    node.addEventListener('wheel', onWheelNative, { passive: false })
    const observer = new ResizeObserver(() => updateScrollHints())
    observer.observe(node)
    if (node.firstElementChild) observer.observe(node.firstElementChild)
    window.addEventListener('resize', onScroll)
    return () => {
      node.removeEventListener('scroll', onScroll)
      node.removeEventListener('wheel', onWheelNative)
      observer.disconnect()
      window.removeEventListener('resize', onScroll)
    }
  }, [hand.length])

  useEffect(() => {
    dragRef.current = drag
    const ready = Boolean(drag?.mode === 'drag-play' && drag.dy <= PLAY_RELEASE_DY)
    onPlayDragReady?.(ready)
  }, [drag, onPlayDragReady])

  useEffect(() => {
    return () => onPlayDragReady?.(false)
  }, [onPlayDragReady])

  const showFeedback = (message: string) => {
    setFeedback(message)
    onFeedback?.(message)
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => {
      setFeedback(null)
      onFeedback?.(null)
    }, 1400)
  }

  const tryPlay = (card: SkillCardInstance) => {
    if (busy) return
    unlockAudio()
    const runtime = resolveSkillRuntime(card.definition, card.upgraded)
    const cost = resolvePlayCost(card, runtime, state)
    if (card.definition.isCurse) {
      showFeedback('お邪魔カードは使用できません')
      return
    }
    if (state.ap < cost) {
      showFeedback('APが足りません')
      return
    }
    const playLimit = state.maxPlayCards
    if (playLimit > 0 && state.cardsPlayedThisTurn >= playLimit) {
      showFeedback('このターンの使用上限です')
      return
    }
    if (skillNeedsTarget(runtime)) {
      const others = hand.some((entry) => entry.instanceId !== card.instanceId)
      if (others) {
        onSetTargetSource(card.instanceId)
        onSelect(null)
        return
      }
    }
    onPlayCard(card.instanceId)
    onSelect(null)
  }

  useEffect(() => {
    if (!confirmPlayRef) return
    confirmPlayRef.current = () => {
      const card = hand.find((entry) => entry.instanceId === selectedCardId)
      if (card) tryPlay(card)
    }
    return () => {
      confirmPlayRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmPlayRef, selectedCardId, hand, busy, state])

  const scrollByStep = (direction: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: direction * SCROLL_STEP, behavior: 'smooth' })
  }

  const handleCardPointerDown = (card: SkillCardInstance, event: React.PointerEvent) => {
    if (busy) return
    event.stopPropagation()
    event.preventDefault()

    if (targetSourceId) {
      unlockAudio()
      if (targetSourceId === card.instanceId) {
        onSetTargetSource(null)
        return
      }
      onPlayCard(targetSourceId, card.instanceId)
      onSetTargetSource(null)
      onSelect(null)
      return
    }

    const target = event.currentTarget as HTMLElement
    const rect = target.getBoundingClientRect()
    const runtime = resolveSkillRuntime(card.definition, card.upgraded)
    const cost = resolvePlayCost(card, runtime, state)
    const scrollLeft = scrollRef.current?.scrollLeft ?? 0

    target.setPointerCapture?.(event.pointerId)

    const next: DragState = {
      instanceId: card.instanceId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: scrollLeft,
      originLeft: rect.left,
      originTop: rect.top,
      dx: 0,
      dy: 0,
      pointerId: event.pointerId,
      mode: 'pending',
      width: rect.width,
      height: rect.height,
      displayCost: cost,
      costDiscounted: cost < runtime.cost,
      selectedAtStart: selectedCardId === card.instanceId,
    }
    dragRef.current = next
    setDrag(next)
  }

  const handlePointerMove = (event: React.PointerEvent) => {
    const current = dragRef.current
    if (!current || current.pointerId !== event.pointerId) return

    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    const dist = Math.hypot(dx, dy)
    let mode = current.mode

    // 初動 8px 超えた瞬間に1回だけモード確定
    if (mode === 'pending' && dist > LOCK_DIST) {
      const canHScroll = needsScrollRef.current
      const isCard = Boolean(current.instanceId)
      if (!isCard) {
        // 空白エリアはスクロール専用
        mode = canHScroll ? 'scroll' : 'pending'
      } else if (canHScroll && Math.abs(dx) >= Math.abs(dy)) {
        mode = 'scroll'
      } else if (dy < 0 && Math.abs(dy) > Math.abs(dx)) {
        mode = 'drag-play'
        ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
      } else if (canHScroll) {
        mode = 'scroll'
      } else if (Math.abs(dy) > Math.abs(dx) && dy < 0) {
        mode = 'drag-play'
      } else {
        // 下方向など：タップ扱いを崩さないため pending のまま距離だけ更新
        const idle: DragState = { ...current, dx, dy }
        dragRef.current = idle
        setDrag(idle)
        return
      }
      if (mode === 'pending') {
        const idle: DragState = { ...current, dx, dy }
        dragRef.current = idle
        setDrag(idle)
        return
      }
    }

    if (mode === 'scroll') {
      event.preventDefault()
      const node = scrollRef.current
      if (node) {
        node.scrollLeft = current.startScrollLeft - dx
        updateScrollHints()
      }
    } else if (mode === 'drag-play') {
      event.preventDefault()
    }

    const next: DragState = { ...current, dx, dy, mode }
    dragRef.current = next
    setDrag(next)
  }

  const releaseOverStage = (clientX: number, clientY: number) => {
    const el = document.elementFromPoint(clientX, clientY)
    return Boolean(el?.closest('[data-play-drop-zone]'))
  }

  const handlePointerUp = (event: React.PointerEvent) => {
    const current = dragRef.current
    if (!current || current.pointerId !== event.pointerId) return
    dragRef.current = null
    setDrag(null)
    onPlayDragReady?.(false)

    // スクロールモード／空白ドラッグ：選択・発動はしない
    if (current.mode === 'scroll' || !current.instanceId) return

    const card = hand.find((entry) => entry.instanceId === current.instanceId)
    if (!card) return

    if (current.mode === 'drag-play') {
      const overStage = releaseOverStage(event.clientX, event.clientY)
      const playReady = current.dy <= PLAY_RELEASE_DY || overStage
      if (playReady) {
        if (selectedCardId !== current.instanceId) onSelect(current.instanceId)
        tryPlay(card)
      }
      return
    }

    // pending（8px未満）＝タップ
    if (current.selectedAtStart || selectedCardId === current.instanceId) {
      tryPlay(card)
    } else {
      unlockAudio()
      playTap()
      onSelect(current.instanceId)
    }
  }

  const handlePointerCancel = () => {
    dragRef.current = null
    setDrag(null)
    onPlayDragReady?.(false)
  }

  /** 手札の空白部分からの左右ドラッグスクロール */
  const handleAreaPointerDown = (event: React.PointerEvent) => {
    if (busy || !needsScroll) return
    if (event.target !== event.currentTarget && !(event.target as HTMLElement).dataset?.handTrack) {
      return
    }
    const scrollLeft = scrollRef.current?.scrollLeft ?? 0
    ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
    const next: DragState = {
      instanceId: '',
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: scrollLeft,
      originLeft: 0,
      originTop: 0,
      dx: 0,
      dy: 0,
      pointerId: event.pointerId,
      mode: 'pending',
      width: 0,
      height: 0,
      displayCost: 0,
      costDiscounted: false,
      selectedAtStart: false,
    }
    dragRef.current = next
    setDrag(next)
  }

  const dragCard = drag
    ? hand.find((entry) => entry.instanceId === drag.instanceId) ?? null
    : null
  const lifting = drag?.mode === 'drag-play'

  return (
    <div className="relative w-full overflow-hidden">
      {!selectedCardId && feedback && (
        <div className="pointer-events-none absolute left-1/2 top-0 z-50 -translate-x-1/2 rounded-full bg-orange-500/90 px-3 py-1 text-[10px] font-black text-white">
          {feedback}
        </div>
      )}

      {canScrollLeft && (
        <>
          <div className="pointer-events-none absolute inset-y-1 left-0 z-20 w-8 bg-gradient-to-r from-slate-950/85 to-transparent" />
          <button
            type="button"
            aria-label="手札を左へスクロール"
            onClick={(event) => {
              event.stopPropagation()
              scrollByStep(-1)
            }}
            className="absolute left-1 top-1/2 z-30 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/80 text-[11px] font-black text-white/90 ring-1 ring-white/20 backdrop-blur"
          >
            ◀
          </button>
        </>
      )}
      {canScrollRight && (
        <>
          <div className="pointer-events-none absolute inset-y-1 right-0 z-20 w-8 bg-gradient-to-l from-slate-950/85 to-transparent" />
          <button
            type="button"
            aria-label="手札を右へスクロール"
            onClick={(event) => {
              event.stopPropagation()
              scrollByStep(1)
            }}
            className="absolute right-1 top-1/2 z-30 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/80 text-[11px] font-black text-white/90 ring-1 ring-white/20 backdrop-blur"
          >
            ▶
          </button>
        </>
      )}

      <div
        ref={scrollRef}
        className={[
          'w-full select-none px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          needsScroll ? 'overflow-x-auto overflow-y-hidden' : 'overflow-hidden',
        ].join(' ')}
        style={{ touchAction: 'none' }}
        onPointerDown={handleAreaPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClick={(event) => {
          if (event.target === event.currentTarget || (event.target as HTMLElement).dataset?.handTrack) {
            if (dragRef.current?.mode === 'scroll') return
            onSelect(null)
            onBackgroundTap?.()
          }
        }}
      >
        <div
          data-hand-track
          className="mx-auto flex w-max min-w-full items-end justify-center gap-1.5"
        >
          {hand.map((card) => {
            const runtime = resolveSkillRuntime(card.definition, card.upgraded)
            const cost = resolvePlayCost(card, runtime, state)
            const selected = selectedCardId === card.instanceId
            const isLifted = lifting && drag?.instanceId === card.instanceId
            return (
              <FanCard
                key={card.instanceId}
                card={card}
                displayCost={cost}
                costDiscounted={cost < runtime.cost}
                selected={selected || targetSourceId === card.instanceId}
                dimmed={!targetSourceId && state.ap < cost}
                previewScore={selected && preview ? preview.scoreDelta : undefined}
                lifted={isLifted}
                onPointerDown={(event) => handleCardPointerDown(card, event)}
              />
            )
          })}
        </div>
      </div>

      {lifting && drag && dragCard && (
        <div
          className="pointer-events-none fixed z-50 opacity-100"
          style={{
            left: drag.originLeft,
            top: drag.originTop,
            width: drag.width,
            height: drag.height,
            transform: `translate3d(${drag.dx}px, ${drag.dy}px, 0) scale(${
              drag.dy <= PLAY_RELEASE_DY ? 1.08 : 1.05
            })`,
            filter:
              drag.dy <= PLAY_RELEASE_DY
                ? 'drop-shadow(0 14px 20px rgba(251,191,36,0.45))'
                : 'drop-shadow(0 12px 18px rgba(15,23,42,0.4))',
            willChange: 'transform',
          }}
        >
          <UnifiedSkillCard
            card={dragCard}
            variant="hand"
            selected
            displayCost={drag.displayCost}
            costDiscounted={drag.costDiscounted}
            className="h-full w-full ring-2 ring-amber-200"
          />
        </div>
      )}
    </div>
  )
}
