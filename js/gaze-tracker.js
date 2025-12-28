/**
 * ============================================================
 * Gaze Tracker Module
 * ------------------------------------------------------------
 * Responsibilities:
 * 1. Initialize WebGazer with FaceMesh
 * 2. Handle camera permissions robustly
 * 3. Perform fast 9-point calibration
 * 4. Convert RAW gaze → SCREEN gaze using a calibration model
 * 5. Smooth gaze AFTER mapping (critical fix)
 * 6. Provide stable gaze stream for downstream modules
 * ============================================================
 */

class GazeTracker {
    constructor() {
        /* ---------------- CORE STATE ---------------- */

        // Whether gaze tracking is currently active
        this.isTracking = false;

        // Whether calibration has been successfully completed
        this.isCalibrated = false;

        // Latest gaze point (screen coordinates)
        this.currentGaze = null;

        // Rolling buffer of recent gaze points
        this.gazeBuffer = [];

        // Buffer used for smoothing (EMA)
        this.smoothingBuffer = [];

        // Raw calibration samples collected during calibration
        this.customCalibrationData = [];

        // Computed calibration model (linear mapping)
        this.calibrationModel = null;

        // External callbacks
        this.gazeListener = null;
        this.calibrationCallback = null;
    }

    /* =========================================================
       CAMERA PERMISSION HANDLING
       ========================================================= */

    async requestCameraPermission() {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error('Camera API not supported');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 1280, height: 720 }
        });

        // Immediately release — WebGazer will recreate internally
        stream.getTracks().forEach(t => t.stop());
        return true;
    }

    /* =========================================================
       WAIT FOR WEBGAZER TO LOAD
       ========================================================= */

    async waitForWebGazer() {
        let attempts = 0;
        while (typeof webgazer === 'undefined' && attempts < 20) {
            await new Promise(r => setTimeout(r, 500));
            attempts++;
        }

        if (typeof webgazer === 'undefined') {
            throw new Error('WebGazer failed to load');
        }
    }

    /* =========================================================
       INITIALIZATION
       ========================================================= */

    async initialize() {
        try {
            await this.waitForWebGazer();
            await this.requestCameraPermission();

            /* ---------------- CONFIGURE WEBGAZER ---------------- */

            webgazer
                .setRegression('ridge')
                .setTracker('TFFacemesh')
                .setGazeListener((data, elapsedTime) => {
                    if (!data || data.x === null || data.y === null) return;
                    this.processGazeData(data, elapsedTime);
                })
                .begin();

            webgazer.showPredictionPoints(false);

            // Hide internal UI
            this.hideWebGazerUI();

            console.log('WebGazer initialized successfully');
            return true;
        } catch (err) {
            console.error('WebGazer init failed:', err);
            return false;
        }
    }

    /* =========================================================
       RAW → SCREEN MAPPING (CRITICAL FIX)
       ========================================================= */

    mapRawGazeToScreen(rawX, rawY) {
        if (!this.calibrationModel) {
            // Fallback (pre-calibration)
            return { x: rawX, y: rawY };
        }

        return {
            x: this.calibrationModel.x.a * rawX + this.calibrationModel.x.b,
            y: this.calibrationModel.y.a * rawY + this.calibrationModel.y.b
        };
    }

    /* =========================================================
       GAZE PROCESSING PIPELINE
       ========================================================= */

    processGazeData(data, elapsedTime) {
        if (!this.isTracking) return;

        /* ---------- OPTIONAL CONFIDENCE GATING ---------- */
        if (data.confidence !== undefined && data.confidence < 0.5) return;

        /* ---------- STEP 1: MAP RAW → SCREEN ---------- */
        const mapped = this.mapRawGazeToScreen(data.x, data.y);

        /* ---------- STEP 2: SMOOTH SCREEN COORDINATES ---------- */
        const smoothed = this.smoothGaze(mapped.x, mapped.y);

        const gazePoint = {
            x: smoothed.x,
            y: smoothed.y,
            timestamp: Date.now(),
            elapsedTime
        };

        /* ---------- STEP 3: BUFFER MANAGEMENT ---------- */
        this.gazeBuffer.push(gazePoint);
        if (this.gazeBuffer.length > FOCAL_CONFIG.gaze.bufferSize) {
            this.gazeBuffer.shift();
        }

        this.currentGaze = gazePoint;

        /* ---------- STEP 4: NOTIFY LISTENER ---------- */
        if (this.gazeListener) {
            this.gazeListener(gazePoint);
        }
    }

    /* =========================================================
       SMOOTHING (EMA)
       ========================================================= */

    smoothGaze(x, y) {
        const alpha = FOCAL_CONFIG.gaze.smoothingFactor;

        if (this.smoothingBuffer.length === 0) {
            this.smoothingBuffer.push({ x, y });
            return { x, y };
        }

        const last = this.smoothingBuffer[this.smoothingBuffer.length - 1];
        const smoothed = {
            x: last.x * (1 - alpha) + x * alpha,
            y: last.y * (1 - alpha) + y * alpha
        };

        this.smoothingBuffer.push(smoothed);
        if (this.smoothingBuffer.length > 10) {
            this.smoothingBuffer.shift();
        }

        return smoothed;
    }

    /* =========================================================
       CALIBRATION MODEL COMPUTATION
       ========================================================= */

    computeCalibrationModel() {
        if (this.customCalibrationData.length < 5) return;

        const fit = (x, y) => {
            const n = x.length;
            const mx = x.reduce((a, b) => a + b, 0) / n;
            const my = y.reduce((a, b) => a + b, 0) / n;

            let num = 0, den = 0;
            for (let i = 0; i < n; i++) {
                num += (x[i] - mx) * (y[i] - my);
                den += (x[i] - mx) ** 2;
            }

            return { a: num / den, b: my - (num / den) * mx };
        };

        this.calibrationModel = {
            x: fit(
                this.customCalibrationData.map(p => p.gazeX),
                this.customCalibrationData.map(p => p.screenX)
            ),
            y: fit(
                this.customCalibrationData.map(p => p.gazeY),
                this.customCalibrationData.map(p => p.screenY)
            )
        };

        console.log('Calibration model ready:', this.calibrationModel);
    }

    /* =========================================================
       CUSTOM 9-POINT CALIBRATION
       ========================================================= */

    async startCustomCalibration() {
        return new Promise(resolve => {
            const overlay = document.createElement('div');
            overlay.id = 'focalCalibrationOverlay';
            overlay.style.cssText = `
                position:fixed; inset:0; background:rgba(0,0,0,0.85);
                z-index:10000;
            `;
            document.body.appendChild(overlay);

            const dot = document.createElement('div');
            dot.style.cssText = `
                width:30px;height:30px;border-radius:50%;
                background:#ffc107; position:absolute;
                transform:translate(-50%,-50%);
                cursor:pointer;
            `;
            overlay.appendChild(dot);

            const points = [
                [0.1,0.1],[0.5,0.1],[0.9,0.1],
                [0.1,0.5],[0.5,0.5],[0.9,0.5],
                [0.1,0.9],[0.5,0.9],[0.9,0.9]
            ];

            let i = 0;

            const move = () => {
                if (i >= points.length) {
                    overlay.remove();
                    this.computeCalibrationModel();
                    this.isCalibrated = true;
                    resolve(true);
                    return;
                }
                dot.style.left = points[i][0] * window.innerWidth + 'px';
                dot.style.top  = points[i][1] * window.innerHeight + 'px';
            };

            dot.onclick = () => {
                if (this.currentGaze) {
                    this.customCalibrationData.push({
                        screenX: points[i][0] * window.innerWidth,
                        screenY: points[i][1] * window.innerHeight,
                        gazeX: this.currentGaze.x,
                        gazeY: this.currentGaze.y
                    });
                }
                i++;
                move();
            };

            move();
        });
    }

    /* =========================================================
       TRACKING CONTROL
       ========================================================= */

    startTracking() {
        if (!this.isCalibrated) return false;
        this.isTracking = true;
        return true;
    }

    stopTracking() {
        this.isTracking = false;
    }

    setGazeListener(cb) {
        this.gazeListener = cb;
    }

    getCurrentGaze() {
        return this.currentGaze;
    }

    /* =========================================================
       UI CLEANUP
       ========================================================= */

    hideWebGazerUI() {
        const style = document.createElement('style');
        style.textContent = `
            video, .webgazerGazeDot { display:none!important; }
        `;
        document.head.appendChild(style);
    }

    cleanup() {
        this.stopTracking();
        webgazer?.end();
    }
}

/* =============================================================
   GLOBAL INSTANCE
   ============================================================= */

const gazeTracker = new GazeTracker();
