const video = document.getElementById("cameraVideo");
const previewFrame = document.getElementById("previewFrame");
const cameraOverlay = document.getElementById("cameraOverlay");
const startButton = document.getElementById("startCameraButton");
const takePhotoButton = document.getElementById("takePhotoButton");
const statusMessage = document.getElementById("cameraStatus");
const capturedPhoto = document.getElementById("capturedPhoto");
const photoCanvas = document.getElementById("photoCanvas");
const originalCanvas = document.createElement("canvas");

const FRAME_WIDTH = 400;
const HEAD_DIAMETER = 120;
const HEAD_RADIUS = HEAD_DIAMETER / 2;
const STEM_MAX_WIDTH = 140;
const STEM_TARGET_HEIGHT = STEM_MAX_WIDTH * 2.5;
const SHAPE_GAP = 20;
const FRAME_MARGIN = 16;
const maskCanvas = document.createElement("canvas");
let cameraStream = null;
let hasCapturedPhoto = false;
let originalImageDataUrl = "";

function getCutoutGeometry(frameHeight) {
  const bodyHeight = Math.max(
    0,
    Math.min(STEM_TARGET_HEIGHT, frameHeight - HEAD_DIAMETER - SHAPE_GAP - FRAME_MARGIN * 2)
  );
  const totalHeight = HEAD_DIAMETER + SHAPE_GAP + bodyHeight;
  const top = (frameHeight - totalHeight) / 2;
  const headY = top + HEAD_RADIUS;
  const bodyTop = headY + HEAD_RADIUS + SHAPE_GAP;

  return {
    frameHeight: frameHeight,
    headX: FRAME_WIDTH / 2,
    headY: headY,
    headRadius: HEAD_RADIUS,
    bodyTop: bodyTop,
    bodyHeight: bodyHeight,
    stemCenterX: FRAME_WIDTH / 2,
    stemCenterY: bodyTop + bodyHeight / 2,
    stemRadiusX: STEM_MAX_WIDTH / 2,
    stemRadiusY: bodyHeight / 2,
  };
}

function buildCameraOverlay() {
  const frame = previewFrame.getBoundingClientRect();
  const frameHeight = frame.width ? FRAME_WIDTH * frame.height / frame.width : 600;
  const shape = getCutoutGeometry(frameHeight);
  const viewBox = "0 0 " + FRAME_WIDTH + " " + frameHeight;
  cameraOverlay.setAttribute("viewBox", viewBox);
  cameraOverlay.innerHTML =
    '<defs>' +
      '<mask id="cameraOverlayMask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="' + FRAME_WIDTH + '" height="' + frameHeight + '">' +
        '<rect width="' + FRAME_WIDTH + '" height="' + frameHeight + '" fill="white"></rect>' +
        '<circle cx="' + shape.headX + '" cy="' + shape.headY + '" r="' + shape.headRadius + '" fill="black"></circle>' +
        '<ellipse cx="' + shape.stemCenterX + '" cy="' + shape.stemCenterY + '" rx="' + shape.stemRadiusX + '" ry="' + shape.stemRadiusY + '" fill="black"></ellipse>' +
      '</mask>' +
    '</defs>' +
    '<rect width="' + FRAME_WIDTH + '" height="' + frameHeight + '" fill="#d4dbe6" fill-opacity="0.76" mask="url(#cameraOverlayMask)"></rect>';
}

buildCameraOverlay();
if ("ResizeObserver" in window) {
  new ResizeObserver(buildCameraOverlay).observe(previewFrame);
} else {
  window.addEventListener("resize", buildCameraOverlay);
}

function showStatus(message, state) {
  statusMessage.textContent = message;
  statusMessage.setAttribute("role", state === "error" ? "alert" : "status");
  if (state) {
    statusMessage.dataset.state = state;
  } else {
    delete statusMessage.dataset.state;
  }
}

function stopCamera(message) {
  if (cameraStream) {
    cameraStream.getTracks().forEach(function (track) {
      track.stop();
    });
  }
  cameraStream = null;
  video.srcObject = null;
  previewFrame.classList.remove("is-live", "is-captured");
  capturedPhoto.hidden = true;
  capturedPhoto.removeAttribute("src");
  hasCapturedPhoto = false;
  startButton.disabled = false;
  startButton.textContent = "カメラを起動する";
  takePhotoButton.textContent = "写真を撮る";
  takePhotoButton.disabled = true;
  if (message) showStatus(message);
}

function explainCameraError(error) {
  if (error && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) {
    return "カメラの使用が許可されていません。ブラウザーの設定で許可してから、もう一度お試しください。";
  }
  if (error && error.name === "NotFoundError") {
    return "この端末でカメラが見つかりませんでした。";
  }
  if (error && error.name === "NotReadableError") {
    return "カメラを起動できません。他のアプリで使用中の場合は閉じてから、もう一度お試しください。";
  }
  return "カメラを起動できませんでした。ブラウザーの設定を確認してください。";
}

function drawExclamationCutout(context, width, height, shape) {
  const scaleX = width / FRAME_WIDTH;
  const scaleY = height / shape.frameHeight;

  context.save();
  context.scale(scaleX, scaleY);
  context.fillStyle = "#fff";
  context.beginPath();
  context.arc(shape.headX, shape.headY, shape.headRadius, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(shape.stemCenterX, shape.stemCenterY, shape.stemRadiusX, shape.stemRadiusY, 0, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function captureOriginalPhoto() {
  const frame = previewFrame.getBoundingClientRect();
  const frameAspect = frame.width / frame.height;
  const frameHeight = FRAME_WIDTH / frameAspect;
  const shape = getCutoutGeometry(frameHeight);
  let sourceX = 0;
  let sourceY = 0;
  let sourceWidth = video.videoWidth;
  let sourceHeight = video.videoHeight;

  if (sourceWidth / sourceHeight > frameAspect) {
    sourceWidth = sourceHeight * frameAspect;
    sourceX = (video.videoWidth - sourceWidth) / 2;
  } else {
    sourceHeight = sourceWidth / frameAspect;
    sourceY = (video.videoHeight - sourceHeight) / 2;
  }

  const pixelScale = Math.min(sourceWidth / FRAME_WIDTH, sourceHeight / frameHeight);
  const fullWidth = Math.round(FRAME_WIDTH * pixelScale);
  const fullHeight = Math.round(frameHeight * pixelScale);
  originalCanvas.width = fullWidth;
  originalCanvas.height = fullHeight;

  const context = originalCanvas.getContext("2d");
  context.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, fullWidth, fullHeight);
  originalImageDataUrl = originalCanvas.toDataURL("image/jpeg", 0.92);
}

function getCutoutImage() {
  if (!originalCanvas.width || !originalCanvas.height) {
    throw new Error("No captured original image is available.");
  }

  const fullWidth = originalCanvas.width;
  const fullHeight = originalCanvas.height;
  const frameHeight = FRAME_WIDTH * fullHeight / fullWidth;
  const shape = getCutoutGeometry(frameHeight);
  photoCanvas.width = fullWidth;
  photoCanvas.height = fullHeight;

  const context = photoCanvas.getContext("2d");
  context.drawImage(originalCanvas, 0, 0);

  maskCanvas.width = fullWidth;
  maskCanvas.height = fullHeight;
  drawExclamationCutout(maskCanvas.getContext("2d"), fullWidth, fullHeight, shape);

  context.globalCompositeOperation = "destination-in";
  context.drawImage(maskCanvas, 0, 0);
  context.globalCompositeOperation = "source-over";

  return photoCanvas.toDataURL("image/png");
}

function captureCutoutPhoto() {
  captureOriginalPhoto();
  capturedPhoto.src = getCutoutImage();
  capturedPhoto.hidden = false;
}

async function saveCapturedPair() {
  takePhotoButton.disabled = true;
  startButton.disabled = true;
  showStatus("保存しています…");

  try {
    if (!window.PhotoStore) {
      throw new Error("IndexedDB storage is unavailable.");
    }

    const record = await window.PhotoStore.savePair({
      cutoutImage: getCutoutImage(),
      originalImage: originalImageDataUrl,
    });
    showStatus("保存しました！");
    await new Promise(function (resolve) {
      window.setTimeout(resolve, 350);
    });
    window.location.href = "./present_phone.html?saved=1&id=" + encodeURIComponent(record.id);
  } catch (error) {
    console.error("Could not save the photo pair to IndexedDB.", error);
    showStatus("容量がいっぱいで保存できません", "error");
    takePhotoButton.disabled = false;
  } finally {
    startButton.disabled = false;
  }
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    startButton.disabled = false;
    startButton.textContent = "カメラを起動する";
    showStatus("カメラを使うにはHTTPSでこのページを開き、対応ブラウザーをご利用ください。", "error");
    return false;
  }

  startButton.disabled = true;
  showStatus("カメラの使用許可を確認しています…");

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } }
    });
    video.srcObject = cameraStream;
    await video.play();
    previewFrame.classList.remove("is-captured");
    previewFrame.classList.add("is-live");
    startButton.textContent = "カメラを停止する";
    takePhotoButton.disabled = false;
    showStatus("撮影する位置に合わせてください。");
    return true;
  } catch (error) {
    stopCamera();
    showStatus(explainCameraError(error), "error");
    return false;
  } finally {
    startButton.disabled = false;
  }
}

startButton.addEventListener("click", async function () {
  if (hasCapturedPhoto) {
    hasCapturedPhoto = false;
    originalImageDataUrl = "";
    originalCanvas.width = 0;
    originalCanvas.height = 0;
    capturedPhoto.hidden = true;
    capturedPhoto.removeAttribute("src");
    previewFrame.classList.remove("is-captured");
    takePhotoButton.textContent = "写真を撮る";
    takePhotoButton.disabled = true;
    startButton.textContent = "カメラを起動中…";
    await startCamera();
    return;
  }

  if (cameraStream) {
    stopCamera("カメラを停止しました。");
    return;
  }

  await startCamera();
});

takePhotoButton.addEventListener("click", function () {
  if (hasCapturedPhoto) {
    saveCapturedPair();
    return;
  }

  if (!cameraStream || !video.videoWidth || !video.videoHeight) {
    showStatus("カメラ映像が表示されるまでお待ちください。", "error");
    return;
  }

  try {
    captureCutoutPhoto();
  } catch (error) {
    console.error("Could not create the transparent cutout image.", error);
    showStatus("写真を処理できませんでした。もう一度撮影してください。", "error");
    return;
  }
  cameraStream.getTracks().forEach(function (track) {
    track.stop();
  });
  cameraStream = null;
  video.srcObject = null;
  hasCapturedPhoto = true;
  previewFrame.classList.remove("is-live");
  previewFrame.classList.add("is-captured");
  startButton.textContent = "撮り直し";
  takePhotoButton.textContent = "決定";
  takePhotoButton.disabled = false;
  showStatus("撮影しました。「撮り直し」または「決定」を選んでください。");
});

window.addEventListener("pagehide", function () {
  if (cameraStream) {
    cameraStream.getTracks().forEach(function (track) {
      track.stop();
    });
    cameraStream = null;
  }
});
