const sharedStage = document.getElementById("sharedStage");
const galleryMessage = document.getElementById("galleryMessage");
const refreshButton = document.getElementById("refreshButton");
const sharedInfoBox = document.getElementById("sharedInfoBox");
const imageModal = document.getElementById("imageModal");
const largeImage = document.getElementById("largeImage");
const modalImageHint = document.getElementById("modalImageHint");
const closeModalButton = document.getElementById("closeModal");

const MAX_DISPLAYED_IMAGES = 20;
const FLOOR_CENTER = [0.50, 0.63];
const FLOOR_SPOTS = [
  [0.50, 0.630], [0.40, 0.655], [0.60, 0.610], [0.54, 0.680], [0.44, 0.585],
  [0.68, 0.650], [0.31, 0.615], [0.59, 0.555], [0.35, 0.710], [0.47, 0.735],
  [0.48, 0.525], [0.73, 0.590], [0.66, 0.715], [0.33, 0.545], [0.23, 0.665],
  [0.22, 0.575], [0.79, 0.680], [0.72, 0.525], [0.76, 0.735], [0.22, 0.740],
];
function floorDistance([u, v]) {
  return Math.hypot(u - FLOOR_CENTER[0], (v - FLOOR_CENTER[1]) * 2.3);
}
FLOOR_SPOTS.sort((a, b) => floorDistance(a) - floorDistance(b));
const FOOT_OFFSET = 80;
const displayedItems = new Map();
let currentModalId = null;
let currentModalItem = null;
let currentModalShowingOriginal = false;
let lastFocusedItem = null;
let sharedRecordCount = 0;
let activeInfoId = null;

function shuffle(items) {
  const shuffled = items.slice();
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function preloadImage(record) {
  return new Promise(function (resolve) {
    const image = new Image();
    let settled = false;
    const timeout = window.setTimeout(function () {
      finish(false);
    }, 12000);

    function finish(loaded) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(loaded && image.naturalWidth > 0 ? { record: record, image: image } : null);
    }

    image.onload = function () { finish(true); };
    image.onerror = function () { finish(false); };
    image.alt = "";
    image.decoding = "async";
    image.src = record.imageUrl;
    if (image.complete && image.naturalWidth > 0) finish(true);
  });
}

function updateDisplayedCount() {
  galleryMessage.textContent = "集まった人数は" + sharedRecordCount + "人！";
}

function removeDisplayedItem(id) {
  const item = displayedItems.get(String(id));
  if (!item) return;
  item.button.remove();
  displayedItems.delete(String(id));
  if (activeInfoId === String(id)) hideSharedInfo();
  if (currentModalId === String(id)) closeImage();
  updateDisplayedCount();
}

function hideSharedInfo() {
  sharedInfoBox.hidden = true;
  activeInfoId = null;
}

function openImage(item, button) {
  const record = item.record;
  const displayName = String(record.name || "").trim() || "ナナシ";
  currentModalId = String(record.id);
  currentModalItem = item;
  currentModalShowingOriginal = false;
  lastFocusedItem = button;
  largeImage.alt = displayName + "の切り抜き画像";
  largeImage.onerror = function () {
    if (currentModalShowingOriginal && currentModalItem === item) {
      currentModalShowingOriginal = false;
      largeImage.src = record.imageUrl;
      largeImage.alt = displayName + "の切り抜き画像";
      modalImageHint.textContent = "元画像を読み込めませんでした。タップで再試行できます。";
      return;
    }
    removeDisplayedItem(currentModalId);
  };
  largeImage.onload = null;
  largeImage.src = record.imageUrl;
  modalImageHint.textContent = record.originalImageUrl
    ? "画像をタップすると元画像に切り替わります"
    : "元画像は登録されていません";
  imageModal.hidden = false;
  closeModalButton.focus();
}

function closeImage() {
  imageModal.hidden = true;
  largeImage.removeAttribute("src");
  largeImage.onerror = null;
  currentModalId = null;
  currentModalItem = null;
  currentModalShowingOriginal = false;
  if (lastFocusedItem && lastFocusedItem.isConnected) lastFocusedItem.focus();
  lastFocusedItem = null;
}

function jumpImage(image) {
  if (image.dataset.jumping) return;
  image.dataset.jumping = "1";
  const animation = image.animate([
    { offset: 0, transform: "translateY(0)", easing: "ease-out" },
    { offset: 0.35, transform: "translateY(-26px)", easing: "ease-in-out" },
    { offset: 1, transform: "translateY(0)" },
  ], { duration: 700, composite: "add" });
  animation.onfinish = function () { delete image.dataset.jumping; };
}

async function toggleExpandedImage() {
  const item = currentModalItem;
  if (!item || !item.record.originalImageUrl || largeImage.dataset.loading === "true") return;

  const record = item.record;
  const displayName = String(record.name || "").trim() || "ナナシ";
  const showOriginal = !currentModalShowingOriginal;
  if (showOriginal && !item.originalImage) {
    largeImage.dataset.loading = "true";
    modalImageHint.textContent = "元画像を読み込んでいます…";
    const loaded = await preloadImage({ id: record.id, imageUrl: record.originalImageUrl });
    delete largeImage.dataset.loading;
    if (currentModalItem !== item) return;
    if (!loaded) {
      modalImageHint.textContent = "元画像を読み込めませんでした。もう一度タップしてください。";
      return;
    }
    item.originalImage = loaded.image;
  }

  currentModalShowingOriginal = showOriginal;
  largeImage.src = showOriginal ? record.originalImageUrl : record.imageUrl;
  largeImage.alt = displayName + (showOriginal ? "の元画像" : "の切り抜き画像");
  modalImageHint.textContent = showOriginal
    ? "元画像を表示中です。タップすると切り抜き画像に戻ります"
    : "画像をタップすると元画像に切り替わります";
}

function showSharedInfo(item, button) {
  const record = item.record;
  const area = document.querySelector(".shared-phone").getBoundingClientRect();
  const rect = button.getBoundingClientRect();
  const displayName = String(record.name || "").trim() || "ナナシ";
  const displayBirthday = String(record.birthday || "").trim() || "不明";
  const nameText = document.createElement("p");
  nameText.textContent = "名前：" + displayName;
  const birthdayText = document.createElement("p");
  birthdayText.textContent = "誕生日：" + displayBirthday;
  const expandButton = document.createElement("button");
  expandButton.type = "button";
  expandButton.className = "shared-info-expand";
  expandButton.textContent = "拡大表示";
  expandButton.addEventListener("click", function (event) {
    event.stopPropagation();
    openImage(item, button);
  });
  sharedInfoBox.replaceChildren(nameText, birthdayText, expandButton);
  const isRight = rect.left + rect.width / 2 - area.left > area.width / 2;
  sharedInfoBox.className = "shared-info-box " + (isRight ? "tail-right" : "tail-left");
  sharedInfoBox.hidden = false;
  activeInfoId = String(record.id);

  const centerX = rect.left + rect.width / 2 - area.left;
  const halfWidth = rect.width / 2;
  const gap = 14;
  const left = isRight
    ? centerX - halfWidth - gap - sharedInfoBox.offsetWidth
    : centerX + halfWidth + gap;
  const top = rect.top + rect.height / 2 - area.top - sharedInfoBox.offsetHeight / 2;
  sharedInfoBox.style.left = Math.max(0, Math.min(left, area.width - sharedInfoBox.offsetWidth)) + "px";
  sharedInfoBox.style.top = Math.max(0, Math.min(top, area.height - sharedInfoBox.offsetHeight)) + "px";
}

function addDisplayedImage(item, index, stage, position, far, totalCount) {
  const record = item.record;
  const image = item.image;
  const id = String(record.id);
  const button = document.createElement("button");
  const displayName = String(record.name || "").trim() || "ナナシ";
  const label = displayName + "の人型";
  button.type = "button";
  button.className = "shared-image-item";
  button.setAttribute("aria-label", label + "の名前と誕生日を表示");
  button.dataset.id = id;
  image.alt = label;
  item.originalImage = null;
  button.appendChild(image);

  const angle = (Math.PI * 2 * index) / totalCount;
  const at = (x, y) => "translate(-50%, -50%) translate(" + x + "px, " + y + "px)";
  button.style.left = "50%";
  button.style.top = "50%";
  button.animate([
    { transform: at(Math.cos(angle) * far, Math.sin(angle) * far) },
    { transform: at(position.x, position.y) },
  ], { duration: 1200, delay: index * 100, easing: "ease-out", fill: "both" });

  button.addEventListener("click", function () {
    jumpImage(image);
    showSharedInfo(item, button);
  });
  image.addEventListener("error", function () {
    removeDisplayedItem(id);
  });
  stage.appendChild(button);
  displayedItems.set(id, { button: button, record: record });
}

async function loadSharedImages() {
  displayedItems.forEach(function (item) { item.button.remove(); });
  displayedItems.clear();
  sharedRecordCount = 0;
  hideSharedInfo();
  closeImage();
  galleryMessage.textContent = "共有画像を読み込んでいます…";
  refreshButton.disabled = true;

  try {
    if (!window.SupabaseShare || !window.SupabaseShare.isConfigured()) {
      throw new Error("共有機能の設定がまだ完了していません。SUPABASE_SETUP.md を確認してください。");
    }
    const records = await window.SupabaseShare.getSharedImages();
    sharedRecordCount = records.length;
    if (records.length === 0) {
      updateDisplayedCount();
      return;
    }

    const candidates = records.length > MAX_DISPLAYED_IMAGES ? shuffle(records) : records;
    const loadedItems = [];
    let cursor = 0;
    while (cursor < candidates.length && loadedItems.length < MAX_DISPLAYED_IMAGES) {
      const batch = candidates.slice(cursor, cursor + 8);
      cursor += batch.length;
      const loadedBatch = await Promise.all(batch.map(preloadImage));
      loadedBatch.forEach(function (item) {
        if (item && loadedItems.length < MAX_DISPLAYED_IMAGES) loadedItems.push(item);
      });
    }

    if (loadedItems.length === 0) {
      updateDisplayedCount();
      return;
    }

    const phone = document.querySelector(".shared-phone");
    const floor = document.querySelector(".bg-image").getBoundingClientRect();
    const area = sharedStage.getBoundingClientRect();
    const centerX = area.left + area.width / 2;
    const centerY = area.top + area.height / 2;
    const far = Math.hypot(phone.clientWidth, phone.clientHeight) / 2 + 300;
    const items = loadedItems.map(function (item, index) {
      const [u, v] = FLOOR_SPOTS[index];
      return {
        item: item,
        index: index,
        x: floor.left + floor.width * u - centerX,
        y: floor.top + floor.height * v - FOOT_OFFSET - centerY,
        v: v,
      };
    });

    items.slice().sort((a, b) => a.v - b.v).forEach(function (entry) {
      addDisplayedImage(
        entry.item,
        entry.index,
        sharedStage,
        { x: entry.x, y: entry.y },
        far,
        loadedItems.length
      );
    });

    updateDisplayedCount();
  } catch (error) {
    console.error("共有画像を読み込めませんでした。", error);
    galleryMessage.textContent = error.message || "共有画像を読み込めませんでした。更新をお試しください。";
  } finally {
    refreshButton.disabled = false;
  }
}

document.querySelector(".shared-phone").addEventListener("click", function (event) {
  if (!event.target.closest(".shared-image-item, .shared-info-box")) hideSharedInfo();
});
refreshButton.addEventListener("click", loadSharedImages);
closeModalButton.addEventListener("click", closeImage);
largeImage.addEventListener("click", toggleExpandedImage);
largeImage.addEventListener("keydown", function (event) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    toggleExpandedImage();
  }
});
imageModal.addEventListener("click", function (event) {
  if (event.target === imageModal) closeImage();
});
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && !imageModal.hidden) closeImage();
});

loadSharedImages();
