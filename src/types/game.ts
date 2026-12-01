import { BALANCE_CONFIG } from '../data/balanceConfig.ts'

/** 旧形式レリック効果の種類（後方互換） */
export type RelicEffectType =
  | 'add_score'
  | 'add_mult'
  | 'tag_bonus'
  | 'voltage_when_cards_played'
  | 'focus_when_exhausted'
  | 'zero_cost_score_bonus'
  | 'mult_per_curse_in_deck'
  | 'retrigger_first_if_unit_le'
  | 'extra_draw_if_unit_ge'
  | 'first_turn_ap'
  | 'final_score_mult'
  | 'max_ap_bonus'
  | 'hand_size_delta'
  | 'rest_heal_mult'
  | 'shop_price_mult'
  | 'start_live_add_curse'
  | 'post_live_stamina_loss'
  | 'stage_slot_bonus'
  | 'extra_draw_always'

/** レリックの入手経路区分 */
export type RelicTier = 'normal' | 'boss'

/**
 * レリック効果（JSONで組み合わせ可能）。
 * effects 配列に並べて尖ったパッシブを定義する。
 */
export type RelicEffect =
  | { type: 'add_score'; value: number }
  | { type: 'add_mult'; value: number }
  | { type: 'tag_bonus'; tag: string; value: number }
  | { type: 'voltage_when_cards_played'; threshold: number; value: number }
  | { type: 'focus_when_exhausted'; value: number }
  | { type: 'zero_cost_score_bonus'; value: number }
  | { type: 'mult_per_curse_in_deck'; value: number }
  | { type: 'retrigger_first_if_unit_le'; maxUnit: number }
  | { type: 'extra_draw_if_unit_ge'; minUnit: number; value: number }
  | { type: 'first_turn_ap'; value: number }
  | { type: 'final_score_mult'; value: number }
  | { type: 'max_ap_bonus'; value: number }
  | { type: 'hand_size_delta'; value: number }
  | { type: 'rest_heal_mult'; value: number }
  | { type: 'shop_price_mult'; value: number }
  | {
      type: 'start_live_add_curse'
      curseId: 'curse_anxiety' | 'curse_fatigue'
      count: number
    }
  | { type: 'post_live_stamina_loss'; value: number }
  | { type: 'stage_slot_bonus'; value: number }
  | { type: 'extra_draw_always'; value: number }

/**
 * スキルカード効果（JSONで組み合わせ可能）。
 * レガシー数値フィールドと併用でき、effects が優先的に加算される。
 */
export type SkillEffect =
  | { type: 'base_score'; value: number }
  | { type: 'voltage'; value: number }
  | { type: 'focus'; value: number }
  | { type: 'draw'; value: number }
  | { type: 'ap'; value: number }
  | { type: 'mental'; value: number }
  | { type: 'stamina_cost'; value: number }
  | { type: 'exhaust_self' }
  /** このターン既にプレイした枚数×value を基礎点に加算 */
  | { type: 'score_per_cards_played'; value: number }
  /** このターン既にプレイした枚数×value を倍率に加算 */
  | { type: 'mult_per_cards_played'; value: number }
  /** 手札の別カード1枚をこのターン0コストにする（要ターゲット） */
  | { type: 'zero_cost_other_hand' }
  /** 手札の別カード1枚を除外し報酬を得る（要ターゲット） */
  | { type: 'exhaust_other'; reward: 'score' | 'ap'; value: number }
  /** このライブ中の除外枚数×value を基礎点に加算 */
  | { type: 'score_per_exhausted'; value: number }
  /** このライブ中の除外枚数×value を倍率に加算 */
  | { type: 'mult_per_exhausted'; value: number }
  /** デッキ内お邪魔枚数×value を倍率に加算 */
  | { type: 'mult_per_curse'; value: number }
  /** デッキ内お邪魔枚数×value を基礎点に加算 */
  | { type: 'score_per_curse'; value: number }
  | { type: 'next_turn_ap'; value: number }
  | { type: 'next_turn_draw'; value: number }
  /** 次のアピール1回だけ最終倍率に乗算 */
  | { type: 'next_appeal_mult'; value: number }
  /** トークンを生成して手札または山札へ */
  | {
      type: 'spawn_token'
      tokenId: 'token_sparkle' | 'token_cheer' | 'token_step'
      count: number
      destination: 'hand' | 'deck'
    }
  /** 手札を捨てて引き直す（使用カード自身は処理後に捨て／除外） */
  | { type: 'reshuffle_hand'; drawMode?: 'same' | 'base' }
  /** このライブ中の手札上限を拡張 */
  | { type: 'extend_hand'; value: number }
  /** このターン、手札の対象カードのAPコストを軽減（最低0） */
  | {
      type: 'blessing_hand'
      value: number
      targetAttribute?: 'vocal' | 'dance' | 'visual' | 'all'
    }
  /** パート・ジャック：現在ターンの注目パートを書き換え */
  | { type: 'change_part'; part: 'vocal' | 'dance' | 'visual' | 'all' }
  /** ターン限定アトラクト：このターンのアピール倍率に加算 */
  | { type: 'turn_mult_bonus'; value: number }
  /** 次のボルテージ獲得量を倍率化して消費 */
  | { type: 'next_voltage_mult'; value: number }
  /** 次の輝き獲得量を倍率化して消費 */
  | { type: 'next_focus_mult'; value: number }
  /** カームダウン：現在ボルテージを減少（下限0） */
  | { type: 'calm_down'; value: number }
  /** アグレッシブ：現在メンタルを減少（下限0） */
  | { type: 'mental_cost'; value: number }
  /** APロス：次ターン開始時のAPを減少（最低1保証） */
  | { type: 'next_turn_ap_loss'; value: number }
  /** メンタルバリア：メンタル減少を肩代わりするシールドを獲得（ライブ終了まで） */
  | { type: 'mental_barrier'; value: number }
  /** ビリーフ：このターン終了までメンタル減少・スタミナ消費を無効化 */
  | { type: 'belief' }
  /** ステージモード切替 */
  | { type: 'stage_mode'; mode: 'high_tension' | 'cool' | 'toggle' | 'none' }
  /** イミテーション：アピールスコアを吸収し、指定タイミングで増幅放出 */
  | {
      type: 'imitation'
      trigger: 'next_turn' | 'final_turn'
      absorbRate: number
      releaseMult: number
    }

/** ステージモード */
export type StageMode = 'none' | 'high_tension' | 'cool'

/** セット中のイミテーション */
export interface ActiveImitation {
  id: string
  name: string
  trigger: 'next_turn' | 'final_turn'
  absorbRate: number
  releaseMult: number
  storedScore: number
  createdTurn: number
}

/** 会場トラブル予告（強敵・ボス戦のみ） */
export type VenueTroubleKind = 'mental_damage' | 'add_curse' | 'calm_down' | 'ap_loss'

export interface VenueTroubleIntent {
  id: string
  /** 発動するターン（1〜5） */
  turn: number
  name: string
  kind: VenueTroubleKind
  value: number
  curseId?: 'curse_anxiety' | 'curse_fatigue'
  description: string
}

/** 消費アイテム効果 */
export type ItemEffect =
  | { type: 'ap'; value: number }
  | { type: 'voltage'; value: number }
  | { type: 'mental'; value: number }
  | { type: 'stamina'; value: number }
  | { type: 'draw'; value: number }
  | { type: 'exhaust_all_curses_in_hand' }
  | { type: 'turn_score_mult'; value: number }

/** アイドル属性 */
export type IdolAttribute = 'vocal' | 'dance' | 'visual'

/** スキルカードの属性（freeは全属性扱い） */
export type SkillAttribute = IdolAttribute | 'free'

/** スキルカードのカテゴリ */
export type SkillCategory =
  | 'appeal'
  | 'voltage'
  | 'focus'
  | 'support'
  | 'curse'
  | 'anthem'

/** 注目パート（パート予報） */
export type SpotlightPart = IdolAttribute | 'all'

/** アンセムの永続効果 */
export type AnthemEffectType =
  | 'turn_focus'
  | 'turn_voltage'
  | 'on_play_score'
  | 'on_play_voltage'
  | 'on_play_ap_every_3'
  | 'turn_draw'
  | 'turn_ap'

export interface AnthemEffect {
  type: AnthemEffectType
  value: number
}

/** ライブ中に発動中のアンセム */
export interface ActiveAnthem {
  cardId: string
  name: string
  effect: AnthemEffect
}

/** スキルカードのレアリティ */
export type SkillRarity = 'N' | 'R' | 'SR' | 'UR'

/** レッスン強化時の強化方針 */
export type SkillUpgradeStyle = 'scale' | 'cost_down'

/** 所持メンバーの育成状態 */
export interface OwnedMember {
  memberId: string
  /** 被り覚醒レベル（初期0） */
  awakeningLv: number
}

/** 学年タグ */
export type MemberGrade = '1年' | '2年' | '3年' | 'その他'

/**
 * メンバー固有スキルの上書き定義（members.json）。
 * 未設定時は unitBuilder の自動生成を使う。
 * SkillCard の効果フィールドを組み合わせ可能。
 */
export interface UniqueSkillDefinition {
  name?: string
  cost: number
  category: SkillCategory
  /** 未指定ならメンバー属性 */
  attribute?: SkillAttribute
  baseScore?: number
  voltageGain?: number
  focusGain?: number
  drawCount?: number
  apGain?: number
  mentalGain?: number
  staminaCost?: number
  exhaust?: boolean
  /** ターン終了時に手札に残る */
  standby?: boolean
  /** 1ターン目の初期手札に優先して入る */
  opening?: boolean
  /** アンセムの永続効果（category が anthem のとき） */
  anthemEffect?: AnthemEffect
  description: string
  effects?: SkillEffect[]
  upgradeStyle?: SkillUpgradeStyle
}

/** 編成用メンバー定義（members.json） */
export interface MemberDefinition {
  id: string
  name: string
  /** メンバーカラー（#RRGGBB） */
  color: string
  /** グループタグ（group_muse など） */
  group: string
  attribute: IdolAttribute
  description: string
  /** 五十音ソート用よみがな（ひらがな）。未指定時は memberReadings を参照 */
  reading?: string
  /** 公式ユニットID（printemps / cyaron / azuna など） */
  unit?: string
  /** 学年 */
  grade?: MemberGrade
  /** 期生（蓮ノ空の 102期〜106期 など） */
  generation?: string
  /** 1行プロフィール・セリフ */
  tagline?: string
  /** 自動生成を上書きする固有スキル */
  uniqueSkill?: UniqueSkillDefinition
}

/** スキルカード定義（skillCards.json / 固有カード自動生成） */
export interface SkillCardDefinition {
  id: string
  name: string
  /** APコスト */
  cost: number
  category: SkillCategory
  attribute: SkillAttribute
  baseScore?: number
  voltageGain?: number
  focusGain?: number
  drawCount?: number
  apGain?: number
  mentalGain?: number
  staminaCost?: number
  /** 1回使い切り（ライブ中除外） */
  exhaust?: boolean
  /** ターン終了時に手札に残る */
  standby?: boolean
  /** 1ターン目の初期手札に優先して入る */
  opening?: boolean
  /** アンセムの永続効果（category が anthem のとき） */
  anthemEffect?: AnthemEffect
  description: string
  /** 固有カードの元メンバー */
  memberId?: string
  color?: string
  /** お邪魔カード */
  isCurse?: boolean
  /** 汎用スキルのレアリティ */
  rarity?: SkillRarity
  /** トークンカード（ライブ中生成の使い切り） */
  isToken?: boolean
  /** JSON組み合わせ効果 */
  effects?: SkillEffect[]
  /** +化時にコスト-1する（未指定時は効果量スケール） */
  upgradeStyle?: SkillUpgradeStyle
}

/** カスタム衣装ID（data/customCostumes.ts と同期） */
export type CostumeId =
  | 'opening'
  | 'standby'
  | 'quick'
  | 'chain'
  | 'sparkle'
  | 'hype'

/** 楽曲テーマID（data/songThemes.ts と同期） */
export type SongThemeId =
  | 'uptempo'
  | 'emotional'
  | 'shiny'
  | 'call_response'
  | 'acoustic'
  | 'encore_rush'

/** 山札に入れるスキルカード実体 */
export interface SkillCardInstance {
  instanceId: string
  definition: SkillCardDefinition
  /** レッスン強化済み（+化） */
  upgraded?: boolean
  /**
   * ライブ生成トークン（定義の isToken と二重保持）。
   * spawn 時に必ず true をセットし、永続デッキへ混入させない判定に使う。
   */
  isToken?: boolean
  /**
   * 使い切り（定義の exhaust と二重保持）。
   * カテゴリーに依らず使用後は除外へ送る判定に使う。
   */
  exhaust?: boolean
  /** カスタム衣装（1枚につき最大1つ） */
  costumeId?: CostumeId
}

/** 消費アイテム定義（items.json） */
export interface ItemDefinition {
  id: string
  name: string
  /** 休憩エリアでの購入トキメキ */
  cost: number
  description: string
  effects: ItemEffect[]
  /** ライブ外でも使える（救急セットなど） */
  usableOutsideLive?: boolean
}

/** @deprecated 互換用エイリアス。新コードは SkillCardDefinition を使う */
export type CardDefinition = SkillCardDefinition

/** @deprecated 互換用エイリアス */
export type CardInstance = SkillCardInstance

/** シナジー条件の種類 */
export type SynergyCondition = 'tags' | 'distinct_prefix' | 'any_prefix_count'

/** シナジー定義（synergies.json）／編成パッシブにも流用 */
export interface SynergyDefinition {
  id: string
  name: string
  requiredTags?: Record<string, number>
  condition?: SynergyCondition
  distinctPrefix?: string
  minDistinct?: number
  bonusMult: number
  description: string
  /** 発動時に最大スタミナへ加算（例: フルメンバー・ライブ） */
  maxStaminaBonus?: number
  /** 毎ターン開始時のボルテージ加算（ユニット3人連携など） */
  turnStartVoltage?: number
  /** 毎ターン開始時の輝き加算 */
  turnStartFocus?: number
  /** 毎ターン初期APへの加算（全学年ハーモニーなど） */
  startingApBonus?: number
  /** 各ライブ開始時の輝き加算 */
  startingFocus?: number
  /** 各ライブ開始時のみのボルテージ加算 */
  startingVoltage?: number
  /**
   * any_prefix_count 用: カウントから除外するタグ
   * （例: grade_その他 を同学年シナジーから外す）
   */
  excludedTags?: string[]
  /**
   * any_prefix_count 用: タグごとの「このシナジーで有効な最大人数」。
   * 実際の人数がこれを超えるとそのタグは上位シナジー向けとみなし対象外。
   */
  prefixCountMax?: Record<string, number>
}

/** レリック定義（relics.json）。cost はトキメキ消費量 */
export interface RelicDefinition {
  id: string
  name: string
  cost: number
  description: string
  /** 省略時は normal。boss はショップ・通常報酬から除外 */
  tier?: RelicTier
  /** 新形式：複数効果を組み合わせ可能 */
  effects?: RelicEffect[]
  /** 旧形式互換の単一効果 */
  effectType?: RelicEffectType
  targetTag?: string
  value?: number
  /** 旧形式の閾値・人数条件 */
  threshold?: number
}

/** 初期祝福の変化球タグ */
export type StartBlessingTag = 'normal' | 'high_risk' | 'stage_slot'

/** 初期祝福効果 */
export type StartBlessingEffect =
  | { type: 'tokimeki'; value: number }
  | { type: 'stage_slot'; value: number }
  | { type: 'awaken_random'; value: number }
  | { type: 'grant_random_item'; count: number }
  | { type: 'grant_random_normal_relic'; count: number }
  | { type: 'max_gauge_bonus'; value: number }
  | { type: 'first_turn_ap'; value: number }
  | {
      type: 'add_curse_to_deck'
      curseId: 'curse_anxiety' | 'curse_fatigue'
      count: number
    }

/** ラン開始時の初期祝福定義（startBlessings.json） */
export interface StartBlessingDefinition {
  id: string
  name: string
  description: string
  tag: StartBlessingTag
  effects: StartBlessingEffect[]
}

/** 山札・手札・捨て札 */
export interface DeckState {
  /** 末尾が山札の一番上 */
  drawPile: SkillCardInstance[]
  hand: SkillCardInstance[]
  discardPile: SkillCardInstance[]
}

/**
 * ダンジョン探索中の状態。
 * ライブ（1ステージ）はターン制APバトル。
 */
export interface ExplorationState extends DeckState {
  floor: number
  targetScore: number
  score: number
  /** 目標スコア到達済み（FEVER）。即終了せず完走可能 */
  isTargetCleared: boolean
  /** 残りターン数（ライブ） */
  remainingTurns: number
  /** 現在ターンの残りAP */
  ap: number
  /** このターン開始時のAP（表示用） */
  turnAp: number
  /** ボルテージ（10につきアピール倍率+0.2） */
  voltage: number
  /** 輝き（アピール基礎点に加算） */
  focus: number
  /** このターンに使用したカード枚数 */
  cardsPlayedThisTurn: number
  tokimeki: number
  relics: RelicDefinition[]
  isBoss: boolean
  stamina: number
  mental: number
  poolTag: string
  routeType: RouteType | null
  bossId: string | null
  stageTitle: string
  stageDetail: string
  /** 1ターンに使える最大カード枚数（ボスギミック） */
  maxPlayCards: number
  /**
   * ボスの fixed_redraws 相当。
   * ライブ開始ターンのAPをこの値に固定する（null なら通常計算）。
   */
  fixedOpeningAp: number | null
  /** カード使用ごとのスタミナ消費（ボスギミック） */
  actionStaminaCost: number
  /** 属性ごとの基礎点ペナルティ */
  tagBasePenalties: Record<string, number>
  rewardTokimekiRate: number
  eliteCardReward: boolean
  clearTokimekiBonus: number
  /** ステージに立つメンバー実体（activeMemberIds から解決） */
  unit: MemberDefinition[]
  /** CENTERメンバーの id */
  centerMemberId: string
  /** 編成パッシブ倍率の合計（スタイル補正のアピール倍率も含む） */
  unitPassiveMult: number
  /** 少人数スタイルによる毎ターンAP加算 */
  unitApBonus: number
  /** このランのスタミナ上限（フルメンバー等で増える） */
  maxStamina: number
  /** このランのメンタル上限 */
  maxMental: number
  /** 直前に使用したカードの色（ステージ演出） */
  lastPlayedColor: string | null
  /** 直前にアピールしたメンバーID（汎用はCENTER） */
  lastPlayedMemberId: string | null
  /** ライブ中に除外された使い切りカード */
  exhaustedPile: SkillCardInstance[]
  /** 5ターン分の注目パート予報（末尾がクライマックス ALL） */
  partForecast: SpotlightPart[]
  /** 発動中のアンセム（ライブ終了まで） */
  activeAnthems: ActiveAnthem[]
  /** エールゲージ（0〜100） */
  yellGauge: number
  /** センター・バースト使用済みか */
  centerBurstUsed: boolean
  /** このターンのアンコール・ドロー使用回数 */
  encoreDrawsThisTurn: number
  /** このターンの手札入れ替え残り回数 */
  mulliganUsesThisTurn: number
  /** 選択した学校（グループ） */
  selectedSchool: string
  /** ランダム学校スタートか */
  isRandomSchoolStart: boolean
  /** 獲得済みメンバー */
  ownedMembers: OwnedMember[]
  /** ステージに出すメンバーID（1〜stageSlotLimit） */
  activeMemberIds: string[]
  /** ステージ出場枠（ショップ拡張で増加） */
  stageSlotLimit: number
  /** Liella! など：次ターンへ持ち越すAP */
  carriedAp: number
  /** 学校パッシブ：ライブ開始ボルテージ */
  schoolStartingVoltage: number
  /** 学校パッシブ：1ターン目AP加算 */
  schoolFirstTurnApBonus: number
  /** 学校パッシブ：固有スキル基礎点倍率 */
  schoolUniqueBaseScaleBonus: number
  /** 学校パッシブ：輝き獲得倍率 */
  schoolFocusGainRate: number
  /** 学校パッシブ：メンタル回復倍率 */
  schoolMentalHealRate: number
  /** 学校パッシブ：AP持ち越し上限 */
  schoolCarryApMax: number
  /** 学校パッシブ：スカウト割引額 */
  schoolScoutDiscount: number
  /** 学校パッシブ：ソロ・デュオ固有ボーナス */
  schoolSmallUnitUniqueBonus: number
  /** 学校パッシブ：越境シナジー追加 */
  schoolCrossoverBonus: number
  /** 今の休憩エリアでスカウト割引がまだ使えるか */
  scoutDiscountAvailable: boolean
  /** ショップ累積：カード強化の利用回数 */
  shopUpgradeUses: number
  /** ショップ累積：カード削除の利用回数 */
  shopDeleteUses: number
  /** ショップ累積：勧誘の利用回数 */
  shopRecruitUses: number
  /** ショップ累積：カスタム衣装の利用回数 */
  shopCostumeUses: number
  /** このライブに適用中の楽曲テーマ（セットリスト） */
  songThemeId: SongThemeId | null
  /** このランのツアーランク（アセンション 0〜10） */
  tourRank: number
  /** ライブ消費アイテム（最大3） */
  items: string[]
  /** このライブ中に除外した枚数（お邪魔・使い切り含む） */
  cardsExhaustedThisLive: number
  /** 次ターン開始時の追加AP */
  nextTurnApBonus: number
  /** 次ターン開始時の追加ドロー */
  nextTurnDrawBonus: number
  /** 次のアピール1回だけ乗算（アンコール準備など） */
  nextAppealMult: number
  /** このターンのアピール最終スコア乗算（メガホン等） */
  turnScoreMult: number
  /** このターン0コストになるインスタンスID */
  zeroCostInstanceIds: string[]
  /**
   * このターンのブレッシングによるコスト軽減。
   * attribute が all のエントリは全カードに適用。
   */
  turnCostBlessings: Array<{
    value: number
    attribute: 'vocal' | 'dance' | 'visual' | 'all'
  }>
  /** このライブ中の手札上限（エクステンドハンドで拡張） */
  currentMaxHandSize: number
  /** このターンのアピール倍率加算（ターン終了時に0） */
  turnMultBonus: number
  /** 次のボルテージ獲得への倍率（消費後1へ） */
  nextVoltageMult: number
  /** 次の輝き獲得への倍率（消費後1へ） */
  nextFocusMult: number
  /** 次ターン開始時のAP減少（適用後0、AP最低1） */
  nextTurnApPenalty: number
  /** パート・ジャックで注目パートを書き換えた直後（UI強調用） */
  partJacked: boolean
  /** メンタル減少を肩代わりするバリア（ライブ終了まで） */
  mentalBarrier: number
  /** ビリーフ：このターン減少無効 */
  beliefThisTurn: boolean
  /** 現在のステージモード */
  stageMode: StageMode
  /** ステージ上にセット中のイミテーション */
  activeImitations: ActiveImitation[]
  /** 強敵・ボス戦の会場トラブル予告（通常ライブは空） */
  troubleSchedule: VenueTroubleIntent[]
  /** 直近のターン終了ログ（トラブル発動など） */
  lastBattleLog: string[]
  /** ライブの最初のターンか（レリック用） */
  isFirstTurnOfLive: boolean
  /** 少人数リトリガー：このターンまだ最初のカードを待っている */
  retriggerArmed: boolean
  /** ツリー型ダンジョンマップ */
  dungeonMap: DungeonMap | null
}

/** 所持できる消費アイテムの上限 */
/** 所持できる消費アイテム枠 */
export const MAX_ITEM_SLOTS = 5

/** レッスン強化のトキメキ費用 */
export const LESSON_UPGRADE_COST = BALANCE_CONFIG.shop.LESSON_UPGRADE_COST
export const SHOP_UPGRADE_BASE_COST = BALANCE_CONFIG.shop.SHOP_UPGRADE_BASE_COST
export const SHOP_UPGRADE_STEP_COST = BALANCE_CONFIG.shop.SHOP_UPGRADE_STEP_COST
export const SHOP_DELETE_BASE_COST = BALANCE_CONFIG.shop.SHOP_DELETE_BASE_COST
export const SHOP_DELETE_STEP_COST = BALANCE_CONFIG.shop.SHOP_DELETE_STEP_COST
export const SHOP_RECRUIT_BASE_COST = BALANCE_CONFIG.shop.SHOP_RECRUIT_BASE_COST
export const SHOP_RECRUIT_PER_MEMBER_COST = BALANCE_CONFIG.shop.SHOP_RECRUIT_PER_MEMBER_COST
export const SHOP_COSTUME_BASE_COST = BALANCE_CONFIG.shop.SHOP_COSTUME_BASE_COST
export const SHOP_COSTUME_STEP_COST = BALANCE_CONFIG.shop.SHOP_COSTUME_STEP_COST

/** ルート種別（旧2択ルート互換） */
export type RouteType = 'event_and_stage' | 'elite_stage' | 'rest_spot' | 'boss' | 'shop'

/** ツリーマップ上のノード種別 */
export type MapNodeType = 'live' | 'elite' | 'event' | 'shop' | 'rest' | 'boss'

/** マップ1マス */
export interface MapNode {
  id: string
  /** 絶対階層（B1F=1, B10F=10…） */
  floor: number
  /** ブロック内行（0〜8） */
  row: number
  /** 横位置インデックス */
  column: number
  type: MapNodeType
  /** ボスノードなら事前確定したボスID */
  bossId?: string
  /** ライブ／強敵／ボスに割り当てられた楽曲テーマ */
  songThemeId?: SongThemeId
}

/** ノード間の接続 */
export interface MapEdge {
  from: string
  to: string
}

/** 9階層ブロックのダンジョンマップ */
export interface DungeonMap {
  /** 0=B1-9, 1=B10-18… */
  blockIndex: number
  nodes: MapNode[]
  edges: MapEdge[]
  /** 現在いるノード（未選択時は null） */
  currentNodeId: string | null
  visitedNodeIds: string[]
  /** 次に選択可能なノード */
  availableNodeIds: string[]
}

/** 1ブロックの階層数 */
export const MAP_BLOCK_SIZE = 9

/** ボスギミック効果の種類 */
export type BossEffectType =
  | 'tag_base_penalty'
  | 'max_play_cards'
  | 'fixed_redraws'
  | 'action_stamina_cost'
  | 'target_score_rate'
  | 'clear_tokimeki_bonus'

/** ボスギミック1件 */
export interface BossEffect {
  type: BossEffectType
  tag?: string
  value: number
}

/** ボス定義（bosses.json） */
export interface BossDefinition {
  id: string
  name: string
  description: string
  effects: BossEffect[]
}

/** 発動したシナジー／編成パッシブ */
export interface TriggeredSynergy {
  id: string
  name: string
  bonusMult: number
  description: string
  turnStartVoltage?: number
  turnStartFocus?: number
  startingApBonus?: number
  startingFocus?: number
  startingVoltage?: number
  /** 発動枠超過（減衰適用済み）か */
  overflow?: boolean
  /** 適用された効果倍率（通常1、超過時は OVERFLOW_SYNERGY_RATE） */
  appliedRate?: number
}

/** 学年タグの許可値 */
export const MEMBER_GRADES: readonly MemberGrade[] = ['1年', '2年', '3年', 'その他']

/**
 * アピール計算の内訳。
 * (基礎点 + focus + レリック加算) × (1 + voltage補正 + 編成パッシブ + メンタル) × レリック乗算
 */
export interface AppealResult {
  baseScore: number
  focus: number
  relicScore: number
  scorePart: number
  voltageBonus: number
  unitPassiveMult: number
  mentalMult: number
  multiplier: number
  relicMultFactor: number
  exactScore: number
  finalScore: number
  triggeredSynergies: TriggeredSynergy[]
}

/** @deprecated 互換用。AppealResult を使う */
export type ScoreResult = AppealResult

/** 1ライブの基本ターン数 */
export const TURNS_PER_LIVE: number = BALANCE_CONFIG.turn.TOTAL_TURNS

/** 注目パート一致時のスコア倍率 */
export const PART_MATCH_MULT: number = BALANCE_CONFIG.live.PART_MATCH_MULT

/** センターリード時のスコア倍率 */
export const CENTER_LEAD_MULT: number = BALANCE_CONFIG.live.CENTER_LEAD_MULT

/** エールゲージ上限 */
export const YELL_GAUGE_MAX: number = BALANCE_CONFIG.live.YELL_GAUGE_MAX

/** カード1枚使用あたりのエール増加 */
export const YELL_PER_CARD: number = BALANCE_CONFIG.live.YELL_PER_CARD

/** ボルテージ獲得時の追加エール */
export const YELL_VOLTAGE_BONUS: number = BALANCE_CONFIG.live.YELL_VOLTAGE_BONUS

/** センター・バーストの効果倍率 */
export const CENTER_BURST_SCALE: number = BALANCE_CONFIG.live.CENTER_BURST_SCALE

export const ANTHEM_EFFECT_TYPES: readonly AnthemEffectType[] = [
  'turn_focus',
  'turn_voltage',
  'on_play_score',
  'on_play_voltage',
  'on_play_ap_every_3',
  'turn_draw',
  'turn_ap',
]

/** 毎ターンの基準ドロー枚数（案B） */
export const BASE_DRAW_COUNT: number = BALANCE_CONFIG.hand.BASE_DRAW_COUNT

/** 手札上限（既定） */
export const MAX_HAND_SIZE: number = BALANCE_CONFIG.hand.MAX_HAND_SIZE

/** 手札上限の絶対最大 */
export const HARD_MAX_HAND_SIZE: number = BALANCE_CONFIG.hand.HARD_MAX_HAND_SIZE

/** 1ライブ中の総カード枚数上限（手札+山札+捨て札） */
export const MAX_LIVE_DECK_CARDS: number = BALANCE_CONFIG.hand.MAX_LIVE_DECK_CARDS

/** @deprecated BASE_DRAW_COUNT を使う。後方互換エイリアス */
export const HAND_SIZE: number = BASE_DRAW_COUNT

/** ターン開始時のAP回復量 */
export const AP_PER_TURN: number = BALANCE_CONFIG.turn.BASE_AP

/** 編成人数の下限・上限 */
export const MIN_UNIT_SIZE = 1
/** 絶対上限（ステージ枠の最大と一致） */
export const MAX_UNIT_SIZE = BALANCE_CONFIG.party.MAX_STAGE_SLOTS

/** @deprecated 可変編成。標準プリセット人数として残す */
export const UNIT_SIZE = 5

/** @deprecated CENTERは centerMemberId で管理する */
export const CENTER_SLOT_INDEX = 0

/** 1ターンに使える最大カード枚数の既定値（0以下は無制限） */
export const MAX_PLAY_CARDS: number = BALANCE_CONFIG.turn.MAX_PLAY_CARDS

/** B1F の突破目標 */
export const FIRST_FLOOR_TARGET_SCORE: number = BALANCE_CONFIG.floor.FIRST_FLOOR_TARGET_SCORE

/** 探索イベント効果の種類 */
export type EventEffectType =
  | 'stamina'
  | 'mental'
  | 'tokimeki'
  | 'add_curse'
  | 'remove_curse'
  | 'gain_member'
  | 'gain_item'

/** 探索イベント1件分の効果 */
export interface EventEffect {
  type: EventEffectType
  value?: number
  curseId?: string
  /** gain_item 時のアイテムID（未指定ならランダム） */
  itemId?: string
}

/** 選択肢の解決方法 */
export type EventChoiceKind = 'guaranteed' | 'dice'

/** ダイス判定で参照する属性タグ */
export type EventDiceTag = IdolAttribute

/** 探索イベントの選択肢 */
export interface EventChoice {
  id: string
  label: string
  description: string
  kind: EventChoiceKind
  diceTag?: EventDiceTag
  baseSuccessRate?: number
  successEffects: EventEffect[]
  failureEffects?: EventEffect[]
  successText: string
  failureText?: string
}

/** 探索イベント定義（events.json） */
export interface EventDefinition {
  id: string
  title: string
  description: string
  choices: EventChoice[]
}

/** 1d100 の判定結果 */
export type DiceOutcome = 'guaranteed' | 'success' | 'great_success' | 'failure'

export interface DiceRollResult {
  roll: number
  successRate: number
  baseRate: number
  tagCount: number
  tag: EventDiceTag | null
  outcome: DiceOutcome
}

/** 互換用定数（旧アクション制） */
export const ACTIONS_PER_FLOOR = TURNS_PER_LIVE
export const REDRAWS_PER_FLOOR = 0
