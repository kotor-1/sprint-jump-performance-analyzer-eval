# Antigravity 開発プロンプト集（Flask + Fly.io版）
## Sprint 10m & Jump Performance Analyzer

---

## 前提

- Flask + Fly.io によるWebアプリ
- データ保存機能なし（計測→計算→結果表示の使い切り）
- フロントエンド：HTML + JavaScript（フレームワーク不使用）
- 動画はブラウザ側（JavaScript）で処理。サーバーにアップロードしない

---

## フェーズ構成

| フェーズ | 内容 | 依存 |
|----------|------|------|
| Phase 1 | プロジェクト基盤 + 動画プレイヤー | なし |
| Phase 2 | Sprint解析（イベント登録 → 計算 → 結果表示） | Phase 1 |
| Phase 3 | Jump解析 — CMJ / CMJ腕振り | Phase 1 |
| Phase 4 | Jump解析 — RJ（両足・片足） | Phase 3 |

---

## Phase 1：プロジェクト基盤 + 動画プレイヤー

```
「Sprint Jump Performance Analyzer」というFlask Webアプリを新規作成してください。

■ 設計書
プロジェクトフォルダ内の Sprint_Jump_Performance_Analyzer_設計書_v2.md を必ず最初に読み込み、全体像を把握してください。このファイルがすべての仕様の根拠です。

■ 今回のスコープ（Phase 1）
1. Flaskプロジェクトの基盤構築
2. 動画プレイヤーコンポーネント（JavaScript）
3. ホーム画面

■ アーキテクチャ方針

このアプリは「ブラウザで完結する計算ツール」です。

- 動画ファイルはサーバーにアップロードしない。ブラウザのJavaScript側でローカルに読み込み、<video>要素で再生する
- 計算ロジックもすべてJavaScript側で実行する
- Flaskは画面（HTML）の配信のみを担当する
- データ保存機能はない（選手管理・履歴・DB は一切不要）

■ 1. プロジェクト構成

```
project/
├── app.py                    # Flaskアプリ本体（ルーティングのみ）
├── requirements.txt          # Flask, gunicorn
├── Dockerfile                # Fly.io用
├── fly.toml                  # Fly.io設定
├── templates/
│   ├── base.html             # 共通レイアウト
│   ├── index.html            # ホーム画面
│   ├── sprint.html           # Sprint解析（Phase 2）
│   └── jump.html             # Jump解析（Phase 3-4）
└── static/
    ├── css/
    │   └── style.css
    └── js/
        ├── video-player.js   # 動画プレイヤーモジュール
        ├── sprint.js         # Sprint計算ロジック（Phase 2）
        └── jump.js           # Jump計算ロジック（Phase 3-4）
```

app.py のルーティング：
- / → index.html
- /sprint → sprint.html
- /jump → jump.html

■ 2. 動画プレイヤーコンポーネント（video-player.js）

設計書セクション5（共通操作仕様）とセクション8（技術制約）に従ってください。
これがアプリ全体の基盤になる最重要コンポーネントです。

機能要件：

(a) 動画ファイル読み込み
- <input type="file" accept="video/*"> で動画を選択
- 選択した動画をURL.createObjectURL()で<video>要素にセット
- サーバーにはアップロードしない

(b) fps入力
- デフォルト値：240
- 手動入力フィールド（数値入力）
- fps警告システム：
  - fps >= 120：警告なし
  - 30 < fps < 120：黄色警告「精度が低下する可能性があります」
  - fps <= 30：赤色警告「CT測定に適さないフレームレートです」
- 注意：ブラウザのHTML5 <video> APIでは動画メタデータからfpsを自動取得できないため、手動入力とする

(c) 再生コントロール
- 再生 / 一時停止ボタン
- 速度変更：0.25x / 0.5x / 1x（ボタンまたはセレクト）
- シークバー（<input type="range">）

(d) コマ送り（最重要機能）
- 「◀ -1」「+1 ▶」ボタン
- 押すと動画を一時停止し、1フレーム分だけseekする
- 1フレームの時間 = 1 / fps
- コマ送り実装：video.currentTime += (1 / fps) または -= (1 / fps)
- 現在のフレーム番号を常時表示：frame = Math.round(video.currentTime * fps)
- 表示例：「Frame: 1234」
- ボタンは大きく押しやすいサイズにする（スマートフォンでの操作を想定）

(e) 外部API
- getCurrentFrame() 関数をエクスポート。現在のフレーム番号（int）を返す
- Sprint/Jump画面のイベント登録ボタンからこの関数を呼び出す

■ 3. ホーム画面（index.html）

シンプルなメニュー画面：
- 「Sprint 解析」ボタン → /sprint へ遷移
- 「Jump 解析」ボタン → /jump へ遷移
- アプリ名「Sprint 10m & Jump Performance Analyzer」をタイトル表示

■ UI方針
- スマートフォンでの使用を第一に考える（レスポンシブ）
- 縦向き表示を基本とする
- 動画プレイヤーは画面上部、操作パネルは画面下部
- 色使いはシンプルに。白背景、黒テキスト、アクセントカラーは1色（青系）
- 過度な装飾は不要

■ Fly.io デプロイ設定
- Dockerfile：python:3.11-slim ベース、gunicornで起動
- fly.toml：最小構成（1shared-cpu, 256MB）

■ 注意事項
- sprint.html と jump.html はこのフェーズでは空のテンプレート（「準備中」表示）でOK
- sprint.js と jump.js も空ファイルでOK
- データベースは一切不要。requirements.txt にDB関連パッケージを入れないこと
```

---

## Phase 2：Sprint解析

```
Sprint Jump Performance Analyzerの Phase 2 を実装してください。

■ 設計書
プロジェクトフォルダ内の Sprint_Jump_Performance_Analyzer_設計書_v2.md を必ず最初に読み込んでください。特にセクション3（Sprint解析仕様）全体を熟読してください。

■ 今回のスコープ（Phase 2）
Sprint解析画面（sprint.html + sprint.js）の完全実装。

■ 画面構成（sprint.html）

上部：動画プレイヤー（video-player.js を呼び出し）
下部：以下の操作パネル

操作パネルの構成：
1. 区間距離入力（デフォルト10m、変更可能、1〜100m）
2. イベント登録ボタン群
3. 登録済みイベント一覧
4. 結果表示エリア

■ ワークフロー

Step 1：動画選択 → fps入力（動画プレイヤー側で処理済み）

Step 2：区間距離の入力

Step 3：イベント登録（以下の順序）

(a) Start通過
- 「Start 登録」ボタンを押す → 動画プレイヤーのgetCurrentFrame()で現在フレームを取得・記録
- ボタンの色が変わり、登録済みフレーム番号を表示（例：「Start: Frame 480」）

(b) End通過
- 「End 登録」ボタン → 同様に記録

(c) CT登録（複数歩、推奨3〜8歩）
- 「Touchdown 登録」ボタンと「Toe-off 登録」ボタンを交互に押す
- 現在どちらを登録すべきかをUIで明示する：
  - Touchdownを待っている状態：「TD登録」ボタンをハイライト、「TO登録」ボタンをグレーアウト
  - Toe-offを待っている状態：逆
- 登録するたびに一覧に追加表示：
  「CT 1歩目：TD=Frame 520, TO=Frame 560 → CT=0.167s」
  「CT 2歩目：TD=Frame 600, TO=Frame 638 → CT=0.158s」
  ...
- CT値はリアルタイムで計算して表示する（fps入力値を使って）

(d) 「CT登録完了」ボタンで接地時間の登録を終了

Step 4：「Undo」ボタン
- 直前のイベント登録を1つ取り消す
- Start/End/TD/TOのいずれであっても直前の1つを削除

Step 5：全イベント登録後 →「計算」ボタンで結果を算出

■ 計算ロジック（sprint.js）

設計書セクション3.3の計算式に厳密に従うこと。

入力：fps, distance, startFrame, endFrame, touchdowns[], toeoffs[]

計算：
- t = frame / fps
- speed = distance / (t_end - t_start)
- CT_i = t_toeoff_i - t_touchdown_i
- ct_mean = mean(CT_i)
- ct_sd = sqrt( mean( (CT_i - ct_mean)^2 ) )  ← 母標準偏差
- ct_min = min(CT_i)
- ct_max = max(CT_i)

■ バリデーション（設計書セクション3.5に厳密に従う）

エラー（赤色表示、計算ボタン無効化）：
- End <= Start
- 任意のCTペアで Toe-off <= Touchdown

警告（黄色表示、計算は可能）：
- CT < 0.050s または CT > 0.300s
- Speed < 3.0 または Speed > 12.0

バリデーションはイベント登録のたびにリアルタイムで実行すること。

■ 結果表示

計算完了後、結果表示エリアに以下を表示：

- Speed: X.XX m/s（小数2桁）
- CT平均: X.XXX s（小数3桁）
- CT SD: X.XXX s（小数3桁）
- CT最小: X.XXX s（小数3桁）
- CT最大: X.XXX s（小数3桁）
- 歩数: N

■ リセット機能
- 「リセット」ボタンで全イベントをクリアし、初期状態に戻す

■ 注意事項
- データベースへの保存は行わない
- 区間名の保存機能は実装しない
- 結果はブラウザ上に表示するだけ（ページを離れたら消える）
```

---

## Phase 3：Jump解析 — CMJ

```
Sprint Jump Performance Analyzerの Phase 3 を実装してください。

■ 設計書
プロジェクトフォルダ内の Sprint_Jump_Performance_Analyzer_設計書_v2.md を必ず最初に読み込んでください。特にセクション4.1（CMJ）とセクション6.3（Jump解析画面）を参照してください。

■ 今回のスコープ（Phase 3）
Jump解析画面（jump.html + jump.js）の枠組みと、CMJ / CMJ（腕振り有り）の実装。

■ 画面構成（jump.html）

タブ切替で5つのモードを持つ：
- 「CMJ」タブ（今回実装）
- 「CMJ（腕振り）」タブ（今回実装）
- 「RJ」タブ（Phase 4で実装。今回は「準備中」表示）
- 「片足RJ 右」タブ（同上）
- 「片足RJ 左」タブ（同上）

タブ切替はJavaScriptで実装（ページ遷移なし）。

各タブ内の構成：
- 上部：動画プレイヤー（video-player.jsを共有。タブ切替時も動画は維持）
- 下部：イベント登録パネル + 結果表示

■ CMJ / CMJ（腕振り有り）のワークフロー

Step 1：動画選択 → fps入力

Step 2：イベント登録

(a) 「Takeoff 登録」ボタン → getCurrentFrame()で記録
   - 登録後、フレーム番号を表示（例：「Takeoff: Frame 1200」）

(b) 「Landing 登録」ボタン → 同様に記録
   - 登録後、フレーム番号を表示（例：「Landing: Frame 1340」）

Step 3：Undo（直前の登録を1つ取り消し）

Step 4：「計算」ボタンで結果を算出

■ 計算ロジック（jump.js）

設計書セクション4.1の計算式に厳密に従うこと。

入力：fps, takeoffFrame, landingFrame

計算：
- t_takeoff = takeoffFrame / fps
- t_landing = landingFrame / fps
- FT = t_landing - t_takeoff
- height_m = 9.81 * FT * FT / 8
- height_cm = height_m * 100

■ バリデーション

エラー（赤色、計算ボタン無効化）：
- Landing <= Takeoff

警告（黄色、計算は可能）：
- height < 5cm または height > 80cm

■ 結果表示

- CMJ: XX.X cm（小数1桁）　※タブがCMJ（腕振り）の場合は「CMJ（腕振り）: XX.X cm」
- 滞空時間: X.XXX s（小数3桁）

■ CMJとCMJ（腕振り有り）の違い
- UIの違い：タブ名と結果表示のラベルのみ
- 計算ロジック：完全に同一
- 内部的な種別区分（表示用）：CMJ / CMJ_ARM

■ リセット機能
- 「リセット」ボタンで全イベントクリア

■ 注意事項
- データベースへの保存は行わない
- RJタブの中身はPhase 4で実装する。今回は「準備中」のプレースホルダーだけ置く
```

---

## Phase 4：Jump解析 — RJ（両足・片足）

```
Sprint Jump Performance Analyzerの Phase 4（最終フェーズ）を実装してください。

■ 設計書
プロジェクトフォルダ内の Sprint_Jump_Performance_Analyzer_設計書_v2.md を必ず最初に読み込んでください。特にセクション4.2（RJ）と4.3（片足RJ）を熟読してください。RJのイベント登録構造は複雑です。設計書のイベント登録順序の記述を正確に理解してから実装に入ってください。

■ 今回のスコープ（Phase 4）
Jump解析画面の残り3タブ（RJ、片足RJ右、片足RJ左）を実装。

■ RJ イベント登録構造（最重要 — 正確に実装すること）

反復数はデフォルト5回。UIから変更可能（3〜10回、数値入力またはセレクト）。

5反復の場合の登録イベント総数：
- Touchdown（TD）：6回（TD₁〜TD₆）
- Toe-off（TO）：5回（TO₁〜TO₅）
- 合計：11イベント

登録順序（これが正確であることが最重要）：
TD₁ → TO₁ → TD₂ → TO₂ → TD₃ → TO₃ → TD₄ → TO₄ → TD₅ → TO₅ → TD₆

重要なルール：
- 「Landing」という用語はRJでは絶対に使わない
- 次の接地はすべて「Touchdown」と表記する
- TD₆は「5回目の反復の滞空後の接地」だが、UIでも「TD 6」と表記する

■ RJタブのワークフロー

Step 1：動画選択 → fps入力

Step 2：反復数の設定
- デフォルト5。セレクトボックスで3〜10に変更可能
- 反復数を変更すると登録イベント数が再計算される（N反復 → TD: N+1回, TO: N回, 合計: 2N+1）

Step 3：イベント登録
- 画面上部にガイドを常時表示：
  「TD 1 を登録してください（1/11）」
  →「TO 1 を登録してください（2/11）」
  →「TD 2 を登録してください（3/11）」
  → ... →「TD 6 を登録してください（11/11）」

- ボタン制御：
  - TD を登録すべき状態：「Touchdown 登録」ボタンのみアクティブ、「Toe-off 登録」はグレーアウト
  - TO を登録すべき状態：逆

- 反復の進捗を表示：「反復: 1/5」〜「5/5」
  - 1反復のカウント条件：TD_i と TO_i の両方が登録された時点で i 反復目完了
  - TD₆の登録で「全完了」

- 登録済みイベントの一覧表示：
  「反復1: TD₁=Frame 1000, TO₁=Frame 1040, TD₂=Frame 1080」
  「  → CT=0.167s, FT=0.167s, Height=3.4cm, RJ=0.20」
  ...のように、各反復の計算結果をリアルタイム表示

Step 4：Undo（直前のイベントを1つ取り消し、ガイドを1ステップ戻す）

Step 5：全イベント登録完了 → 自動的に結果を計算・表示

■ 計算ロジック（jump.js に追加）

設計書セクション4.2の計算式に厳密に従うこと。

各反復 i（i = 1〜N）：
- CT_i = (toeoff_i - touchdown_i) / fps
- FT_i = (touchdown_(i+1) - toeoff_i) / fps
- height_i_m = 9.81 * FT_i * FT_i / 8
- height_i_cm = height_i_m * 100
- rj_index_i = height_i_m / CT_i

集計：
- rj_mean = mean(rj_index_i)
- rj_max = max(rj_index_i)
- rj_sd = sqrt( mean( (rj_index_i - rj_mean)^2 ) )  ← 母標準偏差

■ バリデーション

エラー（赤色、該当反復ハイライト）：
- TD_i >= TO_i（接地中にToe-offがTouchdownより前）
- TO_i >= TD_(i+1)（離地後の次の接地が離地より前）

警告（黄色、計算は可能）：
- 両足RJ: RJ < 0.2 または RJ > 3.5
- 片足RJ: RJ < 0.05 または RJ > 1.5
- CT < 0.050s または CT > 0.400s

■ 結果表示

メイン表示（常時表示）：
- RJ平均: X.XX ※単位表示なし（設計書の指定）
- RJ最高: X.XX
- RJ SD: X.XX
- 反復数: N

各反復の表示（常時表示）：
- 反復1: RJ = X.XX
- 反復2: RJ = X.XX
- ...

詳細表示（「詳細を表示」ボタンで展開）：
- 各反復のCT: X.XXX s
- 各反復のFT: X.XXX s
- 各反復のheight: XX.X cm

■ 片足RJ（右 / 左）タブ
計算ロジック、ワークフロー、UIは両足RJと完全に同一。違いは以下のみ：
- タブ名：「片足RJ 右」「片足RJ 左」
- バリデーション閾値：RJ < 0.05 または RJ > 1.5（両足より狭い範囲）

追加機能 — 左右差の表示：
- 片足RJ右タブと片足RJ左タブの両方で計算結果がある場合（同じブラウザセッション内で両方計測した場合）、左右差を表示する
- 左右差（%） = |R_avg - L_avg| / max(R_avg, L_avg) * 100（小数1桁）
- JavaScriptの変数で右と左の直近の結果を保持し、もう一方のタブの結果と比較する

■ リセット機能
- 各タブ内に「リセット」ボタン。そのタブのイベントのみクリア
- 左右差表示用の保持データもクリアするかどうかは確認ダイアログを出す

■ 注意事項
- データベースへの保存は一切行わない
- ページをリロードすると全データが消える（それで正しい）
- 左右差の閾値警告（15%以上で注意表示など）は実装しない
```

---

## 補足：各フェーズ実行時の注意

1. **設計書をプロジェクトフォルダに入れておく** — 各プロンプトの冒頭で読み込みを指示しています

2. **フェーズ順に実行する** — Phase 1 → 2 → 3 → 4 の順序を守ってください

3. **各フェーズ完了後の動作確認**
   - `python app.py` でローカル起動
   - ブラウザで http://localhost:5000 を開いて確認
   - スマートフォンの動画ファイルで動作確認（PCでテスト用動画を使ってもOK）

4. **Fly.ioへのデプロイ**
   - Phase 1完了時点でデプロイ可能
   - `fly deploy` で更新

5. **問題が起きたら設計書を根拠に修正指示**
   - 例：「設計書セクション4.2のイベント登録順序と異なっています。TD₁→TO₁→TD₂→...の交互順序で登録させてください」
   - 例：「RJタブで'Landing'という表記が使われています。設計書の指定通り、すべて'Touchdown'に変更してください」
