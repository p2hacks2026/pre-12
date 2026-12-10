const params = new URLSearchParams(window.location.search);
const photoId = params.get("id");
const resultImage = document.getElementById("result");
const detailStatus = document.getElementById("detailStatus");
const photoFields = document.getElementById("photoFields");
const photoNameInput = document.getElementById("photoName");
const photoBirthdayInput = document.getElementById("photoBirthday");
const nameSaveStatus = document.getElementById("nameSaveStatus");
const deleteButton = document.getElementById("deleteButton");
const deleteModal = document.getElementById("deleteModal");
const deleteError = document.getElementById("deleteError");
const confirmDeleteButton = document.getElementById("confirmDeleteButton");
const cancelDeleteButton = document.getElementById("cancelDeleteButton");

let currentRecord = null;
let isShowingOriginal = false;
let savedName = "";
let nameSaveTimer = null;
let nameSaveQueue = Promise.resolve();

function setTargetImage(imageDataUrl) {
  resultImage.src = imageDataUrl;
  resultImage.alt = isShowingOriginal ? "切り抜く前の元画像" : "切り抜いた透過画像";
  resultImage.setAttribute(
    "aria-label",
    isShowingOriginal ? "タップして切り抜き画像に戻る" : "タップして元画像に切り替え"
  );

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

function setNameSaveStatus(message, state) {
  nameSaveStatus.textContent = message;
  if (state) nameSaveStatus.dataset.state = state;
  else delete nameSaveStatus.dataset.state;
}

function persistCurrentName() {
  window.clearTimeout(nameSaveTimer);
  nameSaveTimer = null;

  if (!photoId || !currentRecord || photoNameInput.value === savedName) {
    return nameSaveQueue;
  }

  const operation = nameSaveQueue.catch(function () {
    return false;
  }).then(async function () {
    const name = photoNameInput.value;
    if (name === savedName) return true;

    setNameSaveStatus("名前を保存しています…");
    const updatedRecord = await window.PhotoStore.updateName(photoId, name);
    currentRecord = updatedRecord;
    savedName = updatedRecord.name;
    if (photoNameInput.value === savedName) {
      setNameSaveStatus("名前を保存しました。");
    }
    return true;
  });

  nameSaveQueue = operation.catch(function (error) {
    console.error("名前を保存できませんでした。", error);
    setNameSaveStatus("名前を保存できませんでした。", "error");
    return false;
  });
  return nameSaveQueue;
}

function scheduleNameSave() {
  window.clearTimeout(nameSaveTimer);
  if (!currentRecord || photoNameInput.value === savedName) {
    setNameSaveStatus("");
    return;
  }

  setNameSaveStatus("入力内容を保存します…");
  nameSaveTimer = window.setTimeout(persistCurrentName, 450);
}

function toggleDisplayedImage() {
  if (!currentRecord) return;
  isShowingOriginal = !isShowingOriginal;
  setTargetImage(isShowingOriginal ? currentRecord.originalImage : currentRecord.cutoutImage);
}

photoNameInput.addEventListener("input", scheduleNameSave);
photoNameInput.addEventListener("change", persistCurrentName);
photoNameInput.addEventListener("blur", persistCurrentName);

document.querySelectorAll(".actions a").forEach(function (link) {
  link.addEventListener("click", async function (event) {
    if (!currentRecord || photoNameInput.value === savedName) return;
    event.preventDefault();
    const saved = await persistCurrentName();
    if (saved) window.location.href = link.href;
  });
});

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
      photoFields.hidden = false;
      photoNameInput.value = currentRecord.name || "";
      savedName = photoNameInput.value;
      photoBirthdayInput.value = currentRecord.birthday || "";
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
