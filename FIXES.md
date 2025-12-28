# Checkout and gaze tracking fixes

The original camera notes described a separate permission probe and a check for the red prediction dot. A hidden dot does not establish gaze quality. The current flow uses one camera request through WebGazer after consent and checks the resulting video track.

| Area | Previous behavior | Current check |
|---|---|---|
| Camera and privacy | Pausing only gated callbacks. Cancellation could leave a stream alive. | The browser suite checks denial, missing assets, cancellation, track release, tab hiding, disconnection and retry. |
| Calibration | Timers could sample stale predictions and empty clicks could finish calibration. | Each dot requires a recorded WebGazer training sample and a subsequent finite prediction. Flat predictions and timeouts fail. |
| Dwell | Four seconds of one-second samples counted as ten seconds. | Three sampling rates give the same elapsed dwell. Out-of-zone gaps are excluded. |
| Zone changes | The previous zone was overwritten before the switching check. Scrolling mixed coordinate systems. | Tests distinguish a single transition from a quick return and check scrolled, expanded sections. |
| Help | Inline styles kept terms and fees hidden. Sustained help never opened the chat panel. | The browser test observes the tooltip, fee details, summary, support FAQ and three recorded transitions. |
| Checkout | The terms link, promo feedback and security panel were disconnected from checkout state. | Tests cover terms gating, invalid and valid discounts, opt-out completion and camera controls. |

Run `npm test` and `npm run test:browser` after [setup](README.md#test). The tests use a fake video stream, generated eye patches and scripted gaze predictions for different parts of the pipeline.

## Still to verify with a consenting tester

- Confirm physical camera permission, indicator behavior, cancellation and release.
- After calibration, compare observed gaze across all six zones with the intended targets. Hold the pointer still and move only the eyes.
- Compare ordinary checkout with deliberate pauses. Record false triggers, missed triggers and whether help is useful.
- Try the local voice option on a machine with an installed English voice.

These checks are needed before claiming real-world accuracy or improved checkout completion.
