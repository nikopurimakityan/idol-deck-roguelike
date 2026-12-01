/**
 * バトル・マップ・報酬まわりの主要バランス係数。
 * 調整時はこのファイルを優先して変更する。
 */
export const BALANCE_CONFIG = {
  hand: {
    /** 毎ターン開始時に目指す追加ドロー枚数 */
    BASE_DRAW_COUNT: 5,
    /** 手札上限 */
    MAX_HAND_SIZE: 10,
    /** レリック hand_size_delta 適用後の下限 */
    MIN_HAND_SIZE_FLOOR: 5,
    /** エクステンドハンド等で拡張できる手札上限の絶対最大値 */
    HARD_MAX_HAND_SIZE: 15,
    /** トークン生成暴走防止：1ライブ中の総カード枚数上限（手札+山札+捨て札） */
    MAX_LIVE_DECK_CARDS: 100,
    /** アンコール・ドロー枚数 */
    ENCORE_DRAW_COUNT: 2,
    /** 1ターンあたりのアンコール・ドロー最大回数 */
    MAX_ENCORE_DRAWS_PER_TURN: 2,
    /** 1ターンあたりの手札入れ替え回数 */
    MULLIGAN_USES_PER_TURN: 1,
  },
  turn: {
    TOTAL_TURNS: 5,
    BASE_AP: 3,
    /** 0 以下は無制限。ボスギミックで上書き可能 */
    MAX_PLAY_CARDS: 0,
  },
  live: {
    PART_MATCH_MULT: 1.4,
    CENTER_LEAD_MULT: 1.2,
    CENTER_BURST_SCALE: 1.8,
    YELL_GAUGE_MAX: 100,
    YELL_PER_CARD: 15,
    YELL_VOLTAGE_BONUS: 5,
  },
  /** ステージモード（ハイテンション／クール） */
  stageMode: {
    /** ハイテンション時のアピール最終スコア倍率 */
    HIGH_TENSION_SCORE_MULT: 1.4,
    /** ハイテンション状態でターン終了時のメンタル減少 */
    HIGH_TENSION_END_TURN_MENTAL_LOSS: 10,
    /** クールから別モードへ切り替えたときのAP獲得 */
    COOL_EXIT_AP_GAIN: 2,
  },
  /** 初期祝福・ボスレリック */
  metaProgress: {
    /** 初期祝福の提示枚数 */
    START_BLESSING_CHOICES: 3,
    /** ボスレリックの提示枚数 */
    BOSS_RELIC_CHOICES: 3,
  },
  /** 強敵・ボス戦の会場トラブル予告 */
  venueTrouble: {
    /** 強敵戦でトラブルが発生するターン */
    ELITE_TROUBLE_TURNS: [2, 4],
    /** ボス戦でトラブルが発生するターン */
    BOSS_TROUBLE_TURNS: [1, 3, 4, 5],
    /** メンタルダメージ基礎値（階層・ボスでスケール） */
    TROUBLE_MENTAL_DAMAGE_BASE: 12,
    /** ボルテージ減少基礎値 */
    TROUBLE_CALM_DOWN_BASE: 8,
    /** 強敵の混入お邪魔枚数 */
    TROUBLE_CURSE_COUNT_ELITE: 1,
    /** ボスの混入お邪魔枚数 */
    TROUBLE_CURSE_COUNT_BOSS: 2,
    /** 階層が1つ深くなるごとのメンタル／カームダウン加算 */
    TROUBLE_FLOOR_SCALE: 1,
    /** ボス戦のダメージ倍率 */
    TROUBLE_BOSS_MULT: 1.1,
    /** APロスの基本値 */
    TROUBLE_AP_LOSS_BASE: 1,
  },
  /** 人数別スポットライト補正 */
  unitStyles: {
    solo: {
      uniqueScale: 1.1,
      centerScale: 1.8,
      appealMult: 0.2,
      apBonus: 1,
    },
    duo: {
      uniqueScale: 1.7,
      centerScale: 1.7,
      appealMult: 0.55,
      apBonus: 0,
    },
    trio: {
      uniqueScale: 1,
      centerScale: 1.45,
      appealMult: 0.12,
      apBonus: 0,
    },
    standard: {
      uniqueScale: 1,
      centerScale: 1.5,
      appealMult: 0,
      apBonus: 0,
    },
  },
  /** 参照用：主要なシナジー倍率の目安（実体は synergies.json） */
  synergyMultHints: {
    groupTrio: 1.5,
    groupFull: 3.5,
    attrFocus: 1,
    attrTriple: 1.2,
    crossover3: 1.5,
    crossover5: 3,
    largeGroup6: 2.5,
    fullMember9: 4.5,
    unitPair: 0.6,
    unitTrio: 1.5,
    gradeTrio: 0.8,
    gradeHarmony: 0.5,
    genBond: 0.5,
    gen102: 1.5,
    gen103: 1.5,
    gen104: 2.2,
    gen106: 1.2,
    ogLegend: 1.0,
  },
  survival: {
    MAX_STAMINA: 100,
    MAX_MENTAL: 100,
    FLOOR_STAMINA_COST: 4,
    STAMINA_FATIGUE_THRESHOLD: 30,
  },
  floor: {
    /** 序盤事故を抑える基礎目標（F1通常） */
    FIRST_FLOOR_TARGET_SCORE: 4200,
    /** 中盤〜終盤の歯ごたえ用ステップ（B6〜B9を引き上げ） */
    FLOOR_TARGET_STEP: 920,
    /** 強敵ライブの目標倍率（基礎目標×この値） */
    ELITE_TARGET_RATE: 1.15,
    /** ボスライブの既定目標倍率（ボス個別指定が無いとき） */
    BOSS_TARGET_RATE: 1.0,
    REWARD_BASE: 28,
    REWARD_PER_FLOOR: 20,
    REWARD_ACTION_BONUS: 28,
    BOSS_CLEAR_TOKIMEKI_BONUS: 55,
    /**
     * B3F / B6F（ブロック終端以外のボス）撃破時に最大スタミナの何割を回復するか。
     * Slay the Spire のボス後回復に相当。
     */
    BOSS_MID_CLEAR_STAMINA_HEAL_RATE: 0.3,
  },
  overkill: {
    ranks: {
      B: { minPercent: 100, rate: 1.0 },
      A: { minPercent: 135, rate: 1.15 },
      S: { minPercent: 165, rate: 1.35 },
      /** 会心プレイで演出が届くよう 190% 超を SS とする */
      SS: { minPercent: 190, rate: 1.5 },
    },
  },
  shop: {
    CARD_ACQUIRE_COST: 30,
    CARD_REMOVE_COST: 15,
    LESSON_UPGRADE_COST: 18,
    /** ショップ：カード強化の基礎価格と累積加算 */
    SHOP_UPGRADE_BASE_COST: 45,
    SHOP_UPGRADE_STEP_COST: 25,
    /** ショップ：カード削除の基礎価格と累積加算 */
    SHOP_DELETE_BASE_COST: 40,
    SHOP_DELETE_STEP_COST: 25,
    /** ショップ：メンバー勧誘の基礎価格と編成人数加算 */
    SHOP_RECRUIT_BASE_COST: 60,
    SHOP_RECRUIT_PER_MEMBER_COST: 15,
    /** ショップ：カスタム衣装の基礎価格と累積加算 */
    SHOP_COSTUME_BASE_COST: 55,
    SHOP_COSTUME_STEP_COST: 25,
    /** カスタム衣装候補の提示枚数 */
    SHOP_COSTUME_CHOICES: 3,
    /** 強敵報酬のカスタム衣装候補数 */
    ELITE_COSTUME_CHOICES: 3,
  },
  /** 人数格差対策（ステージ枠・シナジー上限・少人数／大人数） */
  party: {
    /** 初期のステージ出場枠 */
    INITIAL_STAGE_SLOTS: 4,
    /** 最大ステージ出場枠 */
    MAX_STAGE_SLOTS: 14,
    /** 5枠目解放のショップ価格 */
    STAGE_SLOT_BASE_COST: 45,
    /** 以降1枠増えるごとの価格加算（45 → 70 → 95 …） */
    STAGE_SLOT_COST_STEP: 25,
    /** 100%発動する編成シナジーの上限数 */
    MAX_FULL_SYNERGIES: 3,
    /**
     * 4つ目以降のシナジー効果の減衰率。
     * 0 のとき完全上限（上位 MAX_FULL_SYNERGIES のみ発動、超過は無効）。
     */
    OVERFLOW_SYNERGY_RATE: 0,
    /** 少人数優遇の対象人数 */
    SMALL_PARTY_MAX_MEMBERS: 2,
    /** 少人数時の覚醒Lv効果倍率 */
    SMALL_PARTY_AWAKENING_MULT: 1.1,
    /** 少人数時の固有スキル基礎スケール補正（中央値の底上げ） */
    SMALL_PARTY_BASE_SCORE_MULT: 1.35,
    /** これを超える人数で追加スタミナ負荷・大所帯減衰が発生 */
    LARGE_PARTY_THRESHOLD: 5,
    /** 超過1人あたりのライブ後追加スタミナ消費 */
    LARGE_PARTY_EXTRA_STAMINA_PER_MEMBER: 4,
    /** 超過1人あたりの固有カード基礎スケール減衰 */
    LARGE_PARTY_UNIQUE_SCALE_STEP: 0.03,
    /** 超過1人あたりのシナジー効果係数減衰 */
    LARGE_PARTY_SYNERGY_FACTOR_STEP: 0.04,
  },
} as const

export type BalanceConfig = typeof BALANCE_CONFIG
