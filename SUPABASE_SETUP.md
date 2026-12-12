# Supabase 共有機能の設定

このサイトは静的なHTML/CSS/JavaScriptからSupabaseへ接続します。Node.jsサーバーや独自バックエンドは必要ありません。共有時には、利用者が選んだ切り抜き後の透過PNG、切り抜き前の元画像、詳細画面で設定した名前・誕生日を保存します。名前が未入力なら「ナナシ」として共有します。

## 1. Supabaseプロジェクトを作成

Supabaseで新しいプロジェクトを作成します。Project URLとpublishable keyを控えてください。Project URLは https://<project-ref>.supabase.co のようなホスト部分だけを使い、末尾に /rest/v1 は付けません。クライアントに置くのはpublishable key（旧anon key）のみです。secret keyやservice_role keyはHTMLやJavaScriptへ絶対に記載しません。

## 2. 匿名ログインを有効にする

AuthenticationのSign-in methodsでAnonymous sign-insを有効にします。投稿者のメールアドレスを集めずに、Storageへのアップロードをログイン済みユーザーとして制限するために使います。

## 3. バケット・テーブル・アクセス規則を作成

DashboardのSQL Editorで、プロジェクト内のsupabase/setup.sqlを実行します。このSQLはPublicのshared-cutoutsバケット（10 MB、PNG/JPEG/WebP）と、共有画像のパス・投稿者ID・名前・誕生日を保存するテーブルを作ります。誰でも一覧を読めますが、アップロード先は自分のユーザーフォルダーに制限します。既存プロジェクトで元画像共有を有効にする場合は、supabase/migrate_shared_original_image.sqlを実行してください。

Data APIの設定でpublicスキーマが公開対象に含まれていることも確認してください。

Public bucketの切り抜き画像と元画像URLは誰でも閲覧・保存できます。共有前に、人物や背景に含まれる情報を確認してください。

## 4. ブラウザー用キーを設定

HTML_phone/js/supabase-share.jsを開き、PROJECT_URLとPUBLISHABLE_KEYを自分のプロジェクト値に置き換えます。ブラウザーへ配信するコードにはpublishable keyだけを置きます。RLSを無効にしたり、secret/service_role keyを使ったりしないでください。

## 5. HTTPSで公開してスマートフォンから確認

GitHub PagesなどHTTPSで配信できる場所へ公開し、スマートフォンからサイトを開きます。写真を撮影して保存すると、元画像と切り抜きPNGは端末のIndexedDBに保存されます。共有する場合は作品展示場から画像の詳細を開き、「共有」を押して注意事項を確認し、「共有する」を押してください。この操作をしたときに切り抜きPNG、元画像、名前・誕生日がSupabaseへ送信されます。共有展示場では人型をタップすると元画像と切り抜き画像を切り替えられ、名前・誕生日も確認できます。

## 共有画像の削除と取り消し

作品の詳細画面で共有後に表示される「取消」を押すと、切り抜き画像・元画像をStorageから削除し、名前・誕生日を含む`public.shared_cutouts`の行も削除します。取り消した画像は「みんなの街」に表示されなくなり、端末側の共有済み状態も解除されるので、必要なら再共有できます。Storageからファイルを削除したときに対応するテーブル行も消すトリガーを設定しています。

既存プロジェクトでは、DashboardのSQL Editorで`supabase/migrate_shared_original_image.sql`を実行してください。これにより、取り消しに必要なテーブルとStorageの削除権限、Storageファイルの存在確認権限、削除トリガーが設定されます。新規プロジェクトでは`supabase/setup.sql`を実行してください。この更新以降に共有した画像は、詳細画面を開くとStorageの状態を確認して共有状態を同期します。更新前の共有記録で端末に共有先パスが保存されていないものは自動照合できないため、Supabase Dashboardから該当するStorage画像とテーブル行を削除してください。個別に孤立データを整理する場合は`supabase/cleanup_shared_cutouts.sql`を実行してください。

## 公開時の注意

- 公開バケットの画像はURLを知っている人が閲覧・保存できます。共有の前に画面に表示される注意事項を確認し、第三者の許可や個人を特定できる情報に注意してください。
- publishable keyは公開してもよいキーですが、アクセス範囲を決めるのはRLSポリシーです。アップロード先のユーザーフォルダー制限を外さないでください。
- 匿名ユーザーを大量に作る攻撃や不要な画像投稿を抑えるには、CAPTCHA/Turnstile、投稿頻度制限、容量監視を追加します。
- 取り消し後、共有展示場の一覧とSupabase Storage・テーブルから該当データを削除します。公開URLのキャッシュが残っている場合、表示が消えるまで少し時間がかかることがあります。
