import { BALANCE_CONFIG } from '../data/balanceConfig.ts'
import { bosses, findBossById } from '../data/bosses.ts'
import type { BossDefinition, ExplorationState, RouteType } from '../types/game.ts'
import { MAX_PLAY_CARDS } from '../types/game.ts'
import { baseTargetScoreForFloor, isBossFloor } from './floorRules.ts'
import { shuffle } from './deckManager.ts'

/** 本編クリア階層（ここを突破するとクリアモーダル） */
export const MAIN_CLEAR_FLOOR = 9

/** 通常ルートの候補 */
const NORMAL_ROUTE_TYPES: readonly Exclude<RouteType, 'boss'>[] = [
  'event_and_stage',
  'elite_stage',
  'rest_spot',
]

export interface RouteOption {
  id: string
  routeType: RouteType
  title: string
  risk: string
  reward: string
  boss?: BossDefinition
}

/** 階層開始時のルート候補。ボス階層は1択、それ以外は重複しない2択 */
export function generateRouteChoices(
  floor: number,
  random: () => number = Math.random,
): RouteOption[] {
  if (isBossFloor(floor)) {
    const boss = pickBossForFloor(floor, random)
    return [
      {
        id: `boss:${boss.id}`,
        routeType: 'boss',
        title: boss.name,
        risk: boss.description,
        reward: '突破で大量のトキメキ',
        boss,
      },
    ]
  }

  const picked = shuffle([...NORMAL_ROUTE_TYPES], random).slice(0, 2)
  return picked.map((routeType) => createNormalOption(routeType))
}

function createNormalOption(routeType: Exclude<RouteType, 'boss'>): RouteOption {
  if (routeType === 'event_and_stage') {
    return {
      id: 'route:event_and_stage',
      routeType,
      title: '探索ルート',
      risk: '探索イベントのあと、通常のライブ',
      reward: '標準のトキメキ報酬',
    }
  }
  if (routeType === 'elite_stage') {
    return {
      id: 'route:elite_stage',
      routeType,
      title: '強敵ステージ',
      risk: '目標スコア1.3倍・イベントなし',
      reward: 'トキメキ2倍＋スキルカード1枚',
    }
  }
  return {
    id: 'route:rest_spot',
    routeType,
    title: '安全地帯',
    risk: 'ライブなし',
    reward: 'スタミナ / メンタル回復、またはお邪魔除去',
  }
}

/** 階層番号からボスをローテーション選択 */
export function pickBossForFloor(floor: number, random: () => number = Math.random): BossDefinition {
  if (bosses.length === 0) {
    throw new Error('ボス定義がありません')
  }
  const rotation = Math.floor(floor / 3) - 1
  const jitter = Math.floor(random() * bosses.length)
  const index = ((rotation + jitter) % bosses.length + bosses.length) % bosses.length
  return bosses[index] ?? bosses[0]
}

/**
 * 選んだルートを探索状態へ適用する。
 * 目標スコア・ギミック表示などを上書きする（ライブ開始は startLive）。
 */
export function applyRouteToExploration(
  state: ExplorationState,
  option: RouteOption,
): ExplorationState {
  const baseTarget = baseTargetScoreForFloor(state.floor)
  let targetRate = 1
  let rewardRate = 1
  let maxPlayCards: number = MAX_PLAY_CARDS
  let actionStaminaCost = 0
  let tagBasePenalties: Record<string, number> = {}
  let clearTokimekiBonus = 0
  let eliteCardReward = false
  let fixedOpeningAp: number | null = null
  let stageTitle = option.title
  let stageDetail = `${option.risk} / ${option.reward}`
  let bossId: string | null = null
  const isBoss = option.routeType === 'boss'

  if (option.routeType === 'elite_stage') {
    targetRate = BALANCE_CONFIG.floor.ELITE_TARGET_RATE
    rewardRate = 2
    eliteCardReward = true
    stageTitle = '強敵ステージ'
    stageDetail = `目標${BALANCE_CONFIG.floor.ELITE_TARGET_RATE}倍・報酬トキメキ2倍＋スキルカード1枚`
  }

  if (option.routeType === 'rest_spot') {
    stageTitle = '安全地帯'
    stageDetail = 'ライブなし。回復かお邪魔除去を選ぼう'
  }

  if (option.routeType === 'event_and_stage') {
    stageTitle = '通常ライブ'
    stageDetail = '探索イベントのあと、標準のライブ'
  }

  if (option.routeType === 'boss') {
    targetRate = BALANCE_CONFIG.floor.BOSS_TARGET_RATE
  }

  if (option.routeType === 'boss' && option.boss) {
    bossId = option.boss.id
    stageTitle = `ボス：${option.boss.name}`
    stageDetail = option.boss.description
    for (const effect of option.boss.effects) {
      if (effect.type === 'tag_base_penalty' && effect.tag) {
        tagBasePenalties = {
          ...tagBasePenalties,
          [effect.tag]: (tagBasePenalties[effect.tag] ?? 0) + effect.value,
        }
      }
      if (effect.type === 'max_play_cards') {
        maxPlayCards = Math.max(1, Math.floor(effect.value))
      }
      if (effect.type === 'fixed_redraws') {
        // 旧「入れ替え1回固定」→ 開始ターンAP固定
        fixedOpeningAp = Math.max(1, Math.floor(effect.value))
      }
      if (effect.type === 'action_stamina_cost') {
        actionStaminaCost = Math.max(0, Math.floor(effect.value))
      }
      if (effect.type === 'target_score_rate') {
        targetRate = effect.value
      }
      if (effect.type === 'clear_tokimeki_bonus') {
        clearTokimekiBonus += Math.floor(effect.value)
      }
    }
  }

  return {
    ...state,
    routeType: option.routeType,
    bossId,
    isBoss,
    stageTitle,
    stageDetail,
    maxPlayCards,
    fixedOpeningAp,
    actionStaminaCost,
    tagBasePenalties,
    rewardTokimekiRate: rewardRate,
    eliteCardReward,
    clearTokimekiBonus,
    targetScore: Math.floor(baseTarget * targetRate),
    score: 0,
    isTargetCleared: false,
    partForecast: [],
    activeAnthems: [],
    yellGauge: 0,
    centerBurstUsed: false,
    encoreDrawsThisTurn: 0,
    mulliganUsesThisTurn: 0,
    voltage: 0,
    focus: 0,
  }
}

export function getBossBanner(state: ExplorationState): { title: string; detail: string } | null {
  if (!state.stageTitle) return null
  return { title: state.stageTitle, detail: state.stageDetail }
}

export function resolveBoss(bossId: string | null): BossDefinition | undefined {
  if (!bossId) return undefined
  return findBossById(bossId)
}
