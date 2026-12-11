// IndexedDBから保存した画像を全部持ってくる
function getAllPhotos() {
  return new Promise(function (resolve, reject) {
    const open = indexedDB.open("pre12-photo-pairs", 1);
    open.onupgradeneeded = function () {
      open.result.createObjectStore("photos", { keyPath: "id" });
    };
    open.onerror = function () { reject(open.error); };
    open.onsuccess = function () {
      const db = open.result;
      const request = db.transaction("photos").objectStore("photos").getAll();
      request.onsuccess = function () { db.close(); resolve(request.result); };
      request.onerror = function () { db.close(); reject(request.error); };
    };
  });
}

// 画像を画面の外側から内側へ動かす
(async function () {
  const phone = document.querySelector(".phone");
  const stage = document.getElementById("stage");
  const message = document.getElementById("message");

  try {
    const records = await getAllPhotos();
    if (records.length === 0) {
      message.textContent = "保存した画像はありません。";
      return;
    }

    message.textContent = "作った人型は" + records.length + "枚！"; // 表示している枚数

    const far = Math.hypot(phone.clientWidth, phone.clientHeight) / 2 + 300;

    records.forEach(function (record, i) {
      const img = document.createElement("img");
      img.src = record.cutoutImage; // 切り抜き画像
      img.alt = "";
      img.dataset.id = record.id;

      const angle = (Math.PI * 2 * i) / records.length;
      const at = (r) =>
        `translate(-50%, -50%) translate(${Math.cos(angle) * r}px, ${Math.sin(angle) * r}px)`;

      stage.prepend(img); // 後から出る画像ほど後ろになる
      img.animate(
        [{ transform: at(far) }, { transform: at(records.length > 1 ? 40 : 0) }],
        { duration: 1200, delay: i * 100, easing: "ease-out", fill: "both" }
      );
    });
  } catch (error) {
    console.error(error);
    message.textContent = "画像を読み込めませんでした: " + error.message;
  }
})();

// 人型(透明でない部分)だけをクリック判定にする
const hitContext = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
hitContext.canvas.width = hitContext.canvas.height = 1;

let frontImage = null; // 一番前に出している人型

// 指定した人型を一番前に出す(nullなら元の順番に戻すだけ)
function bringToFront(img) {
  if (frontImage) frontImage.style.zIndex = ""; // 前の人型を元に戻す
  frontImage = img;
  if (img) img.style.zIndex = "1";
}

function findImage(x, y) {
  const images = Array.from(document.querySelectorAll("#stage img")).reverse(); // 手前から調べる
  if (frontImage) images.unshift(frontImage); // 一番前に出ている人型を最初に調べる
  return images.find(function (img) {
    const rect = img.getBoundingClientRect();
    if (!img.complete || x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return false;
    const sx = Math.floor((x - rect.left) / rect.width * img.naturalWidth);
    const sy = Math.floor((y - rect.top) / rect.height * img.naturalHeight);
    hitContext.clearRect(0, 0, 1, 1);
    hitContext.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1);
    return hitContext.getImageData(0, 0, 1, 1).data[3] > 0; // 透明なら対象外
  });
}

// クリックされた人型を跳ねさせる
function jump(img) {
  if (img.dataset.jumping) return; // 動いている間は重ねない
  img.dataset.jumping = "1";
  const animation = img.animate(
    [
      { offset: 0,    transform: "translateY(0)",     easing: "ease-out" },    // 上がる
      { offset: 0.35, transform: "translateY(-30px)", easing: "ease-in-out" }, // ゆっくり下りる
      { offset: 1,    transform: "translateY(0)" }
    ],
    { duration: 700, composite: "add" } // 今の位置に動きを足す
  );
  animation.onfinish = function () { delete img.dataset.jumping; };
}

const screenArea = document.querySelector(".phone");
const infoBox = document.getElementById("infoBox");

let boxRequest = 0; // 最後のクリックを見分ける番号

function hideBox() {
  boxRequest++;
  infoBox.hidden = true;
}

// 人型のすぐ横に吹き出しを出す
async function showBox(img, x) {
  hideBox();
  const request = boxRequest;
  const area = screenArea.getBoundingClientRect();
  const rect = img.getBoundingClientRect(); // 跳ねる前の位置を覚える

  let record;
  try {
    record = await window.PhotoStore.getById(img.dataset.id);
  } catch (error) {
    console.error(error);
  }
  if (request !== boxRequest) return; // 別の場所がクリックされていたら中止

  const nameText = document.createElement("p");
  nameText.textContent = "名前：" + ((record && record.name) || "未入力");
  const birthdayText = document.createElement("p");
  birthdayText.textContent = "誕生日：" + ((record && record.birthday) || "不明");
  infoBox.replaceChildren(nameText, birthdayText);
  infoBox.hidden = false;

  const isRight = x - area.left > area.width / 2;
  infoBox.className = isRight ? "tail-right" : "tail-left"; // しっぽを人型の側に向ける

  const center = rect.left + rect.width / 2 - area.left;
  const half = rect.width * 0.175; // 人型の幅の半分
  const gap = 14;                  // しっぽの分のすき間
  const left = isRight ? center - half - gap - infoBox.offsetWidth : center + half + gap;
  const top = rect.top + rect.height / 2 - area.top - infoBox.offsetHeight / 2;

  // 画面からはみ出さないようにする
  infoBox.style.left = Math.max(0, Math.min(left, area.width - infoBox.offsetWidth)) + "px";
  infoBox.style.top = Math.max(0, Math.min(top, area.height - infoBox.offsetHeight)) + "px";
}

screenArea.addEventListener("click", function (e) {
  if (e.target.closest(".btn, .logo, .title-return, #infoBox")) return; // ボタンなどを優先
  const img = findImage(e.clientX, e.clientY);
  if (!img) {
    hideBox();          // 何もない所をクリックしたら消す
    bringToFront(null); // 重なり順を元に戻す
    return;
  }
  bringToFront(img);    // クリックした人型を一番前へ
  jump(img);
  showBox(img, e.clientX);
});

// 人型の上だけカーソルを指の形にする
screenArea.addEventListener("pointermove", function (e) {
  screenArea.style.cursor = !e.target.closest(".btn, .logo, .title-return, #infoBox") && findImage(e.clientX, e.clientY) ? "pointer" : "";
});