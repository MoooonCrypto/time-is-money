# TestFlight 提出と、App Store Connect の手動設定

最終更新: 2026-12-01

## 0. 全体の流れ
1. （あなた）EAS でビルドする。初回は Apple ID ログインが要る（§1）
2. （私）できた IPA を `asc` で TestFlight にアップロードする
3. （あなた）iPhone の TestFlight アプリでインストールして確認する（§3）
4. （あなた）App Store 提出の前に、§4 の項目を設定する

## 1. ビルド（あなたの作業）
前提: `eas-cli` はインストール済み、Expo アカウント `mokosau` でログイン済み。`eas.json` は作成済み。

```
cd /Users/daisuke/dev/time-is-money
eas init            # 初回のみ。プロジェクトの作成/リンクを聞かれたら Yes
eas build --platform ios --profile production
```
途中で聞かれること:
- Apple ID でログインするか → Yes。Apple ID（aodai1216@icloud.com）とパスワード、2要素認証コードを入れる。
- Distribution Certificate → 既存のもの（`iOS Distribution: DAISUKE SASAKI`）を使うか作り直すか聞かれる。既存を使う。
- Bundle ID の権限（App Groups、Family Controls）の同期 → Yes。EAS が5つの Bundle ID に付ける。
- Provisioning Profile → 自動で作成される。

注意:
- ビルド番号は EAS が自動で増やす（`autoIncrement`）。
- ビルドは Expo のクラウドで走る（数十分かかることがある）。Xcode は EAS 側のもの。拡張4つを含むため、失敗したらログ（URL が表示される）を私に見せてほしい。
- Family Controls の権限付与でエラーが出たら、Developer サイト（developer.apple.com/account → Identifiers）で、5つの ID に Family Controls (Development / Distribution) が付いているか確認する。

## 2. アップロード（私の作業）
ビルド完了後に、IPA を `asc` で TestFlight に送る。
```
asc publish testflight --app 6839647087 --ipa <IPA> --group "Internal Testers" --wait
```
`eas submit` でも送れる（`eas.json` に `ascAppId` 設定済み）。

## 3. TestFlight で確認する（あなたの作業）
既に済んでいること（私が `asc` で実施）:
- グループ「Internal Testers」（内部）の作成、あなたをテスターに追加

あなたがやること:
1. iPhone に TestFlight アプリを入れる。
2. 同じ Apple ID でサインインする。
3. ビルドの処理が終わると（数分〜数十分）、TestFlight アプリにアプリが表示される。インストールする。
4. 内部テストなので、ベータ審査は不要。

## 4. App Store Connect の手動設定（提出前）
TestFlight の内部テストだけなら、下のものは不要。App Store に出すときに必要になる。
「私」の列が○の項目は、`asc` で入力できる（あなたが値を決めたあと、私が実行する）。

| # | 項目 | 場所 | 私 | メモ |
|---|---|---|---|---|
| 1 | プライバシーポリシーURL | アプリ情報 | ○ | Cloudflare Pages の公開後の URL（`docs/CLOUDFLARE_PAGES.md`） |
| 2 | サポートURL | バージョン情報 | ○ | 同じサイトのトップ |
| 3 | カテゴリ | アプリ情報 | ○ | 未決定（仮: 仕事効率化）。後回し |
| 4 | 年齢レーティング | アプリ情報 | 要確認 | 質問票に答える。すべて「なし」で 4+ の見込み（`APPSTORE_METADATA.md`） |
| 5 | App プライバシー | App のプライバシー | × | 「データを収集しない」。画面で手動 |
| 6 | 価格 | 価格および配信状況 | 要確認 | 無料 |
| 7 | 名前、サブタイトル、説明文、キーワード、プロモーションテキスト | バージョン情報 | ○ | 文面は `APPSTORE_METADATA.md` |
| 8 | スクリーンショット（6.9インチ） | バージョン情報 | ○ | 後回し |
| 9 | 審査メモ | App Review 情報 | ○ | 文面は `APPSTORE_METADATA.md`。連絡先（氏名・電話・メール）が必要 |
| 10 | 輸出コンプライアンス | ビルド | — | `ITSAppUsesNonExemptEncryption: false` で自動回答 |
| 11 | コンテンツ配信権 | アプリ情報 | × | サードパーティコンテンツなし、を選ぶ |
| 12 | バージョンのリリース方法 | バージョン情報 | ○ | 手動リリースを推奨 |
| 13 | ビルドの選択 | バージョン情報 | ○ | アップロードしたビルドを選ぶ |
| 14 | 審査へ提出 | バージョン情報 | ○ | 最終確認のうえ、あなたの指示で |

### 画面で手動設定する手順（×の項目）
**App プライバシー（#5）**
1. App Store Connect → Time-Is-Money → App のプライバシー。
2. 「データの収集」で「データを収集しない」を選ぶ。
3. 公開する。
   ※本アプリは外部に送信しない設計だが、最終判断はあなたが行う。

**コンテンツ配信権（#11）**
1. アプリ情報 → コンテンツ配信権。
2. 「サードパーティのコンテンツを含まない」を選ぶ。

**年齢レーティング（#4）**
1. アプリ情報 → 年齢レーティング → 編集。
2. 質問に正直に答える（暴力、性的表現、ギャンブルなどはすべて「なし」）。

## 5. 外部テスター（任意）
家族や友人にテストしてもらう場合は、外部テスターのグループが要る。最初のビルドはベータ版アプリ審査（Beta App Review）が必要。
- 必要な入力: ベータ版アプリの説明、フィードバック用メール、連絡先（氏名・電話・メール）、審査メモ。
- まずは内部テスト（あなた自身）だけで確認するのがよい。

## 6. 公開のための設定（アプリ内）
ポリシーページを公開したあと、ビルドの前に次を設定すると、設定画面にリンクが出る。EAS はクラウドでビルドするため、`.env.local` は読まれない。`eas.json` の `build.production.env` に追加する。
```
"TIM_PRIVACY_URL": "https://<project>.pages.dev/privacy/",
"TIM_TERMS_URL": "https://<project>.pages.dev/terms/"
```
未設定のままでも、アプリは動く（リンクが出ないだけ）。
