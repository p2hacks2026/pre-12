const photoGrid = document.getElementById("photoGrid");
const galleryMessage = document.getElementById("galleryMessage");
const saveToast = document.getElementById("saveToast");

if (new URLSearchParams(window.location.search).get("saved") === "1") {
  saveToast.hidden = false;
  window.setTimeout(function () {
    saveToast.hidden = true;
  }, 2200);
}

function showGalleryMessage(message) {
  galleryMessage.hidden = false;
  galleryMessage.textContent = message;
}

async function loadSavedPhotos() {
  try {
    photoGrid.replaceChildren();
    const records = await window.PhotoStore.getAll();
    if (records.length === 0) {
      showGalleryMessage("保存した画像はありません。");
      return;
    }

    galleryMessage.hidden = true;
    records.forEach(function (record, index) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.value = record.id;
      tile.classList.toggle("in-town", record.inTown === true);
      tile.setAttribute(
        "aria-label",
        "切り抜き画像 " + (index + 1) + (record.inTown === true ? "、街に設定済み" : "") + " を拡大表示"
      );
      tile.style.backgroundImage = 'url("' + record.cutoutImage + '")';
      tile.addEventListener("click", function () {
        window.location.href = "present_detail.html?id=" + encodeURIComponent(record.id);
      });
      photoGrid.appendChild(tile);
    });
  } catch (error) {
    console.error("展示画像を読み込めませんでした。", error);
    showGalleryMessage("画像を読み込めませんでした。");
  }
}

loadSavedPhotos();
window.addEventListener("pageshow", function (event) {
  if (event.persisted) loadSavedPhotos();
});
