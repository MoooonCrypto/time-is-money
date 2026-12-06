# プライバシーポリシー・利用規約を Cloudflare Pages で公開する手順

最終更新: 2026-11-27

## 1. 何ができているか
| 資材 | 場所 |
|---|---|
| トップ / プライバシーポリシー / 利用規約（日本語、ライト・ダーク対応、依存なしの静的HTML） | `site/index.html`、`site/privacy/index.html`、`site/terms/index.html`、`site/style.css` |
| セキュリティヘッダー | `site/_headers`（CSP、nosniff など） |
| ビルドスクリプト（個人情報をリポジトリに残さないため、環境変数で差し込む） | `scripts/build-site.js` → 出力 `dist-site/`（gitignore 済み） |

公開後のURL（例。プロジェクト名は自分で決める）
- プライバシーポリシー: `https://<project>.pages.dev/privacy/` ← **App Store Connect の「プライバシーポリシーURL」に入れる**
- 利用規約: `https://<project>.pages.dev/terms/`
- サポートURL（App Store Connect で必要）: `https://<project>.pages.dev/`

## 2. 差し込む値（環境変数）
| 変数 | 内容 |
|---|---|
| `SITE_OPERATOR` | 運営者名（個人なら氏名または屋号） |
| `SITE_CONTACT_EMAIL` | 公開してよい連絡先メール |
| `SITE_EFFECTIVE_DATE` | 施行日（例: `2026年12月1日`） |
| `SITE_YEAR` | 任意。フッターの年（未指定は現在の年） |

最初の3つが未設定だとビルドは失敗する（ダミー値のまま公開する事故を防ぐ）。

## 3. 手順A（推奨）: Git 連携でデプロイ
1. リポジトリ（GitHub）に `site/`、`scripts/build-site.js` がコミット・push されていること。
2. Cloudflare ダッシュボード → Workers & Pages → Create → Pages → Connect to Git → このリポジトリを選ぶ。
3. ビルド設定:
   - Framework preset: `None`
   - Build command: `node scripts/build-site.js`
   - Build output directory: `dist-site`
   - Root directory: （空）
4. Environment variables（Production）に、§2 の3つを入れる。
5. Save and Deploy。完了後、`https://<project>.pages.dev/privacy/` を開いて確認する。
6. 以降、`site/` を変更して push すると自動で再デプロイされる。

注意: ビルドスクリプトは Node 標準機能だけで動くので、依存パッケージのインストールは要らない。Pages 側で依存の自動インストールが走る場合でも、公開内容には影響しない。

## 4. 手順B: ローカルでビルドして直接アップロード（Git 不要）
1. ローカルでビルド（自分の値を入れる）:
   ```
   SITE_OPERATOR="..." SITE_CONTACT_EMAIL="..." SITE_EFFECTIVE_DATE="2026年12月1日" node scripts/build-site.js
   ```
2. Cloudflare ダッシュボード → Workers & Pages → Create → Pages → Upload assets → `dist-site` フォルダをドラッグ＆ドロップ。
3. （任意）CLI: `npx wrangler pages deploy dist-site --project-name <project>`。wrangler は外部モジュールなので、AI には実行させず自分で実行する。

注意: 現在の `dist-site/` には、動作確認用のダミー値（`test@example.com` など）でビルドした結果が残っている。**そのままアップロードしないこと。** 必ず自分の値で再ビルドする（再ビルドで上書きされる）。

## 5. 独自ドメイン（任意）
Pages プロジェクト → Custom domains → Set up a custom domain。Cloudflare で管理しているドメインなら、DNS は自動で設定される。ポリシーのURLは審査後も変えにくいので、**最初から恒久的なURL**を使うのがよい。`*.pages.dev` で始めて、あとから独自ドメインに移しても、旧URLは残る。

## 6. 公開後に確認すること
- [ ] `/`、`/privacy/`、`/terms/` が表示される。ライト・ダーク両方で読める。
- [ ] ページ内に `{{` が残っていない（変数の差し込み漏れがない）。
- [ ] 連絡先メールが正しい。メールリンクを押すと、メールアプリが開く。
- [ ] App Store Connect の「プライバシーポリシーURL」に `/privacy/` を登録する（`asc` の `localizations` / `metadata` 系コマンドで設定できる可能性がある。登録前に `--help` で確認する）。
- [ ] App Store Connect の App Privacy（プライバシー栄養表示）で、「データを収集しない（Data Not Collected）」を選べるか確認する。本アプリは外部に送信しない設計だが、**最終判断は、アプリが使う全パッケージの挙動を確認したうえで、自分で行う**。

## 7. 内容について（重要）
- 文面は、このアプリの実装（外部通信なし、設定は端末内、利用時間は Report 拡張の中だけ）に合わせて書いた雛形で、法的な助言ではない。公開前に自分で全文を読み、実際のアプリの挙動と一致していることを確認する。
- 機能を変えたとき（外部通信、解析ツール、課金、アカウントなどを追加したとき）は、ポリシーも必ず更新する。
- 特定商取引法に基づく表記は、有料販売・課金を追加するときに別途必要。現在は無料・課金なしの前提。
- 準拠法と管轄は「運営者の所在地を管轄する裁判所」としている。具体的な裁判所を指定したい場合は `site/terms/index.html` を編集する。
