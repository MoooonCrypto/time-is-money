# App Store メタデータ（日本語のみ・叩き台）

最終更新: 2026-11-30
前提（プロジェクトから確定できたもの）: アプリ名 Time Is Money / 無料・課金なし・広告なし / 日本語のみ / アカウントなし・外部通信なし / 個人の端末利用の管理（Family Controls、承認済み）。
**未確定の前提（要確認）**: カテゴリ、競合の参考アプリ。下記はカテゴリを「仕事効率化」、サブカテゴリなしとして書いた。

## 文字数（制限に対して）
| 項目 | 制限 | 現在 |
|---|---|---|
| アプリ名 | 30 | 25 |
| サブタイトル | 30 | 20 |
| プロモーションテキスト | 170 | 95 |
| 説明文 | 4000 | 約900 |
| キーワード | 100 | 67 |

## カテゴリ
- プライマリ: **仕事効率化**（Productivity）。ユーティリティ、ライフスタイルも候補。時間管理・自己管理の用途と検索の文脈に最も合う。
- セカンダリ: なし（任意）。

## アプリ名（30文字以内）
```
Time Is Money - スマホ時間を円換算
```

## サブタイトル（30文字以内）
```
使いすぎを見える化、上限でアプリをロック
```

## プロモーションテキスト（170文字以内）
```
スマホに使った時間を、あなたの時給で円に換算。制限したアプリの利用時間と金額を毎日確認でき、上限に達したアプリは今日だけロック。アカウント登録も広告もなく、データは端末の中だけで処理します。
```

## 説明文（4000文字以内）
```
スマホに使った時間は、いくらぶんの時間でしょうか。
Time Is Money は、スマホの利用時間を「あなたの時間の単価（円／時間）」で金額に換算して見せるアプリです。使いすぎたくないアプリには1日の上限を決めて、上限に達したら今日だけロックします。

■ こんなときに
・ついSNSや動画を見続けてしまう
・時間の使い方を、数字ではなくお金で実感したい
・自分で決めたルールで、使いすぎを止めたい

■ 主な機能
💴 利用時間を円に換算
1時間あたりの金額を自分で決めると、利用時間が金額で表示されます。実際の時給でなくてかまいません。

📊 制限したアプリの統計
制限に設定したアプリの利用時間と金額を、今日・今週（日〜土の棒グラフ）・累計で確認できます。アプリごとの内訳つきです。累計は、iOSが保持している期間の範囲で表示します。

🔒 アプリごとの上限とロック
アプリ（カテゴリ、Webサイトも選べます）をまとめて選び、1日の上限を設定。毎日同じ上限も、曜日ごとの上限（制限なしの曜日も可）も選べます。上限に達したアプリは、その日の終わりまで開けなくなります。

🔔 金額でお知らせ
制限したアプリの今日の利用が2時間、4時間と区切りを超えると、「今日は6,000円分／4時間」のように金額で通知します。

⏸ 一括解除と再開
すべてのロックをまとめて止められます。設定した制限は残るので、いつでも再開できます。

■ プライバシー
・アカウント登録は不要です
・広告はありません
・設定と利用状況は、あなたのiPhoneの中だけで扱い、外部のサーバーに送信しません
・ご自身の端末の使い方を管理するためのアプリです。他の人の端末の管理や監視には使えません

■ ご利用にあたって
本アプリは、iOSのスクリーンタイム機能（Family Controls）を使います。初回に、スクリーンタイムへのアクセス許可が必要です。通知は任意で、オフでも他の機能は使えます。iOSの仕様により、制限や通知が想定どおりに動作しない場合や、通知が遅れる場合があります。

使いすぎの代償を、金額で見てみませんか。
```
注意: 説明文は現在の実装に合わせてある。機能を変えたら、説明文も直す（審査での「説明と実機能の不一致」を避けるため）。

## キーワード（100文字以内・カンマ区切り）
```
スマホ依存,スクリーンタイム,時間管理,使いすぎ防止,アプリ制限,利用時間,時給,集中,習慣,ロック,節約,生産性,デジタルデトックス
```
アプリ名・カテゴリ名と重複する語（「仕事効率化」など）は入れていない。競合アプリ名も使っていない。

## 年齢レーティング（質問票への推奨回答）
- 推奨レーティング: **4+**（見込み）
- 根拠: 暴力、性的表現、ギャンブル、薬物、ホラーなどのコンテンツがない。ユーザー生成コンテンツ、チャット、Webブラウジング、位置情報、広告、課金もない。
- 注意: 質問票の項目は Apple が随時変えるため、実際の画面の質問に正直に答える。すべて「なし」で4+になる見込み。

## 審査リスク診断
| 観点 | リスク | 対処 |
|---|---|---|
| 権限の必要性説明（Screen Time / Family Controls） | **MEDIUM** | Family Controls (Distribution) は承認済み（2026-11-27）。審査メモで「個人の自己管理が目的」「他人の端末の管理には使わない」を明記し、許可ダイアログの前に目的を説明している（オンボーディング）点を伝える |
| 広告・IDFA 申告 | LOW | 広告もトラッキングもなし。IDFA は「使用しない」 |
| アプリ内課金の表示 | LOW | 課金なし |
| プライバシーポリシーURL | **MEDIUM**（公開前） | `docs/CLOUDFLARE_PAGES.md` の手順で公開してから提出。提出時にURLが有効であること |
| 説明文と実機能の一致 | **MEDIUM** | 実機でのロック、通知は未確認。TestFlight で確認してから提出。説明文は実装済みの機能だけを書いている |
| 最上級・誇大表現 | LOW | 使っていない |
| サードパーティSDK の開示 | LOW | 広告・解析SDK なし（Expo と React Native のみ） |
| デモアカウント | LOW | ログイン不要。ただし審査員の端末でスクリーンタイムの許可が必要なので、手順を審査メモに書く |

総合: 審査で引っかかりやすいのは、(1) Screen Time の用途説明（個人の自己管理であることの明記）、(2) 実機で動かないことによる「機能が確認できない」という指摘、(3) プライバシーポリシーURLの不備。(2) は、審査メモに操作手順と、制限は上限を最小5分から設定でき、2時間の利用でお知らせが届くこと、をあらかじめ書いておく。

## 審査メモ（App Review Information の Notes）案
```
This app lets an individual convert their own screen time into a yen amount at a self-set hourly rate and lock apps they chose themselves after a self-set daily limit. It uses FamilyControls (individual authorization), DeviceActivity and ManagedSettings only for the user's own device. It does not monitor other people. No account or login is required. No data leaves the device.

How to test:
1. Launch the app and go through the 4 onboarding pages. Enter an hourly value (e.g. 1500).
2. Tap "Allow Screen Time" and approve the system dialog (no Apple Account of a child is involved; this is individual authorization).
3. On Home, tap "Add limit", choose any app, set a daily limit (minimum 5 minutes), and save.
4. Use the chosen app until the limit is reached: a shield appears for the rest of the day. Settings > "Release all limits" stops all shields.
5. Notifications (optional) arrive when usage of the limited apps passes 2, 4, ... hours.
The Family Controls (Distribution) entitlement has been granted to this team.
```

## App Store Connect 入力チェックリスト
- [ ] プライバシーポリシーURL（公開後のURLが有効か）
- [ ] サポートURL（`https://<project>.pages.dev/` など）
- [ ] スクリーンショット（6.9インチ必須）。`asc screenshots` を使える（`docs/SUBMISSION.md`）
- [ ] App プライバシー（「データを収集しない」を選べるか確認）
- [ ] 広告識別子(IDFA): 使用しない
- [ ] 審査メモ（上記）
- [ ] デモアカウント: 不要（ログインなし）
- [ ] バージョンリリース設定（手動を推奨。審査通過後に自分のタイミングで公開できる）
- [ ] 年齢レーティング質問票への回答
- [ ] 輸出コンプライアンス: 暗号化の追加使用なし（`ITSAppUsesNonExemptEncryption: false` 設定済み）
