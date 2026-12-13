東京タクシー・コックピット v0.7.0-rc53 / Cloudflare 鉄道取得安定化試験版
2026-12-13
基準：rc52（実機で個人用鉄道中継、有効21件の取得を確認）。同じ公開URL・Worker名・Durable Object名/ID・保存キーを維持する。
変更：個人用中継は手動初期状態。認証は従来どおりsessionStorageに保持するが、ページ再読込時は自動更新OFF。接続・鉄道更新または鉄道データ再読込で手動取得。利用条件を確認した場合のみ専用ボタンで表示中のタブの自動取得を選択できる。非表示中は新規自動取得しない。失敗・配信間隔欠落時は自動停止する。配信間隔、最短有効期限、次回確認目安を表示する。従来の公開JSON取得は維持。
中継：同時取得の集約、最小120秒（設定・配信間隔による）、配信間隔不明時は300秒以上、失敗時の再試行抑制・HTTP Retry-After尊重、次回可能時刻の返却。既存の期限・20分の上限を維持。0件は平常ではない。ODPTの個別利用条件・実契約の取得上限は未確認。自動更新は運用許可を意味しない。
安全：配備時ODPT_ENABLED=0、ODPT_CRON_ENABLED=0を明示。Cron登録なし。Secretの値を入れない。既存のODPT_REFRESH_SECONDS等は変更しない。再配備でODPT_ENABLEDは0に戻る設計。手動取得試験後は接続解除とODPT_ENABLED=0に戻す。
配備：営業終了、GPS OFF、テストOFF、統合JSONと予約DB JSONを別々に端末保存。公開GitHubに個人データ・キーを置かない。リポジトリルートのrc53_patch内に同梱7ファイルを配置。Build command=sh rc53_patch/cf-build-rc53.sh。Deploy commandは既存のnpx wrangler deploy --config cf-cockpit-smoke/wrangler.json。既存の共通ファイル10点を再利用。rc52・rc47のファイルは上書きしない。
検証：Nodeインライン構文127本、Worker模擬試験、クライアント模擬DOM/通信試験、配備スクリプト構文・仮ファイルによる生成試験。実Cloudflare、iPad実機、ODPT継続取得・実DB照合は未実施。予約DB統合バックアップ・営業予測順位の変更は未実装。更新後日報42日、明細1224、GPS33日、移動1183、予測868、道路288、予約1日182件を画面照合。異常時はrc52へ戻し、安易に復元・削除しない。
ODPT一般ガイドライン https://developer.odpt.org/terms/data_basic_use_guideline.html
rc53 deployment retry
