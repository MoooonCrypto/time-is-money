# TestFlight・App Store 提出ガイド

最終更新: 2026-11-30
関連: [APPSTORE_METADATA.md](APPSTORE_METADATA.md)（文言・審査メモ）、[CLOUDFLARE_PAGES.md](CLOUDFLARE_PAGES.md)（ポリシー公開）、[FAMILY_CONTROLS_REQUEST.md](FAMILY_CONTROLS_REQUEST.md)（承認済み）

## 1. TestFlight で何を確認できるか

Family Controls (Distribution) は承認済みなので、**オンボーディングからロック、通知まで、主機能の実機確認は TestFlight で可能**。ただし TestFlight は Release ビルドなので、開発用の道具は使えない（`__DEV__` / `#if DEBUG` に限定する方針）。

| 項目 | TestFlight | 補足 |
|---|---|---|
| オンボーディング、画面遷移、デザイン | 可 | |
| スクリーンタイムの許可ダイアログ | 可 | |
| アプリ選択（FamilyActivityPicker）、名前の自動入力 | 可 | アプリ名が取れるかは実機で初めて分かる（取れなければ「制限1」） |
| 上限到達でのロック（Shield）と「閉じる」 | 可 | Release の上限は最小5分 |
| 本体を閉じた状態での監視 | 可 | |
| 翌日0時の解除、曜日切替 | 可 | 実際に0時をまたぐ必要がある（一晩待つ） |
| 円換算通知 | 可（時間がかかる） | 短縮モードがないので、**対象アプリを実際に2時間使う**必要がある |
| 統計（今日・今週・累計、制限の対象のみ） | 可 | |
| 開発用ログ画面（`/dev`）、1〜3分のプリセット、モック | **不可** | Release では無効 |

**待ち時間**: 1回の確認サイクル（ビルド、アップロード、Apple の処理、インストール）に、目安で30分前後かかる。修正のたびに繰り返すと遅い。短縮したいなら、USB-C ケーブルで実機に Debug ビルドを入れる方法がある（`/dev` の短縮モード、ログが使える）。ケーブルなしで進める場合は、TestFlight で「挙動が正しいか」だけを見て、原因調査が必要なときに限って、ケーブルを用意する。

## 2. TestFlight に出すまで

### 事前準備
1. ポリシーページを公開する（[CLOUDFLARE_PAGES.md](CLOUDFLARE_PAGES.md)）。公開後の URL を、`.env.local` に設定する。
   ```
   TIM_PRIVACY_URL=https://<project>.pages.dev/privacy/
   TIM_TERMS_URL=https://<project>.pages.dev/terms/
   ```
   設定すると、設定画面に「プライバシーポリシー」「利用規約」が出る。
2. アップロードのたびに、ビルド番号を増やす（同じバージョンで同じ番号は不可）。
   ```
   TIM_BUILD_NUMBER=1   # 2回目は 2
   ```
3. Developer Portal（Certificates, Identifiers & Profiles）で、5つの Bundle ID に次が付いていること。
   - App Groups（`group.com.mokosau.timeismoney` の登録と、5つへの割り当て）
   - Family Controls（Distribution はチーム単位で承認済み。各 ID で有効化が必要な場合がある）
   - 自動署名（Xcode の Automatically manage signing）なら、アーカイブ時に Xcode が登録・更新する可能性が高い。うまくいかなければ `asc web app-groups ...`（要 Apple ID のログイン）か、Portal で手動設定する。
4. アイコンとスプラッシュ（現状は Expo のテンプレート）。**TestFlight への提出自体は可能**（1024px、アルファなしで検証は通る）。App Store 提出前に差し替える。

### アーカイブとアップロード
```
cd /Users/daisuke/dev/time-is-money
npx expo prebuild --clean -p ios
open ios/TimeIsMoney.xcworkspace
```
Xcode で次の順に操作する。
1. スキーム `TimeIsMoney`、実行先 `Any iOS Device (arm64)` を選ぶ。
2. Signing & Capabilities で、本体と拡張4つに Team が設定されていることを確認する。
3. Product → Archive。
4. Organizer → Distribute App → App Store Connect → Upload。
- `asc` でも可能な可能性がある（`asc xcode`、`asc builds upload`。実行前に `--help` で確認する）。
- 処理（Processing）が終わると、App Store Connect の TestFlight に出る（数分〜数十分）。
- 初回は、暗号化の質問が出る場合がある。`ITSAppUsesNonExemptEncryption: false` は設定済み。

### テストの開始
1. App Store Connect → TestFlight → 内部テスター（自分の Apple ID）を追加する。内部テストは、ベータ審査が不要。
2. iPhone に TestFlight アプリを入れて、ビルドをインストールする。
3. README §7 の確認項目のうち、Release で可能なものを順に確認する（上の表）。
4. 今回の新仕様（統計と通知が、制限対象のみ）の確認:
   - 制限が0件のとき、ホームに案内が出て、通知が来ないこと
   - 制限を追加すると、その対象の今日の利用が統計に反映されること（遡って加算される）
   - 対象外のアプリの利用が、統計に出ないこと
   - 同じアプリを2つの制限に入れても、二重に数えられないこと

## 3. App Store 提出まで（TestFlight の後）
1. [APPSTORE_METADATA.md](APPSTORE_METADATA.md) の文言を、App Store Connect に入力する（`asc metadata` / `asc localizations` が使える可能性がある。`--help` で確認する）。
2. スクリーンショット（6.9インチ）を用意する。`asc screenshots` の機能（撮影、端末フレームの合成、アップロード）を使える。
3. App プライバシー、年齢レーティング、価格（無料）、カテゴリを設定する。
4. 審査メモ（APPSTORE_METADATA.md）を入力する。
5. 審査に提出する。リリース方法は、手動を推奨。

## 4. 提出前に残っていること
- [ ] ポリシーページの公開（運営者名、連絡先、施行日の決定）
- [ ] 実機（TestFlight）での確認。ロック、通知は、まだ一度も実機で動かしていない
- [ ] アイコンとスプラッシュの差し替え
- [ ] スクリーンショットの撮影
- [ ] カテゴリの決定（仮: 仕事効率化）
- [ ] SDK 55 での CI 確認（任意。現状の CI の結果は SDK 58 のもの）
