(function (global) {
  "use strict";

  //Supabaseの接続先や保存先を設定
  const PROJECT_URL = "https://wugjgxrskccxpfkmiate.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_JQ36aL-aZAdak-6PBRlupg_D4tUTjsa";
  const BUCKET_NAME = "shared-cutouts";
  const TABLE_NAME = "shared_cutouts";
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
  let supabaseClient = null;

  //SupabaseのURLやキーが正しく設定されているか確認
  function isConfigured() {
    return PROJECT_URL.startsWith("https://") &&
      PROJECT_URL.indexOf("YOUR_PROJECT_REF") === -1 &&
      PUBLISHABLE_KEY.indexOf("YOUR_SUPABASE_PUBLISHABLE_KEY") === -1 &&
      PUBLISHABLE_KEY.trim().length > 0;
  }

  //Supabaseとの通信に使用するクライアントを取得
  function getClient() {
    if (!isConfigured()) {
      throw new Error("Supabase URL と publishable key が未設定です。");
    }
    if (!global.supabase || typeof global.supabase.createClient !== "function") {
      throw new Error("Supabase JavaScript SDK を読み込めませんでした。");
    }
    if (!supabaseClient) {
      supabaseClient = global.supabase.createClient(PROJECT_URL, PUBLISHABLE_KEY, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      });
    }
    return supabaseClient;
  }

  //Supabaseを移用するユーザーを取得
  async function getSignedInUser(client) {
    const sessionResult = await client.auth.getSession();//現在のログイン状態を確認
    if (sessionResult.error) throw sessionResult.error;
    if (sessionResult.data.session && sessionResult.data.session.user) {
      return sessionResult.data.session.user;
    }

    //匿名ユーザーを作成
    const signInResult = await client.auth.signInAnonymously();
    if (signInResult.error) throw signInResult.error;
    if (!signInResult.data.user) {
      throw new Error("匿名ユーザーを作成できませんでした。");
    }
    return signInResult.data.user;
  }

  //画像アップロードの準備
  function createObjectId() { //画像ごとに固有のIDを生成
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }

  function explainUploadError(error) { //エラーの種類によってユーザーに表示するメッセージ
    const message = String(error && error.message || "").toLowerCase();
    if (message.indexOf("bucket not found") !== -1 || message.indexOf("nosuchbucket") !== -1) {
      return "共有用バケットがありません。Supabase SQL Editorでsupabase/setup.sqlを実行してください。";
    }
    if (message.indexOf("anonymous") !== -1 && (message.indexOf("disabled") !== -1 || message.indexOf("not enabled") !== -1)) {
      return "Supabaseの匿名ログインを有効にしてください。";
    }
    if (message.indexOf("row-level security") !== -1 || message.indexOf("permission denied") !== -1 || message.indexOf("403") !== -1) {
      return "Supabaseの権限設定で拒否されました。匿名ログインを有効にし、supabase/setup.sqlを再実行してください。";
    }
    if (message.indexOf("failed to fetch") !== -1 || (error && error.name === "TypeError")) {
      return "Supabaseに接続できません。プロジェクトURLと通信状態を確認してください。";
    }
    if (message.indexOf("10mb") !== -1 || message.indexOf("10 mb") !== -1) {
      return "切り抜き画像または元画像が10MBを超えています。小さい画像でお試しください。";
    }
    return error && error.message ? "共有エラー: " + error.message : "共有に失敗しました。";
  }
  async function readImageData(dataUrl, label) { //画像データを読み込んでアップロードできる形式か確認
    if (typeof dataUrl !== "string" || dataUrl.indexOf("data:image/") !== 0) {
      throw new Error(label + "が見つかりません。");
    }

    const response = await fetch(dataUrl);
    if (!response.ok) throw new Error(label + "を読み込めませんでした。");
    const blob = await response.blob();
    if (!ALLOWED_IMAGE_TYPES.includes(blob.type)) {
      throw new Error(label + "はPNG、JPEG、WebP形式にしてください。");
    }
    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error(label + "が10MBを超えています。");
    }
    return blob;
  }

  function extensionForImageType(type) { //拡張子の決定
    if (type === "image/jpeg") return "jpg";
    if (type === "image/webp") return "webp";
    return "png";
  }

  //作品のアップロード
  async function uploadCutout(dataUrl, metadata) { //保存データの準備
    if (typeof dataUrl !== "string" || dataUrl.indexOf("data:image/png;base64,") !== 0) {
      throw new Error("共有する透過PNG画像が見つかりません。");
    }
    const cutoutBlob = await readImageData(dataUrl, "共有する透過PNG画像");
    const originalBlob = await readImageData(metadata && metadata.originalImage, "切り抜き前の元画像");

    const client = getClient();
    const user = await getSignedInUser(client);
    const objectId = createObjectId();
    const objectPath = user.id + "/" + objectId + "-cutout.png";
    const originalObjectPath = user.id + "/" + objectId + "-original." + extensionForImageType(originalBlob.type);
    const personName = metadata && typeof metadata.name === "string" ? metadata.name.trim() : "";
    const birthday = metadata && typeof metadata.birthday === "string" ? metadata.birthday.trim() : "";
    const uploadedPaths = [];
    try {
      //切り抜き画像を保存
      const cutoutUpload = await client.storage.from(BUCKET_NAME).upload(objectPath, cutoutBlob, {
        cacheControl: "3600",
        contentType: cutoutBlob.type,
        upsert: false,
      });
      if (cutoutUpload.error) throw cutoutUpload.error;
      uploadedPaths.push(objectPath);

      //元画像を保存
      const originalUpload = await client.storage.from(BUCKET_NAME).upload(originalObjectPath, originalBlob, {
        cacheControl: "3600",
        contentType: originalBlob.type,
        upsert: false,
      });
      if (originalUpload.error) throw originalUpload.error;
      uploadedPaths.push(originalObjectPath);

      //作品情報をほzン
      const insertResult = await client.from(TABLE_NAME).insert({
        object_path: objectPath,
        original_object_path: originalObjectPath,
        owner_id: user.id,
        name: personName || "ナナシ",
        birthday: birthday || "不明",
      });
      if (insertResult.error) throw insertResult.error;
    } catch (error) { //失敗時の処理
      if (uploadedPaths.length) {
        const cleanupResult = await client.storage.from(BUCKET_NAME).remove(uploadedPaths);
        if (cleanupResult.error) {
          console.warn("共有画像の一時ファイルを削除できませんでした。", cleanupResult.error);
        }
      }
      throw error;
    }

    return {
      objectPath: objectPath,
      originalObjectPath: originalObjectPath,
    };
  }

  //指定した作品が現在もSupabase上に存在するか確認
  async function hasSharedObject(objectPath) {
    const client = getClient();//Databaseに作品情報が存在するかの確認
    const result = await client
      .from(TABLE_NAME)
      .select("object_path")
      .eq("object_path", objectPath)
      .maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return false;

    // The row can outlive a manually deleted file if the cleanup trigger was
    // installed after that deletion. Verify Storage too before keeping the
    // local "shared" state.
    const slash = objectPath.lastIndexOf("/");//Storageにも画像が存在するか確認
    if (slash < 1 || slash === objectPath.length - 1) return false;
    const folder = objectPath.slice(0, slash);
    const filename = objectPath.slice(slash + 1);
    const storageResult = await client.storage.from(BUCKET_NAME).list(folder, {
      limit: 100,
      search: filename,
    });
    if (storageResult.error) throw storageResult.error;
    return (storageResult.data || []).some(function (file) {
      return file.name === filename;
    });
  }

  //共有作品の削除
  async function deleteSharedObject(objectPath, originalObjectPath) {
    if (typeof objectPath !== "string" || !objectPath) {//削除対象が指定されているか確認し、ユーザー情報を取得
      throw new Error("この端末には共有先の情報がありません。以前の投稿はSupabase側から削除してください。");
    }

    const client = getClient();
    const user = await getSignedInUser(client);
    if (objectPath.split("/")[0] !== user.id) {
      throw new Error("この投稿を削除できるユーザーではありません。共有時と同じ端末・ブラウザーでお試しください。");
    }

    const rowResult = await client //作品のユーザーIDを確認
      .from(TABLE_NAME)
      .select("original_object_path")
      .eq("object_path", objectPath)
      .maybeSingle();
    if (rowResult.error) throw rowResult.error;

    const originalPath = originalObjectPath || (rowResult.data && rowResult.data.original_object_path);
    if (originalPath && originalPath.split("/")[0] !== user.id) {
      throw new Error("元画像の削除権限を確認できませんでした。");
    }

    const paths = Array.from(new Set([objectPath, originalPath].filter(Boolean)));
    const storageResult = await client.storage.from(BUCKET_NAME).remove(paths); //Storageから画像を削除
    if (storageResult.error) throw storageResult.error;

    const rowDeleteResult = await client //Databaseから作品情報を削除
      .from(TABLE_NAME)
      .delete()
      .eq("object_path", objectPath)
      .eq("owner_id", user.id);
    if (rowDeleteResult.error) throw rowDeleteResult.error;

    const verifyResult = await client //削除した作品情報がDatabaseに残っていないか確認
      .from(TABLE_NAME)
      .select("object_path")
      .eq("object_path", objectPath)
      .maybeSingle();
    if (verifyResult.error) throw verifyResult.error;
    if (verifyResult.data) throw new Error("共有データを削除できませんでした。SQL設定を確認してください。");
    return true;
  }

  //Supabaseに投稿されている作品を取得する処理
  async function getSharedImages() {
    const client = getClient();
    const pageSize = 500;
    const records = [];
    let offset = 0;

    while (true) { //Databaseから作品情報を取得
      const result = await client
        .from(TABLE_NAME)
        .select("id, object_path, original_object_path, name, birthday, created_at")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (result.error) throw result.error;
      const batch = result.data || [];
      records.push.apply(records, batch);
      if (batch.length < pageSize) break;
      offset += batch.length;
    }

    return records.map(function (record) {
      const publicResult = client.storage.from(BUCKET_NAME).getPublicUrl(record.object_path);
      return {
        id: record.id,
        createdAt: record.created_at,
        imageUrl: publicResult.data.publicUrl,
        originalImageUrl: record.original_object_path
          ? client.storage.from(BUCKET_NAME).getPublicUrl(record.original_object_path).data.publicUrl //取得した作品情報を、画面で利用しやすい状態にする
          : null,
        name: record.name || "ナナシ",
        birthday: record.birthday || "不明",
      };
    });
  }
  global.SupabaseShare = { //ほかのJavaScriptから利用できるようにする
    isConfigured: isConfigured,
    explainUploadError: explainUploadError,
    uploadCutout: uploadCutout,
    hasSharedObject: hasSharedObject,
    deleteSharedObject: deleteSharedObject,
    getSharedImages: getSharedImages,
  };
})(window);
