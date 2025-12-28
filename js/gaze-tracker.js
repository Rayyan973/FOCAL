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

        // Whether calibration is currently in progress
        this.isCalibrating = false;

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
                });

            // begin() returns a promise
            await webgazer.begin();

            webgazer.showPredictionPoints(false);

            // Hide internal UI
            this.hideWebGazerUI();

            // Give WebGazer a moment to stabilize
            await new Promise(resolve => setTimeout(resolve, 500));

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
        // During calibration, we need to process raw data
        // Otherwise, only process when tracking is active
        if (!this.isTracking && !this.isCalibrating) return;

        /* ---------- OPTIONAL CONFIDENCE GATING ---------- */
        if (data.confidence !== undefined && data.confidence < 0.5) return;

        // Store raw gaze data (needed for calibration)
        const rawGazePoint = {
            x: data.x,
            y: data.y,
            timestamp: Date.now(),
            elapsedTime
        };

        // During calibration, use raw data directly
        if (this.isCalibrating) {
            this.currentGaze = rawGazePoint;
            return;
        }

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
        return new Promise((resolve, reject) => {
            // Clear previous calibration data
            this.customCalibrationData = [];
            this.isCalibrating = true; // Mark calibration in progress
            this.isTracking = true; // Enable tracking during calibration
            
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
                box-shadow: 0 0 20px rgba(255,193,7,0.8);
                transition: all 0.3s ease;
            `;
            overlay.appendChild(dot);

            const instruction = document.createElement('div');
            instruction.style.cssText = `
                position:fixed;
                top: 20%;
                left: 50%;
                transform: translateX(-50%);
                color: white;
                font-size: 18px;
                text-align: center;
                z-index: 10001;
            `;
            instruction.textContent = 'Look at each dot and click when you\'re focused on it';
            overlay.appendChild(instruction);

            const points = [
                [0.1,0.1],[0.5,0.1],[0.9,0.1],
                [0.1,0.5],[0.5,0.5],[0.9,0.5],
                [0.1,0.9],[0.5,0.9],[0.9,0.9]
            ];

            let i = 0;
            let gazeSamples = [];
            const sampleInterval = 100; // Collect samples every 100ms
            let sampleTimer = null;

            const startSampling = () => {
                gazeSamples = [];
                sampleTimer = setInterval(() => {
                    if (this.currentGaze) {
                        gazeSamples.push({ x: this.currentGaze.x, y: this.currentGaze.y });
                    }
                }, sampleInterval);
            };

            const stopSampling = () => {
                if (sampleTimer) {
                    clearInterval(sampleTimer);
                    sampleTimer = null;
                }
            };

            const calculateAverage = (samples) => {
                if (samples.length === 0) return null;
                const sumX = samples.reduce((sum, s) => sum + s.x, 0);
                const sumY = samples.reduce((sum, s) => sum + s.y, 0);
                return {
                    x: sumX / samples.length,
                    y: sumY / samples.length
                };
            };

            const move = () => {
                if (i >= points.length) {
                    stopSampling();
                    overlay.remove();
                    this.isCalibrating = false;
                    this.computeCalibrationModel();
                    this.isCalibrated = true;
                    this.isTracking = false; // Reset tracking state, will be enabled by startTracking()
                    resolve(true);
                    return;
                }
                
                const screenX = points[i][0] * window.innerWidth;
                const screenY = points[i][1] * window.innerHeight;
                
                dot.style.left = screenX + 'px';
                dot.style.top = screenY + 'px';
                
                instruction.textContent = `Point ${i + 1} of ${points.length}: Look at the dot and click`;
                
                // Wait a moment for user to look at the dot
                setTimeout(() => {
                    startSampling();
                }, 500);
            };

            dot.onclick = () => {
                stopSampling();
                
                const avgGaze = calculateAverage(gazeSamples);
                const screenX = points[i][0] * window.innerWidth;
                const screenY = points[i][1] * window.innerHeight;
                
                if (avgGaze) {
                    this.customCalibrationData.push({
                        screenX: screenX,
                        screenY: screenY,
                        gazeX: avgGaze.x,
                        gazeY: avgGaze.y
                    });
                } else if (this.currentGaze) {
                    // Fallback to current gaze if no samples collected
                    this.customCalibrationData.push({
                        screenX: screenX,
                        screenY: screenY,
                        gazeX: this.currentGaze.x,
                        gazeY: this.currentGaze.y
                    });
                }
                
                i++;
                setTimeout(move, 200);
            };

            move();
        });
    }

    /* =========================================================
       CALIBRATION WRAPPER
       ========================================================= */

    async startCalibration(callback) {
        try {
            // Use WebGazer's built-in calibration for better accuracy
            await webgazer.clearData();
            
            // Start the custom calibration flow
            await this.startCustomCalibration();
            
            // Mark as calibrated
            this.isCalibrated = true;
            
            if (callback) {
                callback(true, null);
            }
        } catch (error) {
            console.error('Calibration failed:', error);
            if (callback) {
                callback(false, error.message || 'Calibration failed. Please try again.');
            }
        }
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

    pauseTracking() {
        this.isTracking = false;
    }

    resumeTracking() {
        if (this.isCalibrated) {
            this.isTracking = true;
        }
    }

    setGazeListener(cb) {
        this.gazeListener = cb;
    }

    getCurrentGaze() {
        return this.currentGaze;
    }

    /**
     * Calculate distance between two gaze points
     * Used by confusion detector for saccade analysis
     */
    calculateDistance(point1, point2) {
        if (!point1 || !point2) return 0;
        const dx = point1.x - point2.x;
        const dy = point1.y - point2.y;
        return Math.sqrt(dx * dx + dy * dy);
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
