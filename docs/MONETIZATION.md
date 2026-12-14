# 課金（Pro）

## プラン
| | 無料 | Pro |
|---|---|---|
| テンプレート | 2件まで | 最大15件（iOS の監視登録数の都合。実機で上限を確認してから数字を確定する） |
| 時間帯 | 1つ | 1テンプレートに最大4つ |
| 厳格モード | なし | あり（テンプレート／ロックダウン） |
| 緊急解除・全て無効化 | 同じ（月3回／無制限） | 同じ |

- 月額 ¥100（自動更新サブスク）／買い切り ¥1,000（非消耗型）。
- 解約・期限切れでも、既存のテンプレートは消えず、そのまま動く。閉じるのは「新しく作る」だけ（`src/state/Pro.tsx`）。

## App Store Connect（`asc` で作成済み・2026-12-14）
| 種類 | 参照名 | Product ID | 価格 | 状態 |
|---|---|---|---|---|
| サブスク（グループ「Time Is Money Pro」, id 22703074） | Pro Monthly (id 6846973766) | `com.mokosau.timeismoney.pro.monthly` | ¥100 / 月（日本。他地域は自動換算で価格登録済み、提供は日本のみ） | READY_TO_SUBMIT |
| 非消耗型 | Pro Lifetime (id 6846973920) | `com.mokosau.timeismoney.pro.lifetime` | ¥1,000（日本のみ提供） | READY_TO_SUBMIT |

- 審査用スクリーンショットは `docs/screens/11-paywall.png`（RevenueCat 接続前のため購入ボタンが薄い）。RevenueCat 接続後に撮り直して、`asc subscriptions review screenshots` / `asc iap review-screenshots` で差し替えるのが望ましい。
- 初めての課金商品は、アプリの新バージョンの審査提出に**一緒に添付**して審査される（ASC のバージョン画面の「アプリ内課金とサブスクリプション」で2つを選ぶ）。
- 他の国で売る場合: `asc subscriptions pricing availability edit` と `asc iap pricing availability set` で地域を追加。

## RevenueCat（人間の作業）
1. https://app.revenuecat.com でアカウント作成 → Project を作成（名前: Time Is Money）。
2. Project の「Apps」→ **+ New** → **App Store**。
   - App name: Time Is Money、Bundle ID: `com.mokosau.timeismoney`。
3. **App Store Connect API キー（In-App Purchase 用）を登録**（RevenueCat が購入を検証するのに必要）。
   - App Store Connect → ユーザとアクセス → 統合 → **App 内課金**（In-App Purchase）→ キーを生成 → `.p8` をダウンロード（再ダウンロード不可）。Issuer ID・Key ID を控える。
   - RevenueCat の App 設定 → "In-app purchase key configuration" に `.p8`・Key ID・Issuer ID をアップロード。
   - 続けて "App Store Connect API" のキー（読み取り用）も求められたら、同じ画面の案内どおりに登録（既存の `asc` 用キーとは別に、RevenueCat 専用のキーを作ること）。
4. **Products** → New: 次の2つを追加（ID は完全一致）。
   - `com.mokosau.timeismoney.pro.monthly`
   - `com.mokosau.timeismoney.pro.lifetime`
   （ASC に作成済みなら "Import from App Store Connect" で取り込める。）
5. **Entitlements** → New: 識別子は **`pro`**（コードは `ENTITLEMENT_ID = "pro"`）。上の2つの Product を紐づける。
6. **Offerings** → `default` を作成して **Current** にする。Packages を2つ:
   - **Monthly**（識別子 `$rc_monthly`）→ `...pro.monthly`
   - **Lifetime**（識別子 `$rc_lifetime`）→ `...pro.lifetime`
7. **API keys** → 対象 App の **Public app-specific API key**（`appl_` で始まる）をコピー。
8. 公開キーをアプリに渡す（秘密ではないが、リポジトリには入れない）:
   - ローカル: `.env.local` に `TIM_REVENUECAT_IOS_KEY=appl_xxxxxxxx` を追記。
   - EAS ビルド: `eas.json` の `build.production.env` に `TIM_REVENUECAT_IOS_KEY` を追加するか、EAS の環境変数（`eas env:create`）に登録。
9. SDK をインストール（AI は禁止されているので手動）:
   ```
   npx expo install react-native-purchases
   ```
   その後 `npx expo prebuild --clean -p ios` → ビルド。`src/native/purchases.ts` が SDK とキーを見つけて自動で有効になる（コード変更は不要）。
10. サンドボックス確認: ASC の「ユーザとアクセス → Sandbox」にテスターを作成 → 実機の設定 → App Store → サンドボックスアカウントでサインイン → アプリの Pro 画面で購入 → 設定の「Pro」が「ご利用中」になること、購入の復元が動くことを確認。
11. 有料契約: ASC の「ビジネス」で **有料App契約**・銀行口座・税務が完了していること（未完了だと商品が取得できない）。

## iCloud Drive へのバックアップ（検討）
実装はまだ。可能な形と制約:
- **バックアップに入れられるもの**: テンプレート（名前・時間帯・曜日・上限）、目標、1時間の価値、緊急解除の使用履歴、厳格フラグ。
- **入れられないもの**: アプリ選択（FamilyActivitySelection のトークン）。端末・インストールごとに固有で、別端末や再インストール後には使えない。復元後は、テンプレートごとにアプリを選び直す（「全てのアプリ」は復元できる）。
- **方式の候補**
  1. **iCloud Drive（ドキュメント）**: アプリのコンテナに JSON を書く。ファイルアプリに見える。設定変更のたびに（間引いて）書き出せば、実質「自動・定期」になる。必要なもの: iCloud Documents の Capability、コンテナ ID、`NSUbiquitousContainers`、Swift のネイティブモジュール。**Apple Developer の Identifier で iCloud を有効化 → プロビジョニング再生成**が要る。
  2. **iCloud キーバリュー（NSUbiquitousKeyValueStore）**: 上限1MB・設定向き・Capability が軽い。ファイルアプリには見えない。
  3. **iOS 標準の iCloud バックアップ**: アプリのデータ（App Group を含む）は端末バックアップに自動で入る。追加実装なしで、同じ端末の復元には効く（ただしトークンは復元後に無効になる可能性）。
- **悪用への配慮**: 復元で厳格や緊急解除の履歴が巻き戻らないよう、履歴は「古い方に戻さない」（使用回数は多い方を採用）。
- 推奨: まず 3（追加実装なし）を前提に、2 を入れて「テンプレートと目標の復元」を作る。ファイルとして見せたいなら 1。着手するなら、Capability の有効化はこちらで手順を出す。
