東京タクシー・コックピット v0.7.0-rc51 / Cloudflare 試験差分
2026-12-13

■ 目的
rc50を維持しつつ、同じCloudflare公開URLの個人用鉄道中継を追加する。
既存の営業DB・道路DB・予約DBのキー・スキーマ・保存方法は変更しない。
本体と締め案内、予測・新規バックアップの版表示をrc51に更新する。
GitHub rc47、HERE Worker、既存のGitHub Actionsは変更しない。

■ 配備（rc50と同じリポジトリ）
1. 営業終了後、GPS OFF、テストOFF。rc50の統合JSONと予約DB JSONを別々に保存。
2. リポジトリのルートに rc51_patch フォルダを置く。ZIPの展開済みファイルを入れる。
   公開リポジトリに日報・GPX・バックアップ・APIキーを置かない。
3. Cloudflare Workers & Pages → tokyo-taxi-cockpit-test → Settings → Build configuration。
   Build command: sh rc51_patch/cf-build-rc51.sh
   Deploy command: 既存のまま（npx wrangler deploy --config cf-cockpit-smoke/wrangler.json）
   Root directory: /
   保存後、GitHubでREADME.txtの末尾に変更行を加える等で新規コミットし、ビルドを起動。
   初回にSQLite Durable Object RailCacheが追加される。ビルドログを確認。
   既存公開URL、originは変えない。rc50の静的アセットに加えWorker本体が追加される。
4. rc51起動、日報42日・明細1224・GPS33・移動1183・予測868・道路288・予約1日182件を確認。
   この時点では鉄道中継は無効のため、従来のGitHub JSONが予備取得先。
5. ODPTのデータ別利用条件・取得間隔・割当を確認できたら、同じWorkerのSettings → Variables and Secretsで登録。
   ODPT_ACCESS_TOKEN（Secret）：ODPT開発者サイト発行の既存APIキー。
   RAIL_ACCESS_TOKEN（Secret）：ODPTキーと異なるランダムな32〜128文字（英数字、_、-）。
   ODPT_ENABLED（Text）：1
   ODPT_REFRESH_SECONDS（Text、任意）：120（試験初期値。120〜900秒に制限。契約・frequencyに応じ変更）。
   トークンはGitHub・チャット・URL・スクリーンショットに書かない。
   GitHub Actions Secretに登録済みの値はGitHubから再表示できない場合がある。
6. rc51の営業予測 → 交通・鉄道の詳細／取得・接続設定 → 鉄道・終電 → 接続設定 → Cloudflare自動取得。
   「rc51 本体の鉄道中継（個人用）」に RAIL_ACCESS_TOKEN と同じ値を入力し「接続・鉄道更新」。
   ODPT_ACCESS_TOKEN はここに入れない。専用トークンはこのSafariタブのsessionStorageだけに保存し、
   タブ終了・接続解除で消す（ブラウザのセッション復元時は保持される場合がある）。
   同じタブの再読込で継続する。新しいタブでは再入力が必要になる場合がある。
   既存Worker URL欄は変更不要。GPS OFFでもテスト可能。

■ 取得設計
・本体が前面にある間、約1分ごとに同一オリジンの /api/odpt/summary を取得。
・全タブ共通のDurable Objectで上流取得を原則120秒以上に制限し、並行取得を集約する。
・画面が閉じている時は定期取得しない。サーバ側Cron実行用処理はあるが、トリガーは設定していない。
  24時間取得は現段階では不要と判断した。ODPT規約・割当を確認するまで設定しない。
・HTTP 429時は10分以上再試行を抑制。通信失敗時は元の取得日時のままキャッシュを返す場合がある。
・dc:date、dct:validを保持し、更新時刻なし・期限切れを有効にしない。取得日時は期限を延長しない。
・取得件数0件は平常扱いしない。画面前面中は10秒ごとに期限を再判定する。
・各路線の情報日時・有効期限を詳細に表示。取得失敗時も従来の公開JSONへ切り替え可能。
・ODPTの頻度指定(odpt:frequency)を応答に保持できる場合は保持するが自動調整は未実装。
  ODPTの利用条件と頻度指定の確認後に実運用の取得間隔を設定する。
・新中継は認証付き。個人用トークンなしでは利用できない。ODPTキーはサーバ側Secretのみ。
・GPS・日報・売上は鉄道中継に送信しない。中継に営業DBは置かない。
・既存の公開GitHub JSONの公開可否もデータ別利用条件に従い確認すること。

■ 確認済みと未確認
Node構文：本体インラインJavaScript127本、Worker、シェル構文。
Node模擬テスト：認証、無効設定、静的ファイル、同時取得集約、取得制限、HTTP429、
期限切れ、日時欠落、空応答、上流失敗時の時刻維持、秘密の除去。
Cloudflareへの実配備・ODPTの実通信・iPadでの画面動作・実乗務・新規OCRは未検証。
本体の既存営業予測順位・手動受信診断・終電DBは原則維持。予約DBの統合バックアップはrc52予定。

■ 戻す場合
設定変更や復元を先に行わず、Cloudflareの既存rc50デプロイへの切り戻し可否を確認する。
必要ならBuild commandを以前の sh rc50_patch/cf-build-rc50.sh に戻す。
Durable Objectの削除・移行の取消は勝手に実行しない。Workerのバージョン切り戻しができない場合、
rc50の静的資材を再配備する手順を別途確認する。既存ブラウザDBを消さない。
rc51 deployment retry
