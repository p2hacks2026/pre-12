const params = new URLSearchParams(window.location.search);
const photoId = params.get("id");
const resultImage = document.getElementById("result");
const detailStatus = document.getElementById("detailStatus");
const deleteButton = document.getElementById("deleteButton");
const deleteModal = document.getElementById("deleteModal");
const deleteError = document.getElementById("deleteError");
const confirmDeleteButton = document.getElementById("confirmDeleteButton");
const cancelDeleteButton = document.getElementById("cancelDeleteButton");

let currentRecord = null;
let isShowingOriginal = false;

function setTargetImage(imageDataUrl) {
  resultImage.src = imageDataUrl;
  resultImage.alt = isShowingOriginal ? "切り抜く前の元画像" : "切り抜いた透過画像";
  resultImage.setAttribute(
    "aria-label",
    isShowingOriginal ? "タップして切り抜き画像に戻る" : "タップして元画像に切り替え"
  );

  // p5.js側からもDataURLを使えるよう公開し、連携イベントを通知する。
  window.targetImageDataUrl = imageDataUrl;
  window.dispatchEvent(new CustomEvent("targetimagechange", {
    detail: { imageDataUrl: imageDataUrl },
  }));
  if (typeof window.loadImage === "function") {
    window.p5TargetImage = window.loadImage(imageDataUrl);
  }
  if (window.p5Sketch && typeof window.p5Sketch.setTargetImage === "function") {
    window.p5Sketch.setTargetImage(imageDataUrl);
  }
}

window.setTargetImage = setTargetImage;

function showDetailStatus(message) {
  detailStatus.textContent = message;
  detailStatus.hidden = false;
}

function toggleDisplayedImage() {
  if (!currentRecord) return;
  isShowingOriginal = !isShowingOriginal;
  setTargetImage(isShowingOriginal ? currentRecord.originalImage : currentRecord.cutoutImage);
}

resultImage.addEventListener("click", toggleDisplayedImage);
resultImage.addEventListener("keydown", function (event) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    toggleDisplayedImage();
  }
});

async function loadSelectedPhoto() {
  try {
    if (photoId) {
      currentRecord = await window.PhotoStore.getById(photoId);
      if (!currentRecord) {
        showDetailStatus("この画像は削除されたか、見つかりません。");
        return;
      }
      deleteButton.hidden = false;
      setTargetImage(currentRecord.cutoutImage);
      return;
    }

    const legacyPhoto = params.get("photo");
    if (legacyPhoto) {
      setTargetImage(legacyPhoto);
    } else {
      showDetailStatus("表示する画像がありません。");
    }
  } catch (error) {
    console.error("選択した画像を読み込めませんでした。", error);
    showDetailStatus("画像を読み込めませんでした。");
  }
}

deleteButton.addEventListener("click", function () {
  deleteError.hidden = true;
  deleteModal.hidden = false;
  cancelDeleteButton.focus();
});

cancelDeleteButton.addEventListener("click", function () {
  deleteModal.hidden = true;
});

confirmDeleteButton.addEventListener("click", async function () {
  if (!currentRecord || !photoId) return;
  confirmDeleteButton.disabled = true;

  try {
    await window.PhotoStore.deleteById(photoId);
    window.location.href = "present_phone.html";
  } catch (error) {
    console.error("画像を削除できませんでした。", error);
    deleteError.hidden = false;
  } finally {
    confirmDeleteButton.disabled = false;
  }
});

deleteModal.addEventListener("click", function (event) {
  if (event.target === deleteModal) deleteModal.hidden = true;
});

loadSelectedPhoto();
