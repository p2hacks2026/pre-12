
const photoGrid = document.getElementById("photoGrid");
const galleryMessage = document.getElementById("galleryMessage");
const saveToast = document.getElementById("saveToast");


// ===================================
// 保存通知
// ===================================

if (new URLSearchParams(window.location.search).get("saved") === "1") {

  saveToast.hidden = false;

  window.setTimeout(function () {
    saveToast.hidden = true;
  }, 2200);

}


// ===================================
// メッセージ表示
// ===================================

function showGalleryMessage(message) {

  galleryMessage.hidden = false;
  galleryMessage.textContent = message;

}


// ===================================
// 画像データをBlobに変換
// ===================================

async function convertImageToBlob(imageData) {

  // Blob形式の場合
  if (imageData instanceof Blob) {
    return imageData;
  }

  // Data URLなどの文字列の場合
  if (typeof imageData === "string") {

    const response = await fetch(imageData);

    if (!response.ok) {
      throw new Error("画像を読み込めませんでした。");
    }

    return await response.blob();

  }

  throw new Error("対応していない画像形式です。");

}


// ===================================
// 画像のシェア
// ===================================

async function shareImage(record, button) {

  try {

    button.disabled = true;
    button.textContent = "準備中...";

    // 保存された画像を取得
    const blob = await convertImageToBlob(record.cutoutImage);

    // ファイル名を決定
    const file = new File(
      [blob],
      "cropped-image.png",
      {
        type: "image/png"
      }
    );

    // Web Share APIが使えるか確認
    if (
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    ) {

      await navigator.share({

        files: [file],

        title: record.name || "Photo Cropper"

      });

    } else {

      // 共有非対応の場合はダウンロード
      downloadSharedImage(blob);

      alert(
        "このブラウザでは画像共有に対応していないため、画像をダウンロードします。"
      );

    }

  } catch (error) {

    // ユーザーが共有メニューを閉じた場合
    if (error.name === "AbortError") {
      return;
    }

    console.error("画像のシェアに失敗しました。", error);

    alert("画像をシェアできませんでした。");

  } finally {

    button.disabled = false;
    button.textContent = "↗ シェア";

  }

}


// ===================================
// シェア非対応時のダウンロード
// ===================================

function downloadSharedImage(blob) {

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = "cropped-image.png";

  document.body.appendChild(link);

  link.click();

  link.remove();

  window.setTimeout(function () {

    URL.revokeObjectURL(url);

  }, 1000);

}


// ===================================
// 画像一覧の読み込み
// ===================================

async function loadSavedPhotos() {

  try {

    const records = await window.PhotoStore.getAll();

    if (records.length === 0) {

      showGalleryMessage("保存した画像はありません。");

      return;

    }

    records.forEach(function (record, index) {

      // 画像1枚分の領域
      const tile = document.createElement("div");

      tile.className = "photo-tile";


      // -----------------------------------
      // 画像表示ボタン
      // -----------------------------------

      const imageButton = document.createElement("button");

      imageButton.type = "button";

      imageButton.className = "photo-tile__image";

      imageButton.setAttribute(
        "aria-label",
        "切り抜き画像 " + (index + 1) + " を拡大表示"
      );

      imageButton.style.backgroundImage =
        'url("' + record.cutoutImage + '")';


      // 画像を押したら詳細画面へ
      imageButton.addEventListener("click", function () {

        window.location.href =
          "present_detail.html?id=" +
          encodeURIComponent(record.id);

      });


      // -----------------------------------
      // シェアボタン
      // -----------------------------------

      const shareButton = document.createElement("button");

      shareButton.type = "button";

      shareButton.className = "photo-tile__share";

      shareButton.textContent = "↗ シェア";

      shareButton.setAttribute(
        "aria-label",
        "切り抜き画像 " + (index + 1) + " をシェア"
      );


      // シェアボタンを押したとき
      shareButton.addEventListener("click", function (event) {

        event.stopPropagation();

        shareImage(record, shareButton);

      });


      // -----------------------------------
      // 画像とシェアボタンをまとめる
      // -----------------------------------

      tile.appendChild(imageButton);

      tile.appendChild(shareButton);

      photoGrid.appendChild(tile);

    });

  } catch (error) {

    console.error("展示画像を読み込めませんでした。", error);

    showGalleryMessage("画像を読み込めませんでした。");

  }

}


// ===================================
// 実行
// ===================================

loadSavedPhotos();
