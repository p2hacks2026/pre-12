const params = new URLSearchParams(window.location.search);
const photoId = params.get("id");
const resultImage = document.getElementById("result");
const detailStatus = document.getElementById("detailStatus");
const photoFields = document.getElementById("photoFields");
const photoNameInput = document.getElementById("photoName");
const photoBirthdayInput = document.getElementById("photoBirthday");
const nameSaveStatus = document.getElementById("nameSaveStatus");
const deleteButton = document.getElementById("deleteButton");
const townButton = document.getElementById("townButton");
const townStatus = document.getElementById("townStatus");
const deleteModal = document.getElementById("deleteModal");
const deleteError = document.getElementById("deleteError");
const confirmDeleteButton = document.getElementById("confirmDeleteButton");
const cancelDeleteButton = document.getElementById("cancelDeleteButton");
const shareButton = document.getElementById("shareButton");
const shareModal = document.getElementById("shareModal");
const shareStatus = document.getElementById("shareStatus");
const confirmShareButton = document.getElementById("confirmShareButton");
const cancelShareButton = document.getElementById("cancelShareButton");

let currentRecord = null;
let isShowingOriginal = false;
let savedName = "";
let nameSaveTimer = null;
let nameSaveQueue = Promise.resolve();
let isSharing = false;
let hasSharedThisRecord = false;

function hasLocalSharedFlag(id) {
  try {
    return window.localStorage.getItem("shared-cutout:" + id) === "true";
  } catch (error) {
    return false;
  }
}

function rememberSharedLocally(id) {
  try {
    window.localStorage.setItem("shared-cutout:" + id, "true");
  } catch (error) {
    // IndexedDB is the primary persistent store; private browsing may block localStorage.
  }
}

function updateShareButton() {
  shareButton.textContent = hasSharedThisRecord ? "共有済み" : "共有";
  shareButton.disabled = hasSharedThisRecord;
}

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

function renderTownControls(count) {
  if (!currentRecord || !photoId) return;

  const isInTown = currentRecord.inTown === true;
  const maxTownPhotos = window.PhotoStore.maxTownPhotos;
  const isFull = !isInTown && count >= maxTownPhotos;
  townButton.textContent = isInTown ? "設定済み" : "街に設定";
  townButton.disabled = isFull;
  townButton.setAttribute("aria-pressed", String(isInTown));
  townButton.setAttribute(
    "aria-label",
    isInTown ? "設定済み。押すと街から外します" : "街に設定"
  );
  townButton.title = isFull ? "街に表示できる画像は最大" + maxTownPhotos + "枚です。" : "";
  townStatus.hidden = !isFull;
  townStatus.textContent = isFull ? "街に表示できる画像は最大" + maxTownPhotos + "枚です。" : "";
}

async function refreshTownControls() {
  if (!currentRecord || !photoId) return;

  try {
    const results = await Promise.all([
      window.PhotoStore.getById(photoId),
      window.PhotoStore.getTownCount(),
    ]);
    if (!results[0]) return;
    currentRecord = results[0];
    renderTownControls(results[1]);
  } catch (error) {
    console.error("街の設定を読み込めませんでした。", error);
  }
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
      hasSharedThisRecord = currentRecord.shared === true || hasLocalSharedFlag(photoId);
      photoNameInput.value = currentRecord.name || "";
      savedName = photoNameInput.value;
      photoBirthdayInput.value = currentRecord.birthday || "";
      deleteButton.hidden = false;
      townButton.hidden = false;
      updateShareButton();
      shareButton.hidden = false;
      await refreshTownControls();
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

townButton.addEventListener("click", async function () {
  if (!currentRecord || !photoId || townButton.disabled) return;

  townButton.disabled = true;
  try {
    const result = await window.PhotoStore.setInTown(
      photoId,
      currentRecord.inTown !== true
    );
    currentRecord = result.record;
    renderTownControls(result.count);
  } catch (error) {
    console.error("街の設定を更新できませんでした。", error);
    townStatus.textContent = "街の設定を更新できませんでした。";
    townStatus.hidden = false;
    await refreshTownControls();
  }
});

window.addEventListener("focus", refreshTownControls);
window.addEventListener("pageshow", refreshTownControls);
document.addEventListener("visibilitychange", function () {
  if (!document.hidden) refreshTownControls();
});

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

function closeShareModal() {
  if (isSharing) return;
  shareModal.hidden = true;
  if (!shareButton.disabled) shareButton.focus();
  else resultImage.focus();
}

shareButton.addEventListener("click", function () {
  if (!currentRecord || !photoId || shareButton.disabled) return;
  shareStatus.textContent = hasSharedThisRecord ? "共有しました！" : "";
  delete shareStatus.dataset.state;
  confirmShareButton.disabled = hasSharedThisRecord;
  cancelShareButton.disabled = false;
  shareModal.hidden = false;
  confirmShareButton.focus();
});

cancelShareButton.addEventListener("click", closeShareModal);
shareModal.addEventListener("click", function (event) {
  if (event.target === shareModal) closeShareModal();
});
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && !shareModal.hidden) closeShareModal();
});

confirmShareButton.addEventListener("click", async function () {
  if (!currentRecord || !currentRecord.cutoutImage || confirmShareButton.disabled || isSharing) return;
  isSharing = true;
  confirmShareButton.disabled = true;
  cancelShareButton.disabled = true;
  shareStatus.textContent = "共有しています…";
  delete shareStatus.dataset.state;

  try {
    if (!window.SupabaseShare || !window.SupabaseShare.isConfigured()) {
      throw new Error("Supabase共有機能の設定が必要です。SUPABASE_SETUP.md を確認してください。");
    }
    const nameSaved = await persistCurrentName();
    if (nameSaved === false) throw new Error("名前を保存できませんでした。もう一度お試しください。");
    const latestRecord = await window.PhotoStore.getById(photoId);
    if (!latestRecord) throw new Error("共有する画像が見つかりません。");
    currentRecord = latestRecord;
    await window.SupabaseShare.uploadCutout(currentRecord.cutoutImage, {
      name: currentRecord.name,
      birthday: currentRecord.birthday,
      originalImage: currentRecord.originalImage,
    });
    hasSharedThisRecord = true;
    rememberSharedLocally(photoId);
    updateShareButton();
    try {
      currentRecord = await window.PhotoStore.markShared(photoId);
    } catch (stateError) {
      console.error("共有済み状態を端末に保存できませんでした。", stateError);
    }
    shareStatus.textContent = "共有しました！";
    confirmShareButton.textContent = "共有済み";
  } catch (error) {
    console.error("画像を共有できませんでした。", error);
    const reason = window.SupabaseShare && typeof window.SupabaseShare.explainUploadError === "function"
      ? window.SupabaseShare.explainUploadError(error)
      : (error.message || "共有に失敗しました。");
    shareStatus.textContent = reason;
    shareStatus.dataset.state = "error";
  } finally {
    isSharing = false;
    confirmShareButton.disabled = hasSharedThisRecord;
    cancelShareButton.disabled = false;
  }
});

loadSelectedPhoto();
