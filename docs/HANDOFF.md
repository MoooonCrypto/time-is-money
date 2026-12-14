# 引き継ぎ・積み残しタスク

最終更新: 2026-11-22（GitHub Actions による macOS ビルドと UI テストの導入後）
README.md の「3. 実装状況」「7. 実機で確認する順番」「9. クラウドで未検証のもの」とあわせて読んでください。

## ビルド検証の状況

- クラウドの Linux コンテナでは Swift をビルドできない。macOS のビルドは GitHub Actions（`.github/workflows/ios-ci.yml`）で行い、全 Swift ターゲットの Simulator 向けビルドは run 1〜11 ですべて成功した。
- CI は手動実行のみ。読み取り権限だけで動き、結果は artifact に出す。
- 最後に画面まで確認できたのは run 11（ライトの 01〜10、ダークの全画面）。それ以降の修正は、コード検証だけ通した状態で未確認：
  - ダークモードでシートのヘッダー色が明るいままになる問題（`src/ui/navigation.ts` の `useHeaderOptions`）
  - 編集カード内の区切り線
  - 権限がないときの「制限を追加」ボタン無効化
  - Maestro で編集シートの表示を待つステップ（`extendedWaitUntil`）
- 起動時の白画面の原因は、Screen Time の認可状態を JS スレッドで同期的に読んでいたこと（XPC が止まる）。非同期化で解消済み。**ネイティブの同期 API を描画中に呼ばないこと。**

### CI の運用メモ
- 手動で実行する。1回あたり約35〜40分（xcodebuild 約15分、シミュレータ起動 約10分）。
- 結果（スクリーンショット・動画・ログ）は Actions の artifact だけに出す。リポジトリには書き込まない（読み取り権限のみ）。
- Maestro の iOS ドライバが起動待ちでタイムアウトすることがある → 待ち時間を延長し、暖機と1回の再試行を入れてある。
- `takeScreenshot` は相対名で指定する（絶対パスは Maestro が拒否する）。`appId` は直接書く（`${APP_ID}` は展開されなかった）。
- 成果物の zip（動画）は Actions の画面からダウンロードする（クラウドのサンドボックスからは blob ストレージに届かない）。
- このセッションの GitHub 連携は Actions を読むことはできるが、手動実行や再実行の API は 403 になる。CI は人が Actions タブから手動で実行する。
- 新しいシミュレータでの初回起動は詰まることがあるので、Maestro の前にアプリを1回起動して待つ手順（暖機起動、`00-warmup-launch.jpg`）を入れてある。

## 2026-12-08: コンセプト変更「デトックス」（ワンタップのロックダウン）+ 統計の廃止

- コンセプト：普段は「時間制限」（上限到達でロック）、デトックスしたい日はワンタップで対象アプリを指定の時刻までロック。2つは別の `ManagedSettingsStore` なので互いに上書きしない（和集合でロック）。
- 画面：下部タブ2つ。「ロックダウン」（`src/app/(tabs)/lockdown.tsx`、`src/components/DetoxPanel.tsx`）と「時間制限」（`src/app/(tabs)/targets.tsx`、既存の制限一覧）。設定は両タブの右上（歯車）。統計（情報タブ・`/stats`）は廃止。`(tabs)/info.tsx` は退役済みのリダイレクト（タブでは hidden）。
  - 待機中（上から）：対象アプリ → 期間（24時間 / 明朝6時 / 指定）と終了時刻 → 鍵ボタン（SVG、`src/ui/LockIcon.tsx`。開いた鍵が押すと閉じ、約0.6秒後にカウントダウンへ）。アプリと期間は前回の設定が初期値（`config.detox.lastPreset` / `lastCustomMinutes`）。左上の「?」で使い方の薄いポップアップ（`DetoxHint.tsx`）。指定は `src/app/detox-until.tsx`（ネイティブのホイール `TIMDatePicker`）。
  - デトックス中：残り時間のリング。対象アプリは変更不可。「終了」は確認シート付き（解除の強度は未決。下の未決事項）。
- 設定スキーマ：`config.detox = { selectionId, startedAt, endsAt }`（epoch ms）。TS は `src/domain/config.ts` / `src/domain/detox.ts`、Swift は `TIMDetox` / `TIMCore.detoxEnd` ほか。両方を同時に変更すること。
- ネイティブ：ストア `tim.detox`（`TIMShieldController.reconcileDetox`、同期のたびに冪等に適用/解除）、1回限りの監視 `tim.detox.<endsAtMs>`（`TIMScheduler`、終了で `intervalDidEnd` が解除）、Shield 表示は「デトックス中 / 12/9 6:00 まで」（`ShieldConfigurationExtension`）。監視が取りこぼされても、同期・Shield表示のたびに期限切れを解除する。
- 確認済み：`npx tsc`、`expo lint`、jest（68件）、`npm run test:swift-core`、共有 Swift と monitor / shield-config / shield-action の iOS SDK 型チェック。
- **未確認（実機・シミュレーター）**：`modules/screen-time` の Swift（`TIMDatePicker`、ピッカーのタイトル引数）は ExpoModulesCore が要るため単体では型チェックしていない。`npx expo prebuild --clean -p ios` 後のビルド、1回限り DeviceActivitySchedule（最短15分）で終了時刻に自動解除されるか、Shield 表示、ホームの見た目。
- 未決事項：デトックスの途中解除の強度（今は確認シートで即解除。待ち時間つき/解除不可にするか）、対象リストを時間制限と共通にするか。
- 積み残し：オンボーディングの文言は旧コンセプト（円換算）のまま。通知（円換算）は据え置き。Report 拡張（`targets/report/`）と `UsageReport.tsx` / `TabHeader.tsx` は未使用。`.maestro/` のフローは旧タブ構成のまま。
- 削除してよいファイル（AIは削除不可）：`src/app/(tabs)/info.tsx`、`src/app/stats.tsx`、`src/app/limits.tsx`（いずれもリダイレクトだけ。消すときは `(tabs)/_layout.tsx` の `info` の行も消す）、`src/components/UsageReport.tsx`。

## 2026-12-13: 期間の2方式・権限ゲート・テンプレート追加導線・解除の確認

- **ロックダウンの期間は2方式**：標準セグメント（`Segmented`）で「タイマー」（時間と分のホイール）/「日時」（日付と時刻のホイール）を切替。日時は新しいネイティブ `TIMDateTimePicker`（UIKit `UIDatePicker` の wheels、イベントは `onDatePicked`。`onChange` は使わない）。範囲は いま+15分〜30日後（`src/components/DateTimeWheel.tsx`、`detox.ts` の `clampDetoxEnd`）。前回の方式と値が初期値：`config.detox.lastMode` / `lastCustomMinutes`（タイマー）/ `lastUntilDayOffset` + `lastUntilMinuteOfDay`（日時。今日からの日数と時刻。初回は次の6:00）。TS（`config.ts`）と Swift（`TIMDetox`）の両方に追加済み（Swift は読むだけ）。
- **権限は最初に**：オンボーディングの1ページ目を許可（スクリーンタイム・通知）にした。未許可のまま進めた場合や、あとで取り消した場合は、両タブが `PermissionGate`（薄いアイコン＋「許可する」ボタンだけ）になり、使えない状態が分かる。
- **ロック前の確認**：「12月14日（月）6:00まで、A、B、Cほか2件が利用できなくなります。よろしいですか？」（`DetoxPanel.confirmLock`、`appsSummaryText`＝名前を約48文字まで並べ、残りは「ほかN件」。iOS が名前を返さないときは「N件のアプリ」）。
- **時間制限のテンプレート追加**：以前は未許可だと追加行が出なかった（見つからなかった原因）。今は ①右上の＋ ②一覧が空のときの大きな＋と3つのスタート ③一覧末尾の行、のどれからでも追加できる。有効中のカードに「有効中」バッジ。
- **解除**：設定の「制限設定をすべて解除する」→確認ポップアップ（OKで `resetApp`）。ロックダウン中だけは、OKのあと `/reset` の長押し（8秒、VoiceOver は activate で即実行）を挟む。この「ロックダウン中は長押しを残す」は提案で、不要なら `settings.tsx` の `confirmReset` から外す。
- 確認済み：tsc、eslint、jest（87件）、`test:swift-core`、共有 Swift と3拡張の型チェック、`TIMHostedViews.swift` の構文解析。
- **シミュレータで確認済み（2026-12-13、MobileBuildMCP、iPhone 17）**：権限ゲート、ロックダウン（タイマー / 日時）、ロック前の確認、時間制限（有効中カード・＋・追加行）、テンプレート編集、設定、解除の確認、ライト/ダーク。画像は `docs/screens/`。
  - 直したもの：タイマーのホイールで「分」が右端で切れていた（`WheelPickerContent` を固定幅＋中央寄せに）。`value` が `maxHours`（既定 23）より先に適用されると 24時間が 23:59 に丸められた（プロップの適用順は不定。`WheelPickerModel.requested` を保持して再丸め）。スイッチが緑でデザインと合わなかった（`trackColor` を銅色に）。
  - 開発用 Metro は `--localhost` を付けると IPv6 のみで待ち受け、アプリ（127.0.0.1）が繋がらない。`npx expo start --dev-client --port 8081`（`--localhost` なし）で起動すること。
- **未確認**：時間制限が0件のときの空の状態（大きな＋と3つのスタート）、初回起動の許可ページ（QA 端末はオンボーディング済みのため）、日時ホイールのダーク表示、ロックダウン開始後のリング、解除の長押し画面、VoiceOver、実機（ロック本体はシミュレータで動かない）。
- 削除してよいファイル（AIは削除不可）：既出に加えて、変更なし。

## 2026-12-10: ロックダウン画面の再構成・時間制限テンプレート・解除不可

- **ロックダウン**：上から 鍵ボタン → 対象アプリ → 期間（24時間 / 明朝 / 指定）→ 終了時刻（1つのグループ）。鍵を押すと確認ダイアログ「対象アプリ：A、B、Cほか2件を24時間ロックします…よろしいですか？」（`DetoxPanel.confirmLock`。名前は `getSelectionSummary().names`＝最大10件、iOS が名前を渡さないときは件数表示）。「?」ヒントは廃止（`DetoxHint.tsx` は未使用。削除してよい）。
- **ロックダウンは原則解除不可**：デトックス中の「終了」ボタンを廃止。唯一の出口は 設定 →「すべて初期化」→ `/reset`（長押しで実行。通常 2 秒、ロックダウン中は 8 秒。VoiceOver は `activate` アクションで即実行）。実行は `resetApp`（`BulkUnlock.tsx`）：①全テンプレートをオフにして同期（ネイティブが shield を解除）②`resetEverything`（設定を新規インストール相当に戻す。オンボーディング済みは維持、generation を進める）。ロックダウンの終了ボタンは無いので、ペナルティは「全テンプレートと設定の消失＋長い長押し」。
- **時間制限 = テンプレート**（`Rule` を拡張）：`Rule.enabled`、`RuleVersion.kind = "limit" | "window"`、window は `windowStartMinute` / `windowEndMinute`（日付をまたげる）/ `windowDays`（開始する曜日）。オンにできるのは1つだけ（`setRuleEnabled`、`parseConfig` も2つ目以降をオフにする。**旧データで複数オンだった制限は最初の1つ以外オフになる**）。新規作成はオフで始まる。変更は即時反映（window は常に即時、limit は従来どおり緩める変更だけ翌日）。削除は即時（先にオフ→同期→削除の2段階。ネイティブが shield を解除できるように）。
  - 画面：`(tabs)/targets.tsx` 上部に有効中のカード（`ActiveTemplate`）、下にその他の一覧（スイッチ付き）。編集は `RuleEditor`：名前、スタート（おやすみモード / SNS / 仕事集中）、アプリ、「時間帯 / 上限時間」、時間帯は開始・終了のホイール（`TIMDatePicker` に `timeOnly` を追加）＋曜日ドット。
  - ネイティブ：window は `tim.win.<ruleId>.<曜日|a>` の繰り返しスケジュール（曜日ごと、毎日なら1本）。開始・終了で `reconcileWindows`（時計で判定して shield を適用/解除、冪等。コールバックが早く来ても大丈夫なように +3 秒で判定）。Shield 表示は「テンプレート名 / 7:00 まで」。TS の `isInWindow`（`src/domain/window.ts`）と Swift の `TIMCore.windowActive` は同じ仕様（両方にテストあり）。
- **UI の文字**：説明文・脚注・セクション見出しを撤去（設定、編集画面、権限、オンボーディング）。オンボーディングは4ページのカルーセル（鍵が開閉するループ / テンプレート3枚 / リング＋鍵 / 許可）。設定の歯車は Dynamic Island 機種でさらに 16pt 上へ。
- 確認済み：tsc、eslint、jest（85件）、`test:swift-core`、共有 Swift と3拡張の iOS SDK 型チェック、`TIMHostedViews.swift` の構文解析。
- **未確認（実機・シミュレーター）**：`modules/screen-time`（`TIMDatePicker` の `timeOnly`）のビルド、曜日つき `DeviceActivitySchedule`（`weekday` を start/end の両方に入れ、日付をまたぐときは end を翌曜日にした）が実機で意図どおり発火するか、window の開始/終了で shield が付く/外れるか、Shield 表示、確認ダイアログの名前表示（iOS が `localizedDisplayName` を返さない場合は件数表示）、画面の見た目。
- 残り：旧円換算の通知・設定の「1時間の価値」は残している。`.maestro/` は旧フローのまま。
- 削除してよいファイル（AIは削除不可）：上に加えて `src/components/DetoxHint.tsx`、`src/components/WelcomeHero.tsx`（オンボーディングで未使用になった）。

### 2026-12-10 追記（実機フィードバック）
- ロックダウンの期間はタイマー式に変更：時間と分の2つのホイール（ネイティブ `TIMWheelPicker`、`src/components/Wheel.tsx`）＋終了時刻の表示。24時間/明朝/指定の切替と `/detox-until` は廃止（前回の長さが初期値。`lastCustomMinutes`）。時間帯テンプレートの開始・終了時刻も同じホイール（`time`）。`TIMDatePicker`（SwiftUI DatePicker）は削除。「指定」で落ちる不具合は、この DatePicker ビューが原因と推測（再現ログなし）。
- 設定の「1時間の価値」を削除。円換算の通知は金額なしの文面になる。削除してよい：`src/app/rate.tsx`、`src/components/RateEditor.tsx`、`src/components/__tests__/RateEditor.test.tsx`、`src/app/detox-until.tsx`（リダイレクトのみ）、`src/state/detoxDraft.ts`。

## 2026-11-30: 統計・通知を「制限対象のみ」に変更、提出準備

- 監視（tim.total）と統計（Report）の対象は、**全ルールの対象の和集合**（`TIMSelections.union`）。ルールが0件のときは、監視を登録せず、統計は案内を表示。署名は `TIMCore.totalMonitorSignature`（テストあり）。追加・変更で再登録し、iOS 17.4+ は当日の過去分も数える。iOS 16.4–17.3 は再登録以降の分のみ（許容した）。
- 制限追加画面: 選んだアプリ名を制限名に自動入力（`names` を Swift から返す。iOS が名前を渡さない場合は「制限1」。実機未確認）。
- 「全制限を一括解除」は設定へ移動。制限一覧画面の同ボタンも削除。ヘッダーのプラスボタンを `HeaderIconButton`（36pt 正方形）に変更。
- オンボーディング: 文言変更、スキップ削除。
- 提出準備: `ios.buildNumber`（`TIM_BUILD_NUMBER`）、設定画面のポリシー・規約リンク（`TIM_PRIVACY_URL` / `TIM_TERMS_URL`、未設定なら非表示）、[SUBMISSION.md](SUBMISSION.md)、[APPSTORE_METADATA.md](APPSTORE_METADATA.md)。
- 確認済み: `npm run verify`、`npm run test:swift-core`、`xcodebuild`（Debug、シミュレーター向け）。実機・TestFlight での挙動は未確認。
- 通知本文は「スマホに浪費しました」のまま（対象が制限アプリのみになったが、文言は変えていない。要検討）。

## 2026-11-28: Expo SDK 58 → 55 に変更（ローカルの Xcode 26.3 でビルドするため）

- 理由: SDK 58 は Xcode 26.4 以上が必要（Expo ドキュメント）。この Mac は Xcode 26.3 で、`expo-modules-jsi` がコンパイルエラーになった。容量の都合で Xcode/macOS を更新しない方針にした。
- `expo ^55`、RN 0.83.10、React 19.2、`react-native-svg 15.15.3`。`@bacons/apple-targets` は 5.0.0 のまま（パッチもそのまま）。
- SDK 55 のテンプレートの対象 iOS は 15.1 で、共有 Swift（`ManagedSettingsStore.Name` など iOS 16+）がビルドエラーになった。`config/with-deployment-target.js`（`app.config.ts` のプラグイン）で全ターゲットを 16.4 に固定した。
- 確認済み: `npm run verify`（45テスト（その後の追加で 47））、prebuild、`xcodebuild`（Debug / iPhone 17 シミュレーター向け、署名なし）が本体と拡張4つとも成功。シミュレーターへのインストールと画面確認は未実施。
- 注意: これまでの CI（run 1〜14）の結果は SDK 58 のもの。SDK 55 での CI は未実行。`package.json` に `@react-native/jest-preset ^0.88.1` が残っている（jest は `jest-expo` を使うため影響なし。整理は任意）。
- 将来 SDK 55 のサポートが終わったときは、Xcode 26.4 以上（macOS の更新を伴う可能性）へ移行する。

## 2026-11-27 の作業メモ（UI の SVG 化・公開用ページ）

- `react-native-svg`（15.16.0）を追加。SVG 部品は `src/ui/art.tsx`（BrandMark、HeroRuler、Glyph、ProgressCapsules、useProgress）。色は `useArtPalette()`（SVG は PlatformColor に頼れないため、ライト/ダークの16進を持つ）。モチーフは Shield 拡張のロゴ（コイン＋¥＋目盛り）と揃えている。
- オンボーディングを4ページ化（ようこそ → 単価 → 許可 → 最初の制限）。`src/components/WelcomeHero.tsx` が1ページ目。進行表示は文字「1 / 3」から、カプセル型（ProgressCapsules）へ。ページ切替はフェード＋上昇。Reduce Motion 時はアニメーションなし。
- 許可ブロックと「制限なし」の空状態に線画（Glyph）を追加。
- `.maestro/onboarding.yaml` を新しい1ページ目に合わせて更新（CI 未実行。次回の CI で確認すること）。
- ホームのメーター本体は Report 拡張（SwiftUI）が描く。JS の SVG は届かない。磨くなら `targets/report/UsageReportView.swift` 側。
- プライバシーポリシー・利用規約: `site/`、`scripts/build-site.js`、手順書 [CLOUDFLARE_PAGES.md](CLOUDFLARE_PAGES.md)。運営者名・連絡先・施行日は環境変数で差し込む（未設定だとビルド失敗）。文面は雛形で、公開前に自分で確認する。
- 未実施: アイコン・スプラッシュ（基本機能が整ってから）、実際の画面の目視確認（シミュレーター）。

## 優先度 高：Mac で最初にやる

0. [x] App Store Connect のアプリ作成、Bundle ID 5つの登録、App Groups capability の付与（2026-11-27、`asc` で実施）。詳細と Family Controls の申請手順は [docs/FAMILY_CONTROLS_REQUEST.md](FAMILY_CONTROLS_REQUEST.md)
0. [x] Family Controls (Distribution) の申請：送信して承認済み（2026-11-27、チーム単位の付与）。残りは各 Bundle ID（5つ）で Family Controls capability を有効にすること（Portal の Identifiers、または Xcode の自動署名）。手順は [docs/FAMILY_CONTROLS_REQUEST.md](FAMILY_CONTROLS_REQUEST.md) §4
1. [x] `.env.local` を作成（2026-11-27）。[ ] 依存パッケージのインストール（ガードレールでAIは実行不可。ユーザーが自分のターミナルで実行）
2. [x] ~~`npm run test:swift-core`~~（CI で成功）
3. [x] ~~prebuild / pod install / 全ターゲットのコンパイル~~（CI で成功。ただし署名なし）
4. [ ] `npx expo run:ios --device`：**署名付き**（Family Controls / App Groups）でビルドとインストールが通ること
5. [ ] README §7 の実機チェックリストを上から順に実施する

コンパイルを通すための修正が必要になった場合は、正本（`targets/**`、`modules/screen-time/**`、`app.config.ts`、`patches/**`）を直す。`ios/` を手で編集しないこと。

## 実機で確かめる前提（設計上の仮定。外れたら要修正）

| 仮定 | 外れた場合の影響 | 確認方法 |
| --- | --- | --- |
| 全ルールの対象の和集合を指定した `DeviceActivityEvent`（tim.total）が、その合計利用を数える。制限の追加・変更で再登録しても `includesPastActivity: true` で当日分が戻る（iOS 17.4+。それ以前は再登録以降の分のみ） | 円換算通知が来ない・早く来る・追加直後に遡って通知される。統計と通知の金額がずれる | `/dev` で短縮モードを有効にし、ログの `threshold tim.total/h2` を見る。制限を追加した前後で統計と通知を比べる |
| `intervalDidStart` の中から `startMonitoring` を呼んで再登録できる（署名比較でループを防止） | 日付切替や曜日ルールが反映されない | 0時をまたいだあとのログに `sync/intervalDidStart registered=…` が出るか |
| `stopMonitoring` で `intervalDidEnd` が呼ばれても Shield は外さない設計で問題ない | — | 0時以外でロックが外れないこと |
| `includesPastActivity: true` で再開時に当日分が算入される | 再開後、上限を超えているのにロックされない | README §7-8 |
| 24h イベントの扱い（拒否された場合は除外して再登録） | — | `/dev` の monitor warnings に `total24hRejected` が出るか |
| Report 拡張から App Group の単価を読める | 統計に「単価未設定」と出る | 単価設定後に統計を開く |
| 拡張が投稿した通知のタップを expo-notifications が受け取る（識別子 `tim.usage.*` でルーティング） | タップしても統計が開かない | アプリ起動中と終了状態の両方で通知をタップ |
| 監視数の上限が「ルール15件＋全体1件」で収まる | `excessiveActivities` エラー | ルールを多数作成し、`/dev` の lastSync を確認 |
| Monitor / Shield 拡張がメモリ制限内に収まる（`_shared` に SwiftUI を入れない方針） | 拡張がクラッシュする | Xcode の Debug Navigator、端末ログ |
| iOS の既知の不具合（閾値イベントの早期発火・重複）を、経過時間チェックと重複防止で吸収できる | 誤ってロックされる、誤って通知される | ログの `ignored … implausible` と `duplicate` |

## 積み残し（未実装・改善）

- [x] 「メーター」デザインへの刷新を run 14 で確認（全フロー通過、ダークのシートヘッダー修正も確認）
- [ ] 細部の調整：曜日別のスイッチが iOS 既定の緑になっている（`trackColor` を銅色にする）。オンボーディング1ページ目で、キーボードが換算行を隠している
- [ ] 実機で新 UI のレイアウト・ダークモード・Dynamic Type（大きい文字サイズ）を目視確認する

- [ ] アプリアイコンとスプラッシュが Expo テンプレートのまま（`assets/`）
- [ ] Family Controls (Distribution) の申請：TestFlight 配布の前に、本体と4拡張の計5つの Bundle ID すべてで必要
- [ ] Swift 側の Scheduler / ShieldController に自動テストがない（ManagedSettings / DeviceActivity に依存するため、実機確認で代替している）
- [ ] 統計のアプリ別内訳はアプリだけ（Web ドメイン別の内訳は表示していない）
- [ ] 選択データ（`tim.selection.*`）の不要分削除は起動時だけ行う。編集をキャンセルした下書きは次回起動まで残る
- [ ] ダークモードは対応済み（`automatic`、下タブも OS 標準）。アクセシビリティ（VoiceOver の読み上げ文言）も未確認
- [ ] 日本語のみ（ローカライズなし）
- [ ] apple-targets のパッチ（device-activity-report 型）は、upstream が対応したら削除する。apple-targets を更新する場合はパッチを作り直す
- [ ] UI テストは権限なしの経路だけ。ルール編集画面などは Screen Time 認可が必要なので、シミュレータでは届かない（Debug ビルド + `EXPO_PUBLIC_TIM_MOCK=1` で Maestro を回す案あり）
- [x] ヘッダー下に入り込む不具合：不透明ヘッダーで修正し、run 7 で確認
- [x] 白画面（run 5・6・9）の原因は ScrollView ではなく、認可状態の同期読み込み（上記）だった
- [ ] 実機でも全画面のレイアウトを目視確認する
- [ ] `.claude/settings.json` は create-expo-app テンプレート由来の設定（Expo プラグインの有効化）。不要なら削除してよい

## 実施済みの検証（2026-11-22）

- クラウド：typecheck、lint、Jest（7スイート・43テスト）、`expo export --platform ios`、`expo prebuild -p ios`（Linux）、autolinking の解決、Swift の構文チェック（tree-sitter）
- GitHub Actions（macOS）：TIMCore テスト、prebuild + pod install、xcodebuild（全ターゲット）、拡張の埋め込み確認、Maestro UI テスト（スクリーンショット 10枚）。詳細は README §8

## 2026-12-02 コンセプト変更（統計と通知は「スマホ全体」、制限は別枠）
- **統計**（情報タブ）: スマホ全体のスクリーンタイム（今日・今週・累計）。絞り込みなし。その下に、制限ごとの「今日の利用／上限／残り時間」（レポートの `tim.limits` コンテキスト、`LimitsReportView.swift`）。
- **通知**: `tim.total` は全体を対象に 1〜24時間の毎時イベントを登録し、**偶数時間だけ**通知（2,4,…）。毎時の到達は `tim.usageNotified.v1` に記録する。
- **夜9時の通知**: `tim.evening`（21:00〜22:00 の日次スケジュール）の `intervalDidStart` で、その日の到達時間の最大値から「N時間以上／○円分」を通知（1日1回）。Monitor 拡張は利用時間そのものを読めないため、1時間刻みの下限値。「累計」は「その日の21時時点までの合計」と解釈した（要確認）。
- **UI**: 下タブ（情報 / 制限アプリ）。制限の追加は、各タブ右上の「＋」（設定の隣）と、制限アプリタブの一覧の下。
- **一括解除は廃止**: 設定の「全制限を削除」で、全ルールを即時削除（ロックも解除）。`resetAllRules`。`bulkUnlock`/`resumeLimits` はドメインに残るが、UIからは使わない。
- 先日の「制限対象だけを集計」（和集合）は、統計・通知では使わない（`TIMSelections.union` は制限の残り時間の絞り込みに使用）。
- レポートの表示枠のはみ出し（制限の追加メニューが消える）対策として、`overflow: hidden` と `clipsToBounds` を追加。
- 実機で未確認: 全体通知（空の指定）、21時通知、残り時間の帰属（カテゴリ・Webドメイン）、タブ画面。
- README の通知・一括解除の記述は古いまま（次回更新する）。

## 2026-12-03 UI 改善（TestFlight build 4 の実機フィードバック）
- **下タブ**: JS の `Tabs`（常にライトのデフォルトテーマで、ダークと合わない）をやめ、OS 標準の `NativeTabs`（`expo-router/unstable-native-tabs`）に変更。ダーク/ライトは端末設定に自動で追従（アプリ側でテーマを固定しない。`userInterfaceStyle: automatic`）。iOS 26 は Liquid Glass。
- **「次の区切り…」の文言を削除**（`UsageReportView.swift` の `nextThresholdText`）。ルーラーの目盛りだけ残した。
- **読み込み画面**: レポート拡張が描画を終えるまで、スピナー＋「スクリーンタイムを集計しています…」＋骨組みを表示。レポート拡張の `onAppear` が Darwin 通知（`TIMReportSignal`、データなし）を投げ、ホスト側が受けて外す。通知が届かない場合の保険として30秒で外す。実機で未確認：Darwin 通知がレポート拡張から届くか（届かないと最大30秒間レポートが隠れる）。
- **再読み込みの抑制**: 今日/今週/累計は、初めて開いたときに1回読み込み、以後は表示したまま（タブ切替で再読み込みしない）。`refreshToken` は「単価が変わった」「10分以上たってから前面に戻った」「日付が変わった」ときだけ増える（以前は起動直後と前面復帰のたびに増え、初回が二重読み込みになっていた）。制限の枠は `limitsToken`（ルール変更でも増える）。
- **金額はマイナス表示**（`−¥1,234`）。大きな合計は 0 から数え上げるアニメーション（Reduce Motion のときは直接表示）。アニメーションは各レンジの最初の表示時と、再読み込み時に動く。
- **メモ**: Family Controls は本体と4拡張の Bundle ID すべてで Distribution にもチェックが必要（developer.apple.com の Identifiers。asc API では不可）。有効化後はプロビジョニングプロファイルの再生成が必要（EAS で「元のプロファイルを再利用」= n、新規生成 = Y）。

## 2026-12-04 実機フィードバック（build 4）への対応
- **制限の名前**: iOS はアプリ名をアプリ側（JS・ホスト）に渡さない（`localizedDisplayName` が nil）ため「制限1」になっていた。単一のアプリ/カテゴリ/サイトの制限は名前を保存せず（`name: ""`）、一覧・残り時間の枠ではネイティブの `Label(token)` で実名を表示する。複数をまとめた場合は「グループ名」が必須（例：SNS）。空欄または旧「制限N」は自動名扱い（`isAutoName` / Swift `isAutoRuleName`）。
- **一覧の「変更あり」**: 上限を上げる等の緩める変更は翌日反映のため、一覧の現在値は変わらない。サブ行に「12/5(金)から 1時間に変更」と具体的に表示するようにした。
- **アプリ別バー**: 全体の利用時間に占める割合（％表記つき）。
- **ヘッダー**: 左に設定、中央に日付、右に制限の追加。
- **統計**: 「次の区切り…」は削除済み（build 4 には含まれていない）。金額の上に「スマホにより失った時間 ＝ お金」。

### TestFlight 提出 (2026-12-13)
- EAS production ビルド 5 (id d865ef6c-aa1b-4c4c-b6dd-4be5df08b6fd, 1.0.0) を作成。未コミットの作業ツリーを含む。
- `eas submit` は ASC API キー未設定（non-interactive 不可）で失敗したため、IPA をダウンロードして `asc builds upload --app 6839647087 --ipa …` で提出。
- App Store Connect でビルド 5 は processingState=VALID。
- 今後 EAS で提出するには、一度 `eas submit --platform ios --profile production` を対話モードで実行して ASC API キーを登録する。


## 2026-12-13 (続き): 既定テンプレート・統計・目標・シールド
- **既定テンプレート**: 初回に「おやすみモード」(22:00–7:00 毎日・全アプリ)「仕事」(9:00–18:00 平日・全アプリ)「SNS」(30分／日)をオフで追加（`seedDefaultTemplates`、`config.defaultsSeeded` で1回だけ。削除したものは戻らない）。編集は通常どおり。追加画面の上部の「入力例」とタイトル左のアイコンは廃止。
- **全アプリ**: 選択IDの特別値 `tim.all`（TS `ALL_APPS_ID` / Swift `TIMSelections.allAppsId`）。時間帯テンプレートのみ有効（`.all(except:)` でシールド）。上限時間には使えない（`validateDraft`）。**未検証**: 実機で全アプリをシールドした際に本アプリ自身も開けなくなる可能性（時間帯が終われば自動解除）。
- **SNS はアプリ未選択で出荷**: ソーシャル カテゴリのトークンはシステムピッカーからしか得られずコードで作れない。初回はオンにしようとするとエディタが開き、ピッカーでカテゴリを選ぶ。
- **統計タブ**（時間制限の右）: `src/app/(tabs)/stats.tsx`。日次=今日の1時間ごと、週間=今週の日ごと。目標との比較・TOP10 は report 拡張（`targets/report/StatsSummary.swift`, `StatsReportView.swift`, コンテキスト `tim.stats.day|week`）が描画（利用時間は JS に出さない）。
- **目標**: `config.goals`（曜日ごとの上限、既定3時間）。初回オンボーディングの2ページ目で設定、統計タブの「目標」から編集（`/goals`）。Swift `TIMGoals`（`TIMConfig.goals`）。
- **ロック画面（シールド）**: 白背景・黒文字、アプリアイコン（`targets/shield-config/AppIcon.png`、extension の Bundle から読む。無ければ描画ロゴ）、タイトル「デジタルデトックス中です」。
- **要 prebuild**: 新しい Swift ファイル・リソース・タブを追加したため `npx expo prebuild --clean -p ios`。
- **未検証**: 上記すべて実機/シミュレーターの画面確認前（型・lint・jest・Swift コア・iOS SDK 型検査のみ）。AppIcon.png が extension に同梱されるか、report 拡張の統計表示、全アプリシールド。

## 2026-12-14: Pro・厳格モード・緊急解除
詳細は docs/MONETIZATION.md。
- **仕様**: 無料はテンプレート2件・時間帯1つ。Pro（月額¥100／買い切り¥1,000）はテンプレート最大15件・複数の時間帯（最大4）・厳格モード。既定テンプレートは「仕事モード」1件のみ（全アプリ・平日9–18時、オフ、編集・削除可）。同時にオンにできる数の制限は廃止。「時間帯＋上限」の併用は作らない。
- **厳格**: テンプレートごと（編集画面のトグル）とロックダウン開始時。厳格のテンプレートはオフ・編集・削除不可。解除は「解除する」→24時間タイマー（`rule.releaseAt`）→経過後に自動でオフ・非厳格。ロックダウンの厳格は終了まで解除不可（緊急解除のみ）。タイマー終了はネイティブでも `TIMRule.isOn(at:)` と one-shot モニター `tim.rel.<ms>.<ruleId>` で、アプリを閉じていても反映。
- **全て無効化**（設定）: 通常のテンプレートをオフ・通常ロックダウン終了、厳格は24時間タイマー開始。削除しない。**緊急解除**: 月3回（暦月）、厳格も含め即時解除。どちらも警告アラート→「全て無効化」/「緊急解除」を入力する確認画面（`src/app/reset.tsx`）。長押し解除（`HoldButton`）は廃止。
- **データ**: `Rule.strict/releaseAt`, `RuleVersion.extraWindows`, `Detox.strict`, `config.emergency.usedAt`（TS `config.ts` と Swift `TIMCore.swift` を同時に変更済み）。ロジックは `src/domain/strict.ts`。
- **課金**: `src/native/purchases.ts`（react-native-purchases は任意依存。SDK とキーが無ければ「準備中」で無料扱い）、`src/state/Pro.tsx`、`src/app/paywall.tsx`。**SDK は未導入**（ユーザー作業。手順は MONETIZATION.md の RevenueCat 9）。
- **ASC**: サブスク `com.mokosau.timeismoney.pro.monthly`（¥100）と非消耗型 `...pro.lifetime`（¥1,000）を作成済み、READY_TO_SUBMIT。審査用スクショは `docs/screens/11-paywall.png`（RevenueCat 接続後に差し替え推奨）。次のアプリ審査提出時に2つを添付する。
- **要 prebuild**: Swift（`TIMCore/TIMScheduler/TIMShieldController`、モニター拡張）を変更したため。
- **検証済み**: tsc / eslint / jest 93件 / Swift コア / iOS SDK 型検査 / シミュレーターで設定画面（Pro・全て無効化・緊急解除）・Pro画面・緊急解除の警告と確認画面。シミュレーターはスクリーンタイムが未許可で、時間制限タブの一覧・厳格UI・複数の時間帯は**画面未確認**。
- **未検証**: 実機での全アプリシールド、複数時間帯のスケジュール登録数（iOS の上限）、24時間タイマー終了時の自動解除、統計タブ、課金（サンドボックス）。
- **削除してほしいファイル（AI は削除できない）**: `src/components/HoldButton.tsx`（長押し解除の廃止で未使用）。以前の一覧が未削除なら併せて。
