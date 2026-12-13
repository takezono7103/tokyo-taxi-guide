東京タクシー・コックピット rc52 / Cloudflare 鉄道中継認証修正版
2026-12-13

rc51からの変更：本体と同じオリジンの個人用鉄道中継に限り、fetchのcredentialsをsame-originに変更し、Cloudflare AccessのセッションCookieを送れるようにする。外部配信先はomitのまま。中継URL検証、Bearer認証、redirect:error、ODPT有効化条件は維持。HTTP 401/403/502/503を表示し、通信エラーと区別する。
営業DB・道路DB・予約DBのキー・スキーマ・中継キャッシュ・トークン保存キーは変更しない。予約DBの統合バックアップは未実装のまま。WorkerコードとDurable Object migrationタグはrc51と同一。

配備：営業終了、GPS OFF、テストOFF、統合JSONと予約DB JSONを別々にローカル保存。公開GitHubには個人データやキーを置かない。rc52_patchフォルダを既存リポジトリ直下にアップロード。Cloudflareの同じWorkerのBuild commandを sh rc52_patch/cf-build-rc52.sh に変更し保存。Deploy commandとRoot directoryは変更しない。保存後にREADME末尾を変更しコミットして新規ビルドを起動。

テスト：公開URLを変えずにrc52を起動し保存件数を照合。ODPT_ENABLEDは未設定または0のまま。中継専用トークンで接続し、HTTP 503（中継無効または設定不足）が出るか確認する。401なら中継認証の確認、通信失敗ならAccessセッション・通信診断。503はODPT実取得成功を示さない。ODPT利用条件・頻度・割当の確認前に自動取得やCronを有効化しない。診断後は一時ログ監視をOFFにする。

検証：Node構文、Worker既存模擬テスト、fetch設定の模擬テスト。実Cloudflare配備、iPad実通信、ODPT上流取得、営業時動作は未検証。
