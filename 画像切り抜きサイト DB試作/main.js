// ===================================
// Photo Cropper
// ===================================


// ===================================
// HTML要素の取得
// ===================================

const imageInput = document.getElementById("image-input");

const canvas = document.getElementById("preview-canvas");
const ctx = canvas.getContext("2d");

const clipZoomRange = document.getElementById("clip-zoom-range");

const resetButton = document.getElementById("reset-button");

const previewButton = document.getElementById("preview-button");
const backButton = document.getElementById("back-button");
const downloadButton = document.getElementById("download-button");

const editorView = document.getElementById("editor-view");
const resultView = document.getElementById("result-view");

const resultCanvas = document.getElementById("result-canvas");
const resultCtx = resultCanvas.getContext("2d");

const toggleAdjustment = document.getElementById("toggle-adjustment");
const adjustmentPanel = document.getElementById("adjustment-panel");
const toggleIcon = document.getElementById("toggle-icon");


// ===================================
// Canvasの設定
// ===================================

const CANVAS_WIDTH = 1070;
const CANVAS_HEIGHT = 1413;

canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

resultCanvas.width = CANVAS_WIDTH;
resultCanvas.height = CANVAS_HEIGHT;


// ===================================
// 切り抜き形状（Path2D）
// アップロードされた形状をそのまま使用
// ===================================

// 横方向の補正
const CENTER_X = 25;

// マスク全体を構成するPath2D
const clipPath = new Path2D();


// -----------------------------------
// 上部の丸い部分
// -----------------------------------

const topPath = new Path2D();

topPath.moveTo(520 + CENTER_X, 140);

topPath.bezierCurveTo(
    607 + CENTER_X, 140,
    680 + CENTER_X, 211,
    680 + CENTER_X, 298
);

topPath.bezierCurveTo(
    680 + CENTER_X, 385,
    607 + CENTER_X, 458,
    520 + CENTER_X, 458
);

topPath.bezierCurveTo(
    432 + CENTER_X, 458,
    360 + CENTER_X, 385,
    360 + CENTER_X, 298
);

topPath.bezierCurveTo(
    360 + CENTER_X, 211,
    432 + CENTER_X, 140,
    520 + CENTER_X, 140
);

topPath.closePath();


// -----------------------------------
// 下部の裾が広がった部分
// -----------------------------------

const bottomPath = new Path2D();

bottomPath.moveTo(456 + CENTER_X, 520);

// 上端
bottomPath.lineTo(568 + CENTER_X, 520);

// 右上の角から右側の斜面
bottomPath.bezierCurveTo(
    581 + CENTER_X, 520,
    586 + CENTER_X, 565,
    600 + CENTER_X, 620
);

bottomPath.bezierCurveTo(
    620 + CENTER_X, 700,
    650 + CENTER_X, 850,
    671 + CENTER_X, 1011
);

// 右下側
bottomPath.bezierCurveTo(
    685 + CENTER_X, 1065,
    700 + CENTER_X, 1125,
    706 + CENTER_X, 1156
);

// 右下の丸み
bottomPath.bezierCurveTo(
    700 + CENTER_X, 1205,
    665 + CENTER_X, 1245,
    618 + CENTER_X, 1266
);

bottomPath.bezierCurveTo(
    575 + CENTER_X, 1288,
    540 + CENTER_X, 1296,
    471 + CENTER_X, 1296
);

// 下端から左側の丸み
bottomPath.bezierCurveTo(
    405 + CENTER_X, 1285,
    350 + CENTER_X, 1250,
    329 + CENTER_X, 1206
);

bottomPath.bezierCurveTo(
    315 + CENTER_X, 1180,
    311 + CENTER_X, 1165,
    311 + CENTER_X, 1153
);

// 左側の斜面
bottomPath.bezierCurveTo(
    330 + CENTER_X, 1070,
    350 + CENTER_X, 980,
    376 + CENTER_X, 863
);

bottomPath.bezierCurveTo(
    400 + CENTER_X, 750,
    430 + CENTER_X, 610,
    456 + CENTER_X, 520
);

bottomPath.closePath();


// 2つの図形を1つのマスクとして扱う
clipPath.addPath(topPath);
clipPath.addPath(bottomPath);


// ===================================
// 変数
// ===================================

let photo = null;

// マスクの拡大率
let clipZoom = 1;

// 写真の拡大率
let imageZoom = 1;

// 写真の回転角度（ラジアン）
let imageRotation = 0;

// 写真の位置
let offsetX = 0;
let offsetY = 0;

// タッチ中の指を管理
const pointers = new Map();

// 二本指操作の前回の状態
let previousGesture = null;

// 一本指操作の前回の位置
let lastX = 0;
let lastY = 0;


// ===================================
// 写真の読み込み
// ===================================

imageInput.addEventListener("change", (event) => {

    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert("画像ファイルを選択してください");
        return;
    }

    const newPhoto = new Image();
    const url = URL.createObjectURL(file);

    newPhoto.onload = () => {

        URL.revokeObjectURL(url);

        photo = newPhoto;

        resetAdjustment();

        console.log("写真の読み込み成功");

    };

    newPhoto.onerror = () => {

        URL.revokeObjectURL(url);

        console.error("写真の読み込みに失敗しました");

        alert("画像を読み込めませんでした");

    };

    newPhoto.src = url;

});


// ===================================
// 写真の描画
// ===================================

function drawPhoto(targetCtx) {

    if (!photo) return;

    // 写真の基本倍率
    const baseScale = Math.max(
        CANVAS_WIDTH / photo.naturalWidth,
        CANVAS_HEIGHT / photo.naturalHeight
    );

    // 写真の拡大率
    const scale = baseScale * imageZoom;

    const width = photo.naturalWidth * scale;
    const height = photo.naturalHeight * scale;

    targetCtx.save();

    // 写真の中心位置に移動
    targetCtx.translate(
        CANVAS_WIDTH / 2 + offsetX,
        CANVAS_HEIGHT / 2 + offsetY
    );

    // 写真を回転
    targetCtx.rotate(imageRotation);

    // 中央を基準に写真を描画
    targetCtx.drawImage(
        photo,
        -width / 2,
        -height / 2,
        width,
        height
    );

    targetCtx.restore();

}


// ===================================
// マスクの変換
// ===================================

function applyClipTransform(targetCtx) {

    targetCtx.translate(
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2
    );

    targetCtx.scale(clipZoom, clipZoom);

    targetCtx.translate(
        -CANVAS_WIDTH / 2,
        -CANVAS_HEIGHT / 2
    );

}


// ===================================
// 編集画面のプレビュー
// ===================================

function drawPreview() {

    if (!photo) return;

    ctx.clearRect(
        0,
        0,
        CANVAS_WIDTH,
        CANVAS_HEIGHT
    );

    // 写真を描画
    drawPhoto(ctx);


    // 範囲外を半透明にするための一時Canvas
    const overlayCanvas = document.createElement("canvas");

    overlayCanvas.width = CANVAS_WIDTH;
    overlayCanvas.height = CANVAS_HEIGHT;

    const overlayCtx = overlayCanvas.getContext("2d");

    overlayCtx.fillStyle = "rgba(0, 0, 0, 0.45)";

    overlayCtx.fillRect(
        0,
        0,
        CANVAS_WIDTH,
        CANVAS_HEIGHT
    );

    // マスクの内側だけ黒いオーバーレイを消す
    overlayCtx.save();

    applyClipTransform(overlayCtx);

    overlayCtx.globalCompositeOperation = "destination-out";

    overlayCtx.fill(clipPath);

    overlayCtx.restore();

    // 写真の上に重ねる
    ctx.drawImage(overlayCanvas, 0, 0);

}


// ===================================
// 完成画像の生成
// ===================================

function createResult() {

    resultCtx.clearRect(
        0,
        0,
        CANVAS_WIDTH,
        CANVAS_HEIGHT
    );

    resultCtx.save();

    // マスクを拡大・縮小
    applyClipTransform(resultCtx);

    // マスクの内側だけ描画する
    resultCtx.clip(clipPath);

    // クリッピング範囲を保持したまま座標変換をリセット
    resultCtx.setTransform(1, 0, 0, 1, 0, 0);

    // 写真を描画
    drawPhoto(resultCtx);

    resultCtx.restore();

}


// ===================================
// マスクの拡大・縮小
// ===================================

clipZoomRange.addEventListener("input", () => {

    clipZoom = Number(clipZoomRange.value);

    drawPreview();

});


// ===================================
// 二本指操作用の計算
// ===================================

function getDistance(p1, p2) {

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;

    return Math.sqrt(dx * dx + dy * dy);

}


function getAngle(p1, p2) {

    return Math.atan2(
        p2.y - p1.y,
        p2.x - p1.x
    );

}


function getMidpoint(p1, p2) {

    return {
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2
    };

}


function normalizeAngle(angle) {

    while (angle > Math.PI) {
        angle -= Math.PI * 2;
    }

    while (angle < -Math.PI) {
        angle += Math.PI * 2;
    }

    return angle;

}


// ===================================
// Canvas上の座標を取得
// ===================================

function getCanvasPoint(event) {

    const rect = canvas.getBoundingClientRect();

    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;

    return {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY
    };

}


// ===================================
// 指を置いたとき
// ===================================

canvas.addEventListener("pointerdown", (event) => {

    if (!photo) return;

    event.preventDefault();

    const point = getCanvasPoint(event);

    pointers.set(event.pointerId, point);

    canvas.setPointerCapture(event.pointerId);

    if (pointers.size === 1) {

        lastX = point.x;
        lastY = point.y;

    }

    if (pointers.size === 2) {

        const points = [...pointers.values()];

        previousGesture = {
            midpoint: getMidpoint(points[0], points[1]),
            distance: getDistance(points[0], points[1]),
            angle: getAngle(points[0], points[1])
        };

    }

});


// ===================================
// 指を動かしたとき
// ===================================

canvas.addEventListener("pointermove", (event) => {

    if (!pointers.has(event.pointerId)) return;

    event.preventDefault();

    const point = getCanvasPoint(event);

    pointers.set(event.pointerId, point);


    // 一本指：写真を移動
    if (pointers.size === 1) {

        offsetX += point.x - lastX;
        offsetY += point.y - lastY;

        lastX = point.x;
        lastY = point.y;

    }


    // 二本指：移動・拡大・回転
    if (pointers.size === 2) {

        const points = [...pointers.values()];

        const midpoint = getMidpoint(points[0], points[1]);
        const distance = getDistance(points[0], points[1]);
        const angle = getAngle(points[0], points[1]);

        if (
            previousGesture &&
            previousGesture.distance > 0 &&
            distance > 0
        ) {

            // 二本指の中間位置の移動
            offsetX += midpoint.x - previousGesture.midpoint.x;
            offsetY += midpoint.y - previousGesture.midpoint.y;

            // 拡大・縮小
            const zoomRatio = distance / previousGesture.distance;

            imageZoom *= zoomRatio;

            imageZoom = Math.max(
                0.5,
                Math.min(4, imageZoom)
            );

            // 回転
            const rotationDelta = normalizeAngle(
                angle - previousGesture.angle
            );

            imageRotation += rotationDelta;

        }

        previousGesture = {
            midpoint: midpoint,
            distance: distance,
            angle: angle
        };

    }

    drawPreview();

});


// ===================================
// 指を離したとき
// ===================================

function finishPointer(event) {

    pointers.delete(event.pointerId);

    previousGesture = null;

    if (pointers.size === 1) {

        const point = [...pointers.values()][0];

        lastX = point.x;
        lastY = point.y;

    }

}

canvas.addEventListener("pointerup", finishPointer);
canvas.addEventListener("pointercancel", finishPointer);
canvas.addEventListener("lostpointercapture", finishPointer);


// ===================================
// 調整リセット
// ===================================

function resetAdjustment() {

    clipZoom = 1;

    imageZoom = 1;
    imageRotation = 0;

    offsetX = 0;
    offsetY = 0;

    clipZoomRange.value = 1;

    pointers.clear();
    previousGesture = null;

    drawPreview();

}


resetButton.addEventListener("click", () => {

    resetAdjustment();

});


// ===================================
// 決定・プレビュー
// ===================================

previewButton.addEventListener("click", () => {

    if (!photo) {

        alert("先に写真を読み込んでください");
        return;

    }

    createResult();

    editorView.hidden = true;
    resultView.hidden = false;

});


// ===================================
// 編集画面に戻る
// ===================================

backButton.addEventListener("click", () => {

    resultView.hidden = true;
    editorView.hidden = false;

});


// ===================================
// IndexedDB保存機能
// START
// ===================================

const DB_NAME = "PhotoCropperDB";
const DB_VERSION = 1;
const STORE_NAME = "pngImages";


function openDatabase() {

    return new Promise((resolve, reject) => {

        if (!window.indexedDB) {

            reject(new Error("このブラウザはIndexedDBに対応していません"));

            return;

        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {

            const db = event.target.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {

                db.createObjectStore(STORE_NAME);

            }

        };

        request.onsuccess = () => {

            resolve(request.result);

        };

        request.onerror = () => {

            reject(request.error);

        };

    });

}


async function saveToIndexedDB(blob) {

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(STORE_NAME, "readwrite");

        const store = transaction.objectStore(STORE_NAME);

        // "latest" に最新のPNGを保存（既存データは上書き）
        store.put(blob, "latest");

        transaction.oncomplete = () => {

            db.close();

            resolve();

        };

        transaction.onerror = () => {

            db.close();

            reject(transaction.error);

        };

        transaction.onabort = () => {

            db.close();

            reject(transaction.error || new Error("保存が中断されました"));

        };

    });

}

// IndexedDB保存機能
// END
// ===================================


// ===================================
// 通常ダウンロード機能
// START
// ===================================

function downloadPNG(blob) {

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "cropped-image.png";

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {

        URL.revokeObjectURL(url);

    }, 1000);

}

// 通常ダウンロード機能
// END
// ===================================


// ===================================
// PNG保存
// ===================================

downloadButton.addEventListener("click", () => {

    resultCanvas.toBlob(async (blob) => {

        if (!blob) {

            alert("画像の生成に失敗しました");

            return;

        }

        let indexedDBSaved = false;
        let downloaded = false;


        // IndexedDBへの保存
        try {

            await saveToIndexedDB(blob);

            indexedDBSaved = true;

            console.log("IndexedDBへの保存に成功しました");

        } catch (error) {

            console.error("IndexedDBへの保存に失敗しました", error);

        }


        // 通常ダウンロード
        try {

            downloadPNG(blob);

            downloaded = true;

            console.log("PNGのダウンロードを開始しました");

        } catch (error) {

            console.error("PNGのダウンロードに失敗しました", error);

        }


        if (indexedDBSaved && downloaded) {

            alert("PNGを保存しました");

        } else if (indexedDBSaved) {

            alert("ブラウザ内には保存しましたが、ダウンロードに失敗しました");

        } else if (downloaded) {

            alert("ダウンロードを開始しました。ブラウザ内への保存には失敗しました");

        } else {

            alert("画像の保存に失敗しました");

        }

    }, "image/png");

});


// ===================================
// 調整エリアの開閉
// ===================================

toggleAdjustment.addEventListener("click", () => {

    const isClosed = adjustmentPanel.hidden;

    adjustmentPanel.hidden = !isClosed;

    toggleIcon.textContent = isClosed ? "▼" : "▶";

    toggleAdjustment.setAttribute(
        "aria-expanded",
        String(isClosed)
    );

});