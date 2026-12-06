# Family Controls (Distribution) 申請手順書

最終更新: 2026-11-27
対象: Time Is Money（`com.mokosau.timeismoney`）。TestFlight / App Store 配布に必要。開発中の実機検証は Development の entitlement で申請なしに可能。

## 1. 申請先
- フォーム: https://developer.apple.com/contact/request/family-controls-distribution
  - Apple ID のサインインが必要（未サインインだと idmsa.apple.com に転送されることを確認済み）。**Account Holder** でサインインする。
- 公式手順: https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement
  - 作成時点では本文を取得できず未確認。フォームを開いたらこのページと項目を照合する。
- 公式の根拠（Apple DTS の回答）:
  - 2026-01: 拡張ごとに必要（https://developer.apple.com/forums/thread/813073）
  - 2026-05: 「team scoped assignment」。チーム内の全 Bundle ID で有効（https://developer.apple.com/forums/thread/828085）
  - 2つは食い違う。**新しい回答が現行運用に近いと推定**。確定ではない。

## 2. 事前準備（完了状況）
| 項目 | 状態 |
|---|---|
| 有料 Apple Developer Program、Account Holder のアカウント | 要確認（あなた） |
| Team ID | `566B7Y6V7Z`（Bundle ID の seedId から取得） |
| App Store Connect のアプリ | 作成済み（ID `6839647087`、SKU `TimeIsMoney`） |
| 本体 Bundle ID | 登録済み `com.mokosau.timeismoney`（`C4266899SL`） |
| 拡張 Bundle ID 4つ | 登録済み（下表） |
| App Groups capability | 5つすべてに追加済み（`asc bundle-ids capabilities reconcile`） |
| App Group の識別子 `group.com.mokosau.timeismoney` | **未確認**。Xcode の自動署名で登録されない場合は Portal で手動登録 |
| Family Controls capability | `asc` では付与不可（`unknown entitlement key`）。Xcode 自動署名、または承認後に Portal で付与 |

| 拡張 | Bundle ID | asc の ID |
|---|---|---|
| monitor | `com.mokosau.timeismoney.monitor` | `H334DL9R2F` |
| shield-config | `com.mokosau.timeismoney.shieldconfig` | `X36A5ZQ3K7` |
| shield-action | `com.mokosau.timeismoney.shieldaction` | `62M8XGW53J` |
| report | `com.mokosau.timeismoney.report` | `K537M6VU8L` |

## 3. 申請手順（あなたの作業）
1. Account Holder でフォームを開き、サインインする。
2. 実際のフォーム（2026-11-27 に確認）は **Name / Email / Team ID（自動入力）と利用規約への同意**で構成される。Bundle ID と用途説明の入力欄は、確認した範囲では**ない**（＝申請はチーム単位。Bundle ID ごとの申請は不要と考えられる）。Team ID が `566B7Y6V7Z` と一致していることを確認する。
3. フォームの冒頭は「保護者による見守り、または個人の生産性・端末管理（personal productivity and device management）」が主目的のアプリ向けと明記している。本アプリは後者（個人の利用時間管理）に当たる。利用規約の要点: 他の成人の端末管理・組織での利用・広告ブロック等は不可。取得データは広告・広告計測に使わず、データブローカーにも共有しない。
4. 用途説明の欄が画面の下部などにあれば §5 の文面を貼る。なければ貼らずに送信してよい。§5 の文面は、問い合わせやサポート対応で使う。
4. 送信する。**確認メールが来ないことがある**ので、送信日時・画面のスクリーンショット・文面を控える（このファイルの §7 に日付を書く）。
5. 返答がなければ、2週間を目安に https://developer.apple.com/support/technical で Team ID `566B7Y6V7Z` を添えて問い合わせる。Apple DTS は「Team ID を含めて code-level support request を」と案内している（https://developer.apple.com/forums/thread/818977）。

## 4. 承認後の確認
1. Developer Portal の Certificates, Identifiers & Profiles → Identifiers で、5つの Bundle ID に Family Controls (Distribution) が付与されているか確認する（公式の「Check the status of your request」）。
2. 付与されていない拡張があれば、その Bundle ID で追加申請する。
3. Distribution 用プロビジョニングプロファイルを再生成する。Xcode の自動署名なら、ビルド時に更新される。
4. `npx expo prebuild --clean -p ios` → アーカイブ → TestFlight で確認する。

## 5. 用途説明の文面（英語）
> Time Is Money is a self-management app for iPhone users. Each user converts their own screen time into a yen amount based on their own hourly rate, and sets daily limits for apps they choose themselves. When a limit is reached, the selected apps are shielded until the next day. We use FamilyControls (individual authorization), DeviceActivity (monitor and report extensions) and ManagedSettings (shield extensions). The app is not for monitoring other people or children. Usage data is shown only on the user's device via the DeviceActivityReport extension; it is never sent to any server, used for advertising, or used for profiling. The app has no account system or backend. Extensions: com.mokosau.timeismoney.monitor / .report / .shieldconfig / .shieldaction.

文面は実際のアプリと一致させる。機能を変えたら見直す（App Review で食い違いを指摘されないため）。

## 6. 審査の見通し（third-party / 個人の報告。公式基準は未確認）
- 手動審査。目安は数営業日〜数週間。数週間返答がない報告が複数ある（https://developer.apple.com/forums/thread/824665 、https://developer.apple.com/forums/thread/821964）。
- 却下されやすい例（報告）: 用途が曖昧・不要、利用データを広告やプロファイリングに使う。
- 「Family Controls」の名前から保護者向けと誤解されやすい。自己管理が目的で他人の監視ではないと明記する。
- アプリの完成は不要。審査されるのは用途の妥当性（フォーム項目から推定）。ただし承認と、提出後の App Review は別の関門。
- 承認が出なくても、Development entitlement で実機開発・検証までは進められる。配布だけが承認に依存する。

## 7. 申請記録（あなたが記入）
- 送信日時: 2026-11-27（画面に「Thank you for your submission」と表示）
- 送信した Bundle ID: なし（フォームは Team ID `566B7Y6V7Z` のみ。入力欄・同意チェックなしで送信）
- Request ID: `62Q257477K`
- 控え（スクリーンショット等の保存場所）:
- 返答・承認日: **承認済み（2026-11-27 にメール受信、申請の当日）**。件名・本文は「Family Controls (Distribution) のエンタイトルメントがアカウントに割り当てられた。対象アプリで capability を設定できる。組織の場合はチームの Admin も使える」という内容（チーム単位の付与）
- 追加申請が必要だった Bundle ID:
