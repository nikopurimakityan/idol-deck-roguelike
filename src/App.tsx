import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { ClearModal } from './components/ClearModal.tsx'
import { DebugBar, DebugToggleChip } from './components/DebugBar.tsx'
import { EventView } from './components/EventView.tsx'
import { MapView } from './components/MapView.tsx'
import { PlayArea } from './components/PlayArea.tsx'
import { RestModal } from './components/RestModal.tsx'
import { ResultModal } from './components/ResultModal.tsx'
import { RewardModal } from './components/RewardModal.tsx'
import { SchoolSelectView } from './components/SchoolSelectView.tsx'
import { ShopModal } from './components/ShopModal.tsx'
import { SoundToggle } from './components/SoundToggle.tsx'
import { StartBlessingModal } from './components/StartBlessingModal.tsx'
import { TitleScreen } from './components/TitleScreen.tsx'
import { UnitSelectView } from './components/UnitSelectView.tsx'
import {
  autoPlayDelayMs,
  useAutoPlay,
  type AutoPlayScope,
  type AutoPlaySpeed,
} from './hooks/useAutoPlay.ts'
import {
  EMPTY_BATCH,
  resolveBatchSchoolId,
  useBatchAutoPlay,
  type BatchAutoPlayConfig,
} from './hooks/useBatchAutoPlay.ts'
import { listDeck } from './logic/explorationActions.ts'
import { saveProgress } from './logic/progressSave.ts'
import { PERFORMANCE_FX_MS, createRunState, runReducer } from './logic/runReducer.ts'
import {
  clearAutosave,
  isAutosaveScreen,
  loadAutosave,
  loadAutosaveSummary,
  saveAutosave,
  type AutosaveSummary,
} from './logic/saveManager.ts'

export default function App() {
  const [run, dispatch] = useReducer(runReducer, undefined, createRunState)
  const [devOpen, setDevOpen] = useState(false)
  const [autosaveSummary, setAutosaveSummary] = useState<AutosaveSummary | null>(() =>
    loadAutosaveSummary(),
  )
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(false)
  const [autoPlaySpeed, setAutoPlaySpeed] = useState<AutoPlaySpeed>('4x')
  const [autoPlayScope, setAutoPlayScope] = useState<AutoPlayScope>('live')
  const [batch, setBatch] = useState<BatchAutoPlayConfig>(EMPTY_BATCH)
  const inLive = run.screen === 'play'

  const setupPrefs = useMemo(
    () =>
      batch.active
        ? {
            schoolId: batch.schoolId,
            partySize: batch.partySize,
            tourRank: batch.tourRank,
          }
        : null,
    [batch],
  )

  const stopBatch = useCallback(() => {
    setBatch((prev) =>
      prev.active ? { ...prev, active: false, endReason: 'manual' } : prev,
    )
    setAutoPlayEnabled(false)
  }, [])

  const { onAutoAction } = useBatchAutoPlay({
    batch,
    setBatch,
    run,
    dispatch,
    speedDelayMs: autoPlayDelayMs(autoPlaySpeed),
    onFinished: () => setAutoPlayEnabled(false),
  })

  useAutoPlay({
    enabled: autoPlayEnabled,
    speed: autoPlaySpeed,
    scope: autoPlayScope,
    run,
    dispatch,
    onStop: () => {
      if (!batch.active) setAutoPlayEnabled(false)
    },
    batchActive: batch.active,
    setupPrefs,
    onAutoAction,
  })

  useEffect(() => {
    saveProgress(run.progress)
  }, [run.progress])

  useEffect(() => {
    if (!run.effect) return
    // オートプレイ中は演出待ちを短縮（超高速は即時）
    const delay = !autoPlayEnabled
      ? PERFORMANCE_FX_MS
      : autoPlaySpeed === 'ultra'
        ? 16
        : autoPlaySpeed === '4x'
          ? 80
          : 220
    const timer = window.setTimeout(() => {
      dispatch({ type: 'finish-effect' })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [run.effect, autoPlayEnabled, autoPlaySpeed])

  // オートセーブ：ラン進行中は節目ごとに保存（タイトル初期表示では消さない）
  useEffect(() => {
    if (!isAutosaveScreen(run.screen) || !run.exploration) return
    const summary = saveAutosave(run)
    if (summary) setAutosaveSummary(summary)
  }, [run])

  // ラン終了（リザルト到達）でオートセーブ破棄
  useEffect(() => {
    if (run.screen !== 'result') return
    clearAutosave()
    setAutosaveSummary(null)
  }, [run.screen])

  const handleResume = () => {
    const loaded = loadAutosave()
    if (!loaded) {
      clearAutosave()
      setAutosaveSummary(null)
      return
    }
    dispatch({ type: 'hydrate-run', run: loaded })
  }

  return (
    <main
      className={[
        'mx-auto w-full max-w-3xl text-slate-100',
        inLive
          ? 'h-[100dvh] max-h-[100dvh] overflow-hidden'
          : 'min-h-svh overflow-x-hidden scroll-stable',
      ].join(' ')}
    >
      {/* ライブ中はトップバーへ移すため、ここでは非ライブ画面用のみ表示 */}
      {!inLive && <SoundToggle />}
      {!inLive && (
        <div className="pointer-events-none fixed right-24 top-2 z-[60]">
          <DebugToggleChip
            open={devOpen}
            onToggle={() => setDevOpen((value) => !value)}
            className="pointer-events-auto"
          />
        </div>
      )}
      <DebugBar
        inLive={inLive}
        currentFloor={run.exploration?.floor ?? 1}
        dispatch={dispatch}
        hideToggle
        open={devOpen}
        onOpenChange={setDevOpen}
        autoPlayEnabled={autoPlayEnabled}
        autoPlaySpeed={autoPlaySpeed}
        autoPlayScope={autoPlayScope}
        onAutoPlayEnabledChange={(enabled) => {
          if (!enabled) stopBatch()
          else setAutoPlayEnabled(true)
        }}
        onAutoPlaySpeedChange={setAutoPlaySpeed}
        onAutoPlayScopeChange={setAutoPlayScope}
        batch={batch}
        defaultPartySize={run.startPartySize}
        defaultTourRank={run.selectedTourRank}
        defaultSchoolId={run.startSchoolId}
        onBatchStart={({ total, partySize, tourRank, schoolChoice }) => {
          clearAutosave()
          setAutosaveSummary(null)
          const clampedRank = Math.min(
            tourRank,
            run.progress.maxUnlockedTourRank ?? 0,
          )
          const schoolId = resolveBatchSchoolId(schoolChoice)
          setBatch({
            active: true,
            total,
            done: 0,
            clears: 0,
            fails: 0,
            defeatScore: 0,
            defeatStamina: 0,
            defeatMental: 0,
            partySize,
            tourRank: clampedRank,
            schoolChoice,
            schoolId,
            logs: [],
            endReason: 'running',
            abortedByLoop: 0,
            abortedByError: 0,
          })
          setAutoPlayScope('full')
          setAutoPlayEnabled(true)
          setDevOpen(true)
          if (run.screen !== 'title') {
            dispatch({ type: 'title' })
          }
        }}
        onBatchStop={stopBatch}
      />
      {run.screen === 'title' && (
        <TitleScreen
          progress={run.progress}
          autosave={autosaveSummary}
          onResume={handleResume}
          onSchoolStart={() => {
            clearAutosave()
            setAutosaveSummary(null)
            dispatch({ type: 'open-school' })
          }}
          onFreeStart={() => {
            clearAutosave()
            setAutosaveSummary(null)
            dispatch({ type: 'open-free-unit' })
          }}
        />
      )}

      {run.screen === 'school' && (
        <SchoolSelectView
          startSchoolId={run.startSchoolId}
          startPartySize={run.startPartySize}
          startGachaMembers={run.startGachaMembers}
          startCenterId={run.startCenterId}
          selectedTourRank={run.selectedTourRank}
          maxUnlockedTourRank={run.progress.maxUnlockedTourRank ?? 0}
          onSetSchool={(schoolId) => dispatch({ type: 'set-start-school', schoolId })}
          onSetPartySize={(partySize) => dispatch({ type: 'set-start-party-size', partySize })}
          onSetTourRank={(rank) => dispatch({ type: 'set-tour-rank', rank })}
          onRollGacha={() => dispatch({ type: 'roll-start-gacha' })}
          onSetCenter={(memberId) => dispatch({ type: 'set-start-center', memberId })}
          onBackSetup={() => dispatch({ type: 'back-start-setup' })}
          onConfirmGacha={() => dispatch({ type: 'confirm-start-gacha' })}
          onBack={() => dispatch({ type: 'title' })}
        />
      )}

      {run.screen === 'unit' && (
        <UnitSelectView
          selectedMode={run.selectedMode}
          draftUnit={run.draftUnit}
          draftCenterId={run.draftCenterId}
          selectedTourRank={run.selectedTourRank}
          maxUnlockedTourRank={run.progress.maxUnlockedTourRank ?? 0}
          onToggle={(member) => dispatch({ type: 'unit-toggle', member })}
          onRemove={(memberId) => dispatch({ type: 'unit-remove', memberId })}
          onSetCenter={(memberId) => dispatch({ type: 'unit-set-center', memberId })}
          onRecommend={(preset) => dispatch({ type: 'unit-recommend', preset })}
          onSetTourRank={(rank) => dispatch({ type: 'set-tour-rank', rank })}
          onConfirm={() => dispatch({ type: 'unit-confirm' })}
          onBack={() => dispatch({ type: 'title' })}
        />
      )}

      {run.screen === 'blessing' && run.blessingSession && (
        <StartBlessingModal
          options={run.blessingSession.options}
          onPick={(blessingId) => dispatch({ type: 'pick-start-blessing', blessingId })}
        />
      )}

      {run.screen === 'map' && run.exploration && (
        <MapView
          state={run.exploration}
          rosterOpen={run.rosterOpen}
          onSelectNode={(nodeId) => dispatch({ type: 'select-map-node', nodeId })}
          onToggleRoster={() => dispatch({ type: 'toggle-roster-panel' })}
          onRosterToggle={(memberId) => dispatch({ type: 'roster-toggle', memberId })}
          onRosterCenter={(memberId) => dispatch({ type: 'roster-set-center', memberId })}
        />
      )}

      {run.screen === 'event' && run.exploration && run.eventSession && (
        <EventView
          state={run.exploration}
          event={run.eventSession.event}
          resolution={run.eventSession.resolution}
          onChoose={(choiceId) => dispatch({ type: 'resolve-event', choiceId })}
          onContinue={() => dispatch({ type: 'continue-event' })}
          onPeekMap={() => dispatch({ type: 'toggle-map-peek' })}
        />
      )}

      {run.screen === 'rest' && run.exploration && (
        <RestModal
          state={run.exploration}
          resolved={run.restResolved}
          scoutCandidates={run.restScoutCandidates}
          onRecoverStamina={() => dispatch({ type: 'rest-stamina' })}
          onUpgrade={(instanceId) => dispatch({ type: 'rest-upgrade', instanceId })}
          onScout={(memberId) => dispatch({ type: 'rest-scout', memberId })}
          onRemoveCard={(instanceId) => dispatch({ type: 'rest-remove', instanceId })}
          onContinue={() => dispatch({ type: 'rest-continue' })}
        />
      )}

      {run.screen === 'play' && run.exploration && (
        <PlayArea
          state={run.exploration}
          effect={run.effect}
          onPlayCard={(instanceId, targetInstanceId) =>
            dispatch({ type: 'play-card', instanceId, targetInstanceId })
          }
          onUseItem={(slotIndex) => dispatch({ type: 'use-item', slotIndex })}
          onEndTurn={() => dispatch({ type: 'end-turn' })}
          onClaimClear={() => dispatch({ type: 'claim-live-clear' })}
          onCenterBurst={() => dispatch({ type: 'center-burst' })}
          onPeekMap={() => dispatch({ type: 'toggle-map-peek' })}
          devOpen={devOpen}
          onToggleDev={() => setDevOpen((value) => !value)}
        />
      )}

      {run.screen === 'reward' && run.exploration && run.rewardSession && (
        <RewardModal
          state={run.exploration}
          session={run.rewardSession}
          onPickCard={(cardId) => dispatch({ type: 'reward-pick-card', cardId })}
          onSkipCard={() => dispatch({ type: 'reward-skip-card' })}
          onPickBossRelic={(relicId) => dispatch({ type: 'reward-pick-boss-relic', relicId })}
          onSkipBossRelic={() => dispatch({ type: 'reward-skip-boss-relic' })}
          onPickCostume={(costumeId, instanceId) =>
            dispatch({ type: 'reward-pick-costume', costumeId, instanceId })
          }
          onSkipCostume={() => dispatch({ type: 'reward-skip-costume' })}
          onContinue={() => dispatch({ type: 'reward-continue' })}
        />
      )}

      {run.screen === 'clear' && (
        <ClearModal
          floor={run.exploration?.floor ?? 9}
          score={run.runScore}
          exploration={run.exploration}
          onReturn={() => dispatch({ type: 'clear-return' })}
          onEndless={() => dispatch({ type: 'clear-endless' })}
        />
      )}

      {run.screen === 'shop' && run.exploration && run.shop && (
        <ShopModal
          state={run.exploration}
          clearedFloor={run.shop.clearedFloor}
          reward={run.shop.reward}
          relicOffers={run.shop.relicOffers}
          itemOffers={run.shop.itemOffers}
          deck={listDeck(run.exploration)}
          relics={run.exploration.relics}
          scoutFlash={run.shop.scoutFlash}
          skillPackCandidates={run.shop.skillPackCandidates}
          upgradedThisShop={run.shop.upgradedThisShop}
          removedThisShop={run.shop.removedThisShop}
          recruitedThisShop={run.shop.recruitedThisShop}
          costumedThisShop={run.shop.costumedThisShop}
          costumeCandidates={run.shop.costumeCandidates}
          onScout={(kind) => dispatch({ type: 'scout', kind })}
          onOpenSkillPack={() => dispatch({ type: 'open-skill-pack' })}
          onPickSkillPack={(cardId) => dispatch({ type: 'pick-skill-pack', cardId })}
          onSkipSkillPack={() => dispatch({ type: 'skip-skill-pack' })}
          onBuyRelic={(offerId) => dispatch({ type: 'buy-relic', offerId })}
          onBuyItem={(offerId) => dispatch({ type: 'buy-item', offerId })}
          onBuyStageSlot={() => dispatch({ type: 'buy-stage-slot' })}
          onUpgradeCard={(instanceId) => dispatch({ type: 'upgrade-card', instanceId })}
          onRemoveCard={(instanceId) => dispatch({ type: 'remove-card', instanceId })}
          onRollCostumes={() => dispatch({ type: 'shop-roll-costumes' })}
          onApplyCostume={(costumeId, instanceId) =>
            dispatch({ type: 'shop-apply-costume', costumeId, instanceId })
          }
          onClearCostumeCandidates={() => dispatch({ type: 'shop-clear-costume-candidates' })}
          onRosterToggle={(memberId) => dispatch({ type: 'roster-toggle', memberId })}
          onRosterCenter={(memberId) => dispatch({ type: 'roster-set-center', memberId })}
          onClearScoutFlash={() => dispatch({ type: 'clear-scout-flash' })}
          onLeave={() => dispatch({ type: 'leave-shop' })}
        />
      )}

      {run.screen === 'result' && run.result && (
        <ResultModal
          floor={run.result.floor}
          score={run.result.score}
          synergyNames={run.result.synergyNames}
          isNewHighScore={run.result.isNewHighScore}
          isNewDepth={run.result.isNewDepth}
          isClear={run.result.isClear}
          clearCount={run.result.clearCount}
          tourRank={run.result.tourRank}
          exploration={run.exploration}
          onTitle={() => dispatch({ type: 'title' })}
        />
      )}

      {run.mapPeek && run.exploration && run.exploration.dungeonMap && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950">
          <MapView
            state={run.exploration}
            rosterOpen={false}
            readOnly
            onSelectNode={() => undefined}
            onToggleRoster={() => undefined}
            onRosterToggle={() => undefined}
            onRosterCenter={() => undefined}
            onClosePeek={() => dispatch({ type: 'toggle-map-peek' })}
          />
        </div>
      )}
    </main>
  )
}
