const video = document.getElementById("cameraVideo");
const previewFrame = document.getElementById("previewFrame");
const cameraOverlay = document.getElementById("cameraOverlay");
const startButton = document.getElementById("startCameraButton");
const takePhotoButton = document.getElementById("takePhotoButton");
const statusMessage = document.getElementById("cameraStatus");
const capturedPhoto = document.getElementById("capturedPhoto");
const photoCanvas = document.getElementById("photoCanvas");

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
    return "Camera permission was denied. Allow camera access for this site in your browser settings, then try again.";
  }
  if (error && error.name === "NotFoundError") {
    return "No camera was found on this device.";
  }
  if (error && error.name === "NotReadableError") {
    return "The camera could not be opened. Close other apps that may be using it, then try again.";
  }
  return "The camera could not be started. Check your browser permissions and try again.";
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

function captureCutoutPhoto() {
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
  photoCanvas.width = fullWidth;
  photoCanvas.height = fullHeight;

  const context = photoCanvas.getContext("2d");
  context.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, fullWidth, fullHeight);

  maskCanvas.width = fullWidth;
  maskCanvas.height = fullHeight;
  drawExclamationCutout(maskCanvas.getContext("2d"), fullWidth, fullHeight, shape);

  context.globalCompositeOperation = "destination-in";
  context.drawImage(maskCanvas, 0, 0);
  context.globalCompositeOperation = "source-over";

  capturedPhoto.src = photoCanvas.toDataURL("image/png");
  capturedPhoto.hidden = false;
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    startButton.disabled = false;
    startButton.textContent = "カメラを起動する";
    showStatus("Camera access needs a secure HTTPS page and a supported browser.", "error");
    return false;
  }

  startButton.disabled = true;
  showStatus("Waiting for camera permission…");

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
    showStatus("Camera is ready. Tap Take photo when you are ready.");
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
    stopCamera("Camera stopped.");
    return;
  }

  await startCamera();
});

takePhotoButton.addEventListener("click", function () {
  if (hasCapturedPhoto) {
    window.location.href = "../complete.html"; /*完成画面へ移動*/
    return;
  }

  if (!cameraStream || !video.videoWidth || !video.videoHeight) {
    showStatus("Wait for the camera preview, then try again.", "error");
    return;
  }

  captureCutoutPhoto();
  cameraStream.getTracks().forEach(function (track) {
    track.stop();
  });
  cameraStream = null;
  video.srcObject = null;
  hasCapturedPhoto = true;
  previewFrame.classList.remove("is-live");
  previewFrame.classList.add("is-captured");
  startButton.textContent = "撮り直し";
  takePhotoButton.textContent = "撮影完了";
  takePhotoButton.disabled = false;
  showStatus("The photo is displayed in the camera frame. Retake it or finish.");
});

window.addEventListener("pagehide", function () {
  if (cameraStream) {
    cameraStream.getTracks().forEach(function (track) {
      track.stop();
    });
    cameraStream = null;
  }
});
