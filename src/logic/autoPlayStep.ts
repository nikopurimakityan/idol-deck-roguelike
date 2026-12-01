/** RunState から次の RunAction を1手だけ決める（ブラウザ／シミュ共用） */

import type { SchoolId } from '../data/schools.ts'
import { canGainItem } from './itemEngine.ts'
import { resolveStageSlotLimit, stageSlotExpandCost } from './partyBalance.ts'
import { scaledShopCost } from './relicPassives.ts'
import type { RunAction, RunState } from './runReducer.ts'
import {
  chooseBlessing,
  chooseEventChoice,
  chooseNextBattleAction,
  chooseNextMapNode,
  chooseRestAction,
  chooseReward,
  chooseShopAction,
} from './autoPlayer.ts'

/** 連続オート用の学校スタート設定 */
export interface AutoPlaySetupPrefs {
  schoolId: SchoolId
  partySize: 1 | 2 | 3 | 4
  tourRank: number
}

export interface DecideAutoActionOptions {
  /** 指定時は title/school のセットアップも進める（連続フルラン用） */
  setup?: AutoPlaySetupPrefs
}

/**
 * オートプレイの次アクション。
 * effect 演出中は finish-effect を返す。操作不要画面では null。
 */
export function decideNextAutoAction(
  state: RunState,
  options: DecideAutoActionOptions = {},
): RunAction | null {
  if (state.effect) return { type: 'finish-effect' }

  if (options.setup) {
    const setupAction = decideSetupAction(state, options.setup)
    if (setupAction) return setupAction
  }

  switch (state.screen) {
    case 'blessing': {
      const options = state.blessingSession?.options ?? []
      if (options.length === 0) return null
      return { type: 'pick-start-blessing', blessingId: chooseBlessing(options) }
    }
    case 'map': {
      const nodeId = chooseNextMapNode(state)
      if (!nodeId) return null
      return { type: 'select-map-node', nodeId }
    }
    case 'play': {
      if (!state.exploration) return null
      const action = chooseNextBattleAction(state.exploration)
      if (action.type === 'play') {
        return {
          type: 'play-card',
          instanceId: action.instanceId,
          ...(action.targetInstanceId
            ? { targetInstanceId: action.targetInstanceId }
            : {}),
        }
      }
      if (action.type === 'center-burst') return { type: 'center-burst' }
      if (action.type === 'claim-clear') return { type: 'claim-live-clear' }
      return { type: 'end-turn' }
    }
    case 'reward': {
      if (!state.rewardSession || !state.exploration) return null
      const pick = chooseReward({}, state)
      if (pick.type === 'card') return { type: 'reward-pick-card', cardId: pick.cardId }
      if (pick.type === 'skip-card') return { type: 'reward-skip-card' }
      if (pick.type === 'boss-relic') {
        return { type: 'reward-pick-boss-relic', relicId: pick.relicId }
      }
      if (pick.type === 'skip-boss-relic') return { type: 'reward-skip-boss-relic' }
      if (pick.type === 'costume') {
        return {
          type: 'reward-pick-costume',
          costumeId: pick.costumeId,
          instanceId: pick.instanceId,
        }
      }
      if (pick.type === 'skip-costume') return { type: 'reward-skip-costume' }
      return { type: 'reward-continue' }
    }
    case 'rest': {
      if (!state.exploration) return null
      if (state.restResolved) return { type: 'rest-continue' }
      const rest = chooseRestAction(state)
      if (rest.type === 'stamina') return { type: 'rest-stamina' }
      if (rest.type === 'upgrade') return { type: 'rest-upgrade', instanceId: rest.instanceId }
      if (rest.type === 'remove') return { type: 'rest-remove', instanceId: rest.instanceId }
      return { type: 'rest-scout', memberId: rest.memberId }
    }
    case 'shop': {
      if (!state.shop || !state.exploration) return null
      if (state.shop.scoutFlash) return { type: 'clear-scout-flash' }
      if (state.shop.skillPackCandidates) return { type: 'skip-skill-pack' }
      const shop = chooseShopAction(state.shop, state)
      if (shop.type === 'leave') return { type: 'leave-shop' }
      if (shop.type === 'upgrade') return { type: 'upgrade-card', instanceId: shop.instanceId }
      if (shop.type === 'remove') return { type: 'remove-card', instanceId: shop.instanceId }
      if (shop.type === 'scout') return { type: 'scout', kind: shop.kind }
      if (shop.type === 'clear-costumes') return { type: 'shop-clear-costume-candidates' }
      if (shop.type === 'costume-roll') return { type: 'shop-roll-costumes' }
      if (shop.type === 'costume-apply') {
        return {
          type: 'shop-apply-costume',
          costumeId: shop.costumeId,
          instanceId: shop.instanceId,
        }
      }
      if (shop.type === 'buy-stage-slot') {
        const current = resolveStageSlotLimit(state.exploration)
        const cost = scaledShopCost(
          stageSlotExpandCost(current),
          state.exploration.relics,
          state.exploration.tourRank ?? 0,
        )
        // 購入不可なのに買い続けるとシミュが停止するため離脱する
        if (state.exploration.tokimeki < cost) return { type: 'leave-shop' }
        return { type: 'buy-stage-slot' }
      }
      if (shop.type === 'buy-relic') {
        const offer = state.shop.relicOffers.find((item) => item.offerId === shop.offerId)
        const cost = offer
          ? scaledShopCost(
              offer.relic.cost,
              state.exploration.relics,
              state.exploration.tourRank ?? 0,
            )
          : Number.POSITIVE_INFINITY
        if (!offer || state.exploration.tokimeki < cost) return { type: 'leave-shop' }
        return { type: 'buy-relic', offerId: shop.offerId }
      }
      if (shop.type === 'buy-item') {
        const offer = state.shop.itemOffers.find((item) => item.offerId === shop.offerId)
        const cost = offer
          ? scaledShopCost(
              offer.item.cost,
              state.exploration.relics,
              state.exploration.tourRank ?? 0,
            )
          : Number.POSITIVE_INFINITY
        if (
          !offer ||
          !canGainItem(state.exploration) ||
          state.exploration.tokimeki < cost
        ) {
          return { type: 'leave-shop' }
        }
        return { type: 'buy-item', offerId: shop.offerId }
      }
      return { type: 'leave-shop' }
    }
    case 'event': {
      if (!state.eventSession) return null
      if (state.eventSession.resolution) return { type: 'continue-event' }
      const choiceId = chooseEventChoice(
        state.eventSession.event.choices.map((choice) => choice.id),
      )
      if (!choiceId) return null
      return { type: 'resolve-event', choiceId }
    }
    case 'clear':
      // 検証・フルランは帰還して記録確定
      return { type: 'clear-return' }
    default:
      return null
  }
}

/** 学校スタート画面をAIで進める */
function decideSetupAction(
  state: RunState,
  setup: AutoPlaySetupPrefs,
): RunAction | null {
  if (state.screen === 'title') {
    return { type: 'open-school' }
  }
  if (state.screen !== 'school') return null

  if (state.startSchoolId !== setup.schoolId) {
    return { type: 'set-start-school', schoolId: setup.schoolId }
  }
  if (state.startPartySize !== setup.partySize) {
    return { type: 'set-start-party-size', partySize: setup.partySize }
  }
  const tourRank = Math.min(setup.tourRank, state.progress.maxUnlockedTourRank ?? 0)
  if (state.selectedTourRank !== tourRank) {
    return { type: 'set-tour-rank', rank: tourRank }
  }
  if (state.startGachaMembers.length === 0) {
    return { type: 'roll-start-gacha' }
  }
  const centerId = state.startCenterId ?? state.startGachaMembers[0]?.id
  if (!centerId) return null
  if (state.startCenterId !== centerId) {
    return { type: 'set-start-center', memberId: centerId }
  }
  return { type: 'confirm-start-gacha' }
}
