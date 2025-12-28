# Troubleshooting FOCAL

## The page or model fails to load

Run `npm ci` in a fresh project copy and start `npm start`. Open [localhost on port 8080](http://localhost:8080). A file URL or a generic static server will miss the routes for WebGazer and the MediaPipe model. If the port is busy, stop the other local server or use its own terminal to shut it down.

Checkout works without tracking. A missing Chart.js bundle disables the line chart. Counts, the text timeline and heatmap remain available. For a camera setup failure, check the browser Network panel for local requests to `camera.html`, `webgazer.js` and `mediapipe/face_mesh/`.

## Permission denied or camera busy

Check the browser's camera permission for localhost and the operating system's camera settings. Close other camera applications. Click **Inactive** to reopen consent and try again. Setup times out after 30 seconds. Choose **Continue Without Tracking** to dismiss setup immediately.

## A calibration dot stays in place

Look directly at the dot, face the camera in even light and click again. No detected eyes means no training sample. After a recorded click, the dot waits for a prediction. Calibration times out after 60 seconds. Use **Cancel** or Escape to release the camera.

## Gaze is missing or inaccurate

Use **Recalibrate** in the privacy panel, especially after moving the camera, changing posture or resizing the window. A green status means tracking is enabled. It does not guarantee a usable prediction on every frame. Invalid and off-screen estimates are discarded. No red pointer or webcam preview is expected.

Opening analytics or switching tabs pauses tracking. Resume explicitly. In analytics, **Resume live heatmap** shows accepted positions without attributing them to checkout zones underneath the dashboard. If camera access is interrupted, check the notice and retry from **Inactive**.

## Help or speech is missing

Check that the gaze estimates stay within a single zone long enough. Leaving a zone clears pending tooltips. Long gaps also break a visit. Voice help requires an explicit opt-in and an English voice marked local by the browser. The agent and email buttons display examples only.

When reporting a problem, include the browser version, the on-screen message and the failing local asset name. Leave out camera images, gaze coordinates and personal information.
