# Static Camera Prototype — Reference Mark

A small website made with plain HTML, CSS, and JavaScript. It has a title page and a camera page, uses the browser's MediaDevices API, and does not need Node.js or a backend. A captured photo is kept in the current page only; the site does not upload or save it.

## Project files

- index.html — title page and link to the camera page
- camera.html — camera preview, capture controls, and captured photo in the preview frame
- styles.css — responsive styling
- app.js — camera permission, preview, capture, and stop logic

## Publish with GitHub Pages

While the camera is running, a translucent gray guide covers the preview except for an inverted exclamation mark shape: a smaller circle above a smooth, elongated ellipse. The dimensions are unchanged: the circle is 120 units across; the ellipse is 140 units wide and about 350 units tall, with the same gap between them. On phones, the camera page fits in one viewport without page scrolling. The top row shows **タイトルに戻る** on the left and **顔を見つけよう！** on the right, while the preview takes the remaining space above the controls. After capture, the cut-out PNG is displayed in the same preview frame. Tap **撮り直し** to restart the camera, or **撮影完了** to return to the title page.

1. Sign in at [GitHub](https://github.com/) and create a new **public** repository, for example camera-prototype.
2. In the new repository, choose **Add file → Upload files**. Upload index.html, camera.html, styles.css, app.js, and this README.md directly into the repository's top level. Do not put them inside an extra folder.
3. Commit the uploaded files to the main branch.
4. Open the repository's **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**. Set the branch to main, choose /(root) as the folder, and save.
6. Wait for the Pages deployment to finish. The site address will look like https://YOUR-USERNAME.github.io/camera-prototype/. Open that address and confirm it begins with https://. If GitHub shows an **Enforce HTTPS** option under Pages, turn it on.

For a repository named YOUR-USERNAME.github.io, the address is https://YOUR-USERNAME.github.io/ instead. GitHub's Pages guide explains publishing from a branch and enabling HTTPS:

- [Configure a GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Secure a GitHub Pages site with HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)

## Test on a smartphone

1. Once the Pages deployment is live, send or open the published https://... address on your phone. You can open the title page or go straight to https://YOUR-USERNAME.github.io/camera-prototype/camera.html.
2. Use a current mobile browser such as Safari on iPhone or Chrome on Android. Do not open the files as local file:// pages; use the published HTTPS address.
3. On the title page, tap **Open camera**.
4. On the camera page, tap **カメラを起動する**. When the browser asks, allow camera access for this site.
5. Check that the live preview appears. Tap **写真を撮る** and confirm the captured image appears in the camera frame.
6. Tap **撮り直し** to restart the camera, or tap **撮影完了** to return to the title page. Leaving the camera page also stops the camera stream.

If permission was denied, allow camera access in the browser's site settings and reload the page. Camera access through getUserMedia() requires a secure context such as HTTPS; see [MDN's getUserMedia documentation](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
