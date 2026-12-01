# ローカルLLM量産用データガイド

このドキュメントは、ローカルLLMにそのまま貼り付けて JSON を生成させるための受け皿です。  
プロジェクトの `src/types/game.ts` と現行 JSON（`members.json` / `events.json` / `skillCards.json` / `relics.json`）に準拠しています。

**共通ルール**
- 出力は **JSONのみ**（説明文・Markdown・コメント禁止）
- 未定義のキーを追加しない
- 文字列・数値・真偽値の型を守る
- `id` は英小文字・数字・アンダースコア（既存と重複禁止）

---

## 1. メンバー個性化データ（`src/data/members.json` の各要素へ追記）

既存メンバーオブジェクトに、以下の **任意フィールド** を追加・上書きする。  
必須フィールド（`id`, `name`, `color`, `group`, `attribute`, `description`）は変更しない。

### 許可キー

| キー | 型 | 必須 | 説明 |
|------|-----|------|------|
| `unit` | string | 任意 | 公式ユニットID |
| `grade` | `"1年"\|"2年"\|"3年"\|"その他"` | 任意 | 学年（卒業生は `"その他"`） |
| `generation` | string | 任意 | 期生（例: `"102期"`〜`"106期"`。蓮ノ空向け） |
| `tagline` | string | 任意 | 1行プロフィール／セリフ |
| `uniqueSkill` | object | 任意 | 自動生成固有スキルを上書き |

**表示ルール:** `grade: "その他"` かつ `generation` が `"102期"` / `"103期"` のとき UI は「卒業生（102期）」形式。それ以外は学年表示に期生を併記する。

### `uniqueSkill` の許可キー

| キー | 型 | 必須 | 説明 |
|------|-----|------|------|
| `name` | string | 任意 | 省略時は「◯◯の固有スキル」 |
| `cost` | number | **必須** | APコスト（0以上） |
| `category` | `"appeal"\|"voltage"\|"focus"\|"support"\|"curse"\|"anthem"` | **必須** | `anthem` は使用後除外＋永続効果 |
| `attribute` | `"vocal"\|"dance"\|"visual"\|"free"` | 任意 | 省略時はメンバー属性 |
| `baseScore` | number | 任意 | 基礎点 |
| `voltageGain` | number | 任意 | ボルテージ加算 |
| `focusGain` | number | 任意 | 輝き加算 |
| `drawCount` | number | 任意 | ドロー枚数 |
| `apGain` | number | 任意 | AP加算 |
| `mentalGain` | number | 任意 | メンタル加算 |
| `staminaCost` | number | 任意 | スタミナ消費 |
| `exhaust` | boolean | 任意 | 使い切り |
| `standby` | boolean | 任意 | ターン終了時に手札へ残す |
| `opening` | boolean | 任意 | 1ターン目の初期手札に優先して入る |
| `anthemEffect` | object | `anthem`時必須 | ライブ終了までの永続効果 |
| `description` | string | **必須** | 効果説明 |
| `effects` | SkillEffect[] | 任意 | アーキタイプ効果（後述） |
| `upgradeStyle` | `"scale"\|"cost_down"` | 任意 | レッスン強化方針 |

### `anthemEffect`

```text
{ "type": "turn_focus"|"turn_voltage"|"on_play_score"|"on_play_voltage"|"on_play_ap_every_3"|"turn_draw"|"turn_ap", "value": number }
```

- `turn_focus` … 毎ターン開始時 輝き+value
- `turn_voltage` … 毎ターン開始時 ボルテージ+value
- `on_play_score` … カード1枚使用ごとに スコア+value
- `on_play_voltage` … カード1枚使用ごとに ボルテージ+value
- `on_play_ap_every_3` … 同一ターンに3枚使うたび AP+value
- `turn_draw` … 毎ターン開始時のドロー枚数 +value（手札上限まで）
- `turn_ap` … ヒートアップ：毎ターン開始時 AP +value

### 記述見本（standby / opening / anthem）

```json
{
  "name": "スタンバイキープ",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "apGain": 1,
  "standby": true,
  "description": "AP+1。スタンバイ：ターン終了時も手札に残る。"
}
```

```json
{
  "name": "オープニングスパーク",
  "cost": 1,
  "category": "appeal",
  "attribute": "free",
  "baseScore": 42,
  "opening": true,
  "description": "42点アピール。オープニング：1ターン目の初手に優先して入る。"
}
```

```json
{
  "name": "輝きのアンセム",
  "cost": 2,
  "category": "anthem",
  "attribute": "free",
  "focusGain": 6,
  "anthemEffect": { "type": "turn_focus", "value": 4 },
  "description": "輝き+6し除外。以降毎ターン輝き+4。"
}
```

### 推奨 `unit` ID 一覧

`printemps`, `lily_white`, `bibi`, `cyaron`, `azalea`, `guilty_kiss`, `azuna`, `qu4rtz`, `diverdiva`, `r3birth`（R3BIRTH）, `kaleidoscore`（KALEIDOSCORE）, `5yncri5e`（5yncri5e!）, `edel_note`（Edel Note）, `catChu`（CatChu!）, `sunny_passion`, `cerise_bouquet`（スリーズブーケ）, `dolce`（ドルチェストラ）, `miracos`（みらくらぱーてぃー）, `tasogareno_rinkou`（夕暮れ乃リンカーナ）, `tsubakisakuhana`（椿咲花）, `takizakura`（滝桜）, `chaki`（CHAKI!）, `minoritea`（Mi×Nori=Tea）, `plumina`（Plumina）, `sh1on`（SH1ON）

### 推奨 `generation` 値（蓮ノ空）

`102期`, `103期`, `104期`, `105期`, `106期`

### `group`（既存・変更禁止）

`group_muse`, `group_aqours`, `group_nijigasaki`, `group_liella`, `group_hasunosora`, `group_musical`, `group_ikizulive`

### SkillEffect（`effects` 配列要素）

```text
{ "type": "base_score", "value": number }
{ "type": "voltage", "value": number }
{ "type": "focus", "value": number }
{ "type": "draw", "value": number }
{ "type": "ap", "value": number }
{ "type": "mental", "value": number }
{ "type": "stamina_cost", "value": number }
{ "type": "exhaust_self" }
{ "type": "score_per_cards_played", "value": number }
{ "type": "mult_per_cards_played", "value": number }
{ "type": "zero_cost_other_hand" }
{ "type": "exhaust_other", "reward": "score"|"ap", "value": number }
{ "type": "score_per_exhausted", "value": number }
{ "type": "mult_per_exhausted", "value": number }
{ "type": "mult_per_curse", "value": number }
{ "type": "score_per_curse", "value": number }
{ "type": "next_turn_ap", "value": number }
{ "type": "next_turn_draw", "value": number }
{ "type": "next_appeal_mult", "value": number }
{ "type": "spawn_token", "tokenId": "token_sparkle"|"token_cheer"|"token_step", "count": number, "destination": "hand"|"deck" }
{ "type": "reshuffle_hand", "drawMode"?: "same"|"base" }
{ "type": "extend_hand", "value": number }
{ "type": "blessing_hand", "value": number, "targetAttribute"?: "vocal"|"dance"|"visual"|"all" }
{ "type": "change_part", "part": "vocal"|"dance"|"visual"|"all" }
{ "type": "turn_mult_bonus", "value": number }
{ "type": "next_voltage_mult", "value": number }
{ "type": "next_focus_mult", "value": number }
{ "type": "calm_down", "value": number }
{ "type": "mental_cost", "value": number }
{ "type": "next_turn_ap_loss", "value": number }
{ "type": "mental_barrier", "value": number }
{ "type": "belief" }
{ "type": "stage_mode", "mode": "high_tension"|"cool"|"toggle"|"none" }
{ "type": "imitation", "trigger": "next_turn"|"final_turn", "absorbRate": number, "releaseMult": number }
```

#### カード操作系効果の補足

- `spawn_token` … 0コスト使い切りトークンを生成。`destination: "hand"` は手札へ（上限超過分は捨て札）。`deck` は山札へ混ぜてシャッフル。ライブ中の手札+山札+捨て札が100枚に達すると生成停止。
- `reshuffle_hand` … 使用カード以外の手札のうち、**スタンバイ以外をすべて捨て札**へ送り、`drawMode: "same"`（既定）なら捨てた枚数、`"base"` なら基本ドロー枚数だけ引き直す。
- `extend_hand` … そのライブの手札上限を +value（絶対上限15）。
- `blessing_hand` … このターン、手札の対象属性カードの消費APを -value（最低0）。`targetAttribute` 省略時は `"all"`。

#### パート操作・短期バフ・ブースト・代償系

- `change_part` … パート・ジャック。現在ターンの注目パートを `part` に上書きする。
- `turn_mult_bonus` … ターン限定アトラクト。このターン終了までアピール倍率に +value（例: 0.8〜2.0）。
- `next_voltage_mult` / `next_focus_mult` … 次のボルテージ／輝き獲得量を ×value にして消費（自己消費しないよう、基本gain解決後に付与）。
- `calm_down` … 現在ボルテージ -value（下限0）。
- `mental_cost` … 現在メンタル -value（下限0。メンタルバリア／ビリーフ経由）。
- `next_turn_ap_loss` … 次ターン開始時AP -value（次ターンAPは最低1）。

#### 防御・スタンス・蓄積放出系

- `mental_barrier` … メンタルバリア。メンタル減少を肩代わりするシールドを +value（ライブ終了まで持続）。
- `belief` … ビリーフ。このターン終了まで、メンタル減少およびスタミナ消費を無効化する。
- `stage_mode` … ステージモード切替。`high_tension`（スコア×1.4／ターン終了時メンタル-10）⇔ `cool`（切替時AP+2）。`toggle` は現在ハイテンションならクール、それ以外ならハイテンションへ。
- `imitation` … イミテーション。アピール獲得スコアの一部（`absorbRate`）を吸収蓄積し、`trigger` タイミングで `storedScore × releaseMult` を一括放出。5ターン目終了時に未放出分はフォールバック放出。

```json
{
  "id": "skill_mental_barrier",
  "name": "メンタルバリア",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "description": "メンタルバリア+20。1ドロー。",
  "rarity": "R",
  "effects": [
    { "type": "mental_barrier", "value": 20 },
    { "type": "draw", "value": 1 }
  ]
}
```

```json
{
  "id": "skill_belief",
  "name": "ビリーフ",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "description": "このターン、メンタル減少とスタミナ消費を無効化。輝き+6。",
  "rarity": "SR",
  "effects": [
    { "type": "belief" },
    { "type": "focus", "value": 6 }
  ]
}
```

```json
{
  "id": "skill_stage_toggle",
  "name": "モードチェンジ",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "description": "ハイテンション⇔クールを切り替える。",
  "rarity": "SR",
  "effects": [{ "type": "stage_mode", "mode": "toggle" }]
}
```

```json
{
  "id": "skill_imitation",
  "name": "イミテーション",
  "cost": 2,
  "category": "support",
  "attribute": "free",
  "description": "アピールの半分を蓄積し、次ターン開始時に×2で放出する。",
  "rarity": "SR",
  "effects": [
    {
      "type": "imitation",
      "trigger": "next_turn",
      "absorbRate": 0.5,
      "releaseMult": 2.0
    }
  ]
}
```

```json
{
  "id": "skill_part_jack_all",
  "name": "スポットライトジャック",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "description": "今ターンの注目パートをALLに書き換える。",
  "rarity": "SR",
  "effects": [{ "type": "change_part", "part": "all" }]
}
```

```json
{
  "id": "skill_heatup_anthem",
  "name": "ヒートアップ・アンセム",
  "cost": 2,
  "category": "anthem",
  "attribute": "free",
  "exhaust": true,
  "anthemEffect": { "type": "turn_ap", "value": 1 },
  "description": "除外。以降毎ターン開始時にAP+1。",
  "rarity": "UR"
}
```

```json
{
  "id": "skill_token_atelier",
  "name": "きらめきアトリエ",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "description": "きらめきドレスを2枚手札に生成する。",
  "rarity": "R",
  "effects": [
    { "type": "spawn_token", "tokenId": "token_sparkle", "count": 2, "destination": "hand" }
  ]
}
```

```json
{
  "id": "skill_reshuffle_breeze",
  "name": "セットリスト入替",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "description": "スタンバイ以外の手札を捨て、同枚数引き直す。",
  "rarity": "R",
  "effects": [{ "type": "reshuffle_hand", "drawMode": "same" }]
}
```

### 完成見本（2件）

```json
{
  "id": "muse_honoka",
  "name": "高坂穂乃果",
  "color": "#F38500",
  "group": "group_muse",
  "attribute": "vocal",
  "description": "μ'sのメンバー。属性はVo。",
  "unit": "printemps",
  "grade": "2年",
  "tagline": "みんなで叶える物語だよ！",
  "uniqueSkill": {
    "name": "スパート！",
    "cost": 1,
    "category": "appeal",
    "attribute": "vocal",
    "baseScore": 38,
    "voltageGain": 3,
    "description": "勢いそのままにアピールし、ボルテージも少し上げる。",
    "effects": [{ "type": "score_per_cards_played", "value": 6 }]
  }
}
```

```json
{
  "id": "aqours_chika",
  "name": "高海千歌",
  "color": "#FF9547",
  "group": "group_aqours",
  "attribute": "vocal",
  "description": "Aqoursのメンバー。属性はVo。",
  "unit": "cyaron",
  "grade": "2年",
  "tagline": "元気いっぱい、千歌だよ！",
  "uniqueSkill": {
    "name": "元気全開アピール",
    "cost": 2,
    "category": "appeal",
    "attribute": "vocal",
    "baseScore": 70,
    "voltageGain": 4,
    "focusGain": 6,
    "description": "全力のアピールでスコア・ボルテージ・輝きを同時に伸ばす。",
    "upgradeStyle": "cost_down"
  }
}
```

**LLMへの指示例:** 「上記スキーマに従い、指定メンバーIDの `unit`/`grade`/`generation`/`tagline`/`uniqueSkill` だけを含む差分JSONオブジェクトを1件出力せよ。」

---

## 2. 探索イベント（`src/data/events.json`）

### ルートオブジェクト

| キー | 型 | 必須 |
|------|-----|------|
| `id` | string | ○ |
| `title` | string | ○ |
| `description` | string | ○ |
| `choices` | Choice[] | ○（1つ以上） |

### Choice

| キー | 型 | 必須 | 説明 |
|------|-----|------|------|
| `id` | string | ○ | |
| `label` | string | ○ | |
| `description` | string | ○ | |
| `kind` | `"guaranteed"\|"dice"` | ○ | |
| `diceTag` | `"vocal"\|"dance"\|"visual"` | dice時必須 | |
| `baseSuccessRate` | number | dice時必須 | 0〜100目安 |
| `successEffects` | EventEffect[] | ○ | |
| `failureEffects` | EventEffect[] | 任意 | |
| `successText` | string | ○ | |
| `failureText` | string | dice時推奨 | |

### EventEffect

```text
{ "type": "stamina", "value": number }
{ "type": "mental", "value": number }
{ "type": "tokimeki", "value": number }
{ "type": "add_curse", "curseId": "curse_anxiety"|"curse_fatigue" }
{ "type": "remove_curse" }
{ "type": "gain_member" }
{ "type": "gain_item" }
{ "type": "gain_item", "itemId": string }
```

### 完成見本（2件）

```json
{
  "id": "event_echo_corridor",
  "title": "残響の廊下",
  "description": "ダンジョンの壁が歌声を反響させている。声を乗せると道が開けるかもしれない。",
  "choices": [
    {
      "id": "echo_rest",
      "label": "静かに通り抜ける",
      "description": "無理せず進む。スタミナを少し回復する。",
      "kind": "guaranteed",
      "successEffects": [{ "type": "stamina", "value": 10 }],
      "successText": "息を整えながら廊下を抜けた。スタミナが戻ってきた。"
    },
    {
      "id": "echo_sing",
      "label": "声を重ねてみる（Vo判定）",
      "description": "成功ならトキメキとメンタル。失敗すると不安が混じる。",
      "kind": "dice",
      "diceTag": "vocal",
      "baseSuccessRate": 40,
      "successEffects": [
        { "type": "tokimeki", "value": 20 },
        { "type": "mental", "value": 10 },
        { "type": "gain_item" }
      ],
      "failureEffects": [
        { "type": "mental", "value": -15 },
        { "type": "add_curse", "curseId": "curse_anxiety" }
      ],
      "successText": "残響がハーモニーになり、光の道が現れた。差し入れも手に入った。",
      "failureText": "音が歪み、胸の奥に不安が残った。"
    }
  ]
}
```

```json
{
  "id": "event_practice_room_lock",
  "title": "鍵のかかった練習室",
  "description": "部室の隣の練習室に鍵がかかっている。こじ開けるか、別の入口を探すか。",
  "choices": [
    {
      "id": "lock_force",
      "label": "力ずくで開ける（Da判定）",
      "description": "成功ならトキメキ。失敗するとスタミナを大きく削る。",
      "kind": "dice",
      "diceTag": "dance",
      "baseSuccessRate": 45,
      "successEffects": [{ "type": "tokimeki", "value": 25 }],
      "failureEffects": [{ "type": "stamina", "value": -20 }],
      "successText": "ドアが開き、メモリアルグッズを見つけた。",
      "failureText": "肩を痛めてしまった。スタミナが減った。"
    },
    {
      "id": "lock_leave",
      "label": "諦めて戻る",
      "description": "安全策。変化なし。",
      "kind": "guaranteed",
      "successEffects": [],
      "successText": "無理せず引き返した。"
    }
  ]
}
```

---

## 3. 汎用スキルカード（`src/data/skillCards.json`）

### 許可キー

| キー | 型 | 必須 |
|------|-----|------|
| `id` | string | ○（`skill_` 推奨） |
| `name` | string | ○ |
| `cost` | number | ○ |
| `category` | `"appeal"\|"voltage"\|"focus"\|"support"\|"curse"` | ○ |
| `attribute` | `"vocal"\|"dance"\|"visual"\|"free"` | ○ |
| `baseScore` | number | 任意 |
| `voltageGain` | number | 任意 |
| `focusGain` | number | 任意 |
| `drawCount` | number | 任意 |
| `apGain` | number | 任意 |
| `mentalGain` | number | 任意 |
| `staminaCost` | number | 任意 |
| `exhaust` | boolean | 任意 |
| `isCurse` | boolean | 任意（お邪魔のみ true） |
| `description` | string | ○ |
| `color` | string | 任意（`#RRGGBB`） |
| `rarity` | `"N"\|"R"\|"SR"\|"UR"` | 推奨 |
| `effects` | SkillEffect[] | 任意（§1 と同じ） |
| `upgradeStyle` | `"scale"\|"cost_down"` | 任意 |

### 完成見本（2件）

```json
{
  "id": "skill_combo_rush",
  "name": "コンボラッシュ",
  "cost": 1,
  "category": "appeal",
  "attribute": "free",
  "baseScore": 20,
  "description": "このターンにプレイした枚数×12を基礎点に加算。",
  "rarity": "R",
  "effects": [{ "type": "score_per_cards_played", "value": 12 }]
}
```

```json
{
  "id": "skill_encore_prep",
  "name": "アンコール準備",
  "cost": 1,
  "category": "support",
  "attribute": "free",
  "exhaust": true,
  "description": "次のアピール1回だけ最終倍率×2.0。",
  "rarity": "SR",
  "effects": [{ "type": "next_appeal_mult", "value": 2 }]
}
```

---

## 4. レリック（`src/data/relics.json`）

### 許可キー

| キー | 型 | 必須 |
|------|-----|------|
| `id` | string | ○（`relic_` 推奨） |
| `name` | string | ○ |
| `cost` | number | ○（ショップ価格・トキメキ） |
| `description` | string | ○ |
| `effects` | RelicEffect[] | ○（1つ以上） |

旧形式の `effectType` / `value` / `targetTag` / `threshold` も読み込めるが、**新規は `effects` 配列のみ**を使う。

### RelicEffect

```text
{ "type": "add_score", "value": number }
{ "type": "add_mult", "value": number }
{ "type": "tag_bonus", "tag": string, "value": number }
{ "type": "voltage_when_cards_played", "threshold": number, "value": number }
{ "type": "focus_when_exhausted", "value": number }
{ "type": "zero_cost_score_bonus", "value": number }
{ "type": "mult_per_curse_in_deck", "value": number }
{ "type": "retrigger_first_if_unit_le", "maxUnit": number }
{ "type": "extra_draw_if_unit_ge", "minUnit": number, "value": number }
{ "type": "first_turn_ap", "value": number }
{ "type": "final_score_mult", "value": number }
```

`tag_bonus.tag` の例: `vocal`, `dance`, `visual`, `year_1`, `unit_luna`（既存互換）／編成タグはメンバー側の `unit_` / `grade_` とは別系統。

### 完成見本（2件）

```json
{
  "id": "relic_combo_mic",
  "name": "連打マイク",
  "cost": 45,
  "description": "1ターンに4枚以上カードを切るたびボルテージ+10。",
  "effects": [{ "type": "voltage_when_cards_played", "threshold": 4, "value": 10 }]
}
```

```json
{
  "id": "relic_spotlight_lens",
  "name": "スポットライトレンズ",
  "cost": 70,
  "description": "アピール時の最終スコア×1.25。",
  "effects": [{ "type": "final_score_mult", "value": 1.25 }]
}
```

---

## 付録: 編成シナジー（参照のみ・LLMは通常編集しない）

`synergies.json` に以下が追加済み：

- `syn_unit_pair` … 同 `unit_` 2人以上 → 倍率+0.6
- `syn_unit_trio` … 同 `unit_` 3人以上 → 倍率+1.5 & 毎ターン Volt+5
- `syn_grade_trio` … 同 `grade_`（1〜3年のみ。`その他`除外）3人以上 → 倍率+0.8
- `syn_grade_harmony` … `grade_1年`/`2年`/`3年` 各1以上 → 倍率+0.5 & AP+1 & ライブ開始輝き+8
- `syn_gen_102_triangle` … `generation_102期`×3 → 蓮ノ大三角（倍率+1.5 & 開始輝き+10）
- `syn_gen_103_triple` … `generation_103期`×3 → 蓮ノ三連華（倍率+1.5 & 開始Volt+15）
- `syn_gen_104_quad` … `generation_104期`×4 → 蓮ノ小四辺形（倍率+2.2 & 毎ターン輝き+4 & AP+1）
- `syn_gen_106_bond` … `generation_106期`×3 → 106期の絆（倍率+1.2 & 開始輝き+6）
- `syn_gen_bond` … 同 `generation_` 2人以上（上位期生シナジー未達分のみ）→ 同期の絆（倍率+0.5）
- `syn_og_legend` … `grade_その他`×3以上 → 伝説のOG（倍率+1.0 & 毎ターン Volt+4）

メンバーに `unit` / `grade` / `generation` を埋めるほど、これらのシナジーが発動しやすくなる。
