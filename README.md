# FOCAL — The Clarity Guardian

FOCAL (Focused Ocular Confusion Analysis & Learning) is a fintech hackathon checkout demo. It uses optional webcam gaze estimates to identify possible hesitation and explain the total, fees and terms. The goal is to help people understand a payment before they abandon checkout.

Payment, subscription, agent and email actions are simulations. No card details are requested. The rules measure gaze patterns. They cannot establish what someone is thinking or whether assistance improves conversion.

## Run locally

Use Node.js 24 and npm for the tested setup. Install once from the project root.

```sh
npm ci
npm start
```

Open [http://localhost:8080](http://localhost:8080) in a current desktop browser. `npm run dev` starts the same loopback server. No build step, account or API key is needed. Installation downloads dependencies. The page uses local Chart.js, WebGazer and MediaPipe assets. Use the supplied server so their paths resolve.

### Try checkout without a camera

1. Select **Continue Without Tracking**. Open **Fee Breakdown** and **Terms and Conditions**. Reading the terms leaves the agreement box unchecked.
2. Check the total. The $29.99 subscription, $2.50 processing fee and $2.70 tax add up to $35.19. Optionally apply `SAVE20` once. The demo takes 20% off the order, rounded to $7.04, giving $28.15.
3. Check the agreement box and select **Complete Payment**. The button locks after completion. **View Analytics** shows the elapsed time, **Completed** and zero gaze events for a session without tracking.

### Try tracking with a consenting tester

1. Select **Enable Eye Tracking**. Allow camera access. Look at each of nine dots before clicking it. Keep your face well lit and your head steady. A missing eye sample leaves the current point in place.
2. Once **Active**, review checkout normally. For a deliberate test, look at **Total** or the terms continuously. The expected transitions below assume the estimates stay inside that zone.
3. Click **Active** to pause. **Paused** resumes. Hiding the tab pauses an active session. Use **Recalibrate** after changing position or resizing the browser. **Turn camera off** releases the stream. **Inactive** reopens consent.
4. Open **View Analytics** to inspect the timeline, counts and zone table. Opening the dashboard pauses tracking. **Resume live heatmap** lets you see gaze positions update once per second. While the dashboard is open, samples affect the heatmap only. Close it to return to checkout.

## Detection and feedback

| Continuous visit | Expected response |
|---|---|
| 5 seconds | Highlight the zone and show a tooltip after 1 second |
| 10 seconds | Show a summary and expand the relevant fees or terms |
| 15 seconds | Offer support choices and a local FAQ in the chat panel |

The thresholds in [js/config.js](js/config.js) use milliseconds and viewport pixels. A third revisit after absences over 500 ms, or five recent jumps averaging at least 300 pixels within 2 seconds, can trigger mild help. Multiple signals or a return from A to B to A within 2 seconds can trigger moderate help sooner. Each escalation counts as one event and one intervention. Leaving the zone or losing valid samples for over 1.5 seconds ends a visit. Dwell totals sum intervals within visits. The chat offer stays available until dismissed or tracking stops or pauses.

The heatmap bins the latest 1,000 accepted positions relative to the viewport at sampling time. Scrolling changes what lies under each position. The table reports cumulative dwell, revisits and individual jumps of at least 300 pixels per destination zone. Completion time starts at page initialization and includes setup.

## Data and controls

- The camera document loads after consent. WebGazer trains on the calibration clicks. Cross-session storage, prediction dots and automatic mouse training are disabled.
- Pausing disables the video track and prediction loop but keeps the session ready to resume. Turning the camera off, cancelling, leaving the page or completing checkout releases the stream. Reload to clear in-memory analytics and start over.
- Voice help is opt-in. It uses an installed English voice marked local by the browser when available. The visual help works independently.
- [server.js](server.js) serves browser assets. There is no analytics upload endpoint. The checkout and support buttons make no payment or contact requests.

## Test

```sh
npm test
npx playwright install chromium
npm run test:browser
```

With a compatible existing Chromium executable, skip the browser download and run `CHROMIUM_PATH=/path/to/chromium npm run test:browser`. Playwright starts an isolated loopback server and uses synthetic camera input. It does not need access to your webcam.

The verified run used Node 24.18.0 and headless Chromium 158 on Linux. Five Node tests and eight browser tests passed. The detector reported exactly 16,000 ms of dwell at 1, 4 and 20 samples per second, with transitions at 5, 10 and 15 seconds. One browser test loaded the local MediaPipe model against a faceless stream. Another trained WebGazer's regression with nine synthetic eye patches. The timed intervention test injected deterministic predictions.

No consenting-person trial, physical webcam accuracy, abandonment rate, voice output or cross-browser performance was measured. See [FIXES.md](FIXES.md) for verification coverage and [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for recovery steps.

## Source map

- `index.html`, `styles/main.css` and `js/main.js` implement checkout, consent and the session controls.
- `camera.html`, `js/gaze-tracker.js` and `js/security.js` manage the camera, calibration and privacy settings.
- `js/zones.js` maps viewport positions to six checkout zones. `js/confusion-detector.js` tracks visits and emits transitions.
- `js/adaptive-ui.js` presents contextual assistance. `js/analytics.js` updates the heatmap, chart, timeline and zone table.

Future work includes consenting-user validation, multilingual assistance, mobile device testing, learned detection, intervention experiments and real payment or support integrations.

## Credits and license

Built for the Fintech Hackathon as “The Clarity Guardian”. FOCAL's first-party code is identified as MIT in the project manifest. Dependencies retain their own licenses, including WebGazer 3.5.3 (GPL-3.0-or-later). No third-party bundles are checked in.
