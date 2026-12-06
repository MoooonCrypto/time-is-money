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
