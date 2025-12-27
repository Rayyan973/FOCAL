/**
 * Gaze Tracker Module
 * Handles WebGazeJS integration, calibration, and gaze streaming
 */

class GazeTracker {
    constructor() {
        this.isTracking = false;
        this.isCalibrated = false;
        this.gazeBuffer = [];
        this.currentGaze = null;
        this.calibrationCallback = null;
        this.gazeListener = null;
        this.smoothingBuffer = [];
    }

    /**
     * Request camera permissions first
     */
    async requestCameraPermission() {
        try {
            // Check if getUserMedia is available
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('getUserMedia is not supported in this browser');
            }

            console.log('Requesting camera access...');
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    facingMode: 'user',
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                } 
            });
            
            console.log('Camera stream obtained:', {
                active: stream.active,
                tracks: stream.getVideoTracks().length
            });
            
            // Stop the stream immediately - WebGazer will create its own
            stream.getTracks().forEach(track => {
                track.stop();
                console.log('Stopped track:', track.label);
            });
            
            console.log('Camera permission granted and stream released');
            return true;
        } catch (error) {
            console.error('Camera permission error:', error);
            let errorMessage = 'Camera access denied';
            
            if (error.name === 'NotAllowedError') {
                errorMessage = 'Camera permission denied. Please allow camera access in your browser settings.';
            } else if (error.name === 'NotFoundError') {
                errorMessage = 'No camera found. Please connect a webcam.';
            } else if (error.name === 'NotReadableError') {
                errorMessage = 'Camera is being used by another application. Please close other apps using the camera.';
            } else {
                errorMessage = `Camera error: ${error.message}`;
            }
            
            throw new Error(errorMessage);
        }
    }

    /**
     * Wait for WebGazer to be ready
     */
    async waitForWebGazer() {
        let attempts = 0;
        const maxAttempts = 20; // 10 seconds max
        
        while (typeof webgazer === 'undefined' && attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 500));
            attempts++;
        }
        
        if (typeof webgazer === 'undefined') {
            throw new Error('WebGazer library failed to load. Please check your internet connection and refresh the page.');
        }
        
        // Additional check - WebGazer should have a begin method
        if (typeof webgazer.begin !== 'function') {
            throw new Error('WebGazer library is not fully loaded. Please refresh the page.');
        }
        
        console.log('WebGazer library is ready');
    }

    /**
     * Initialize WebGazer
     */
    async initialize() {
        try {
            // Wait for WebGazer to be loaded
            console.log('Waiting for WebGazer library to load...');
            await this.waitForWebGazer();

            console.log('Step 1: Requesting camera permission...');
            // First, request camera permission
            const hasPermission = await this.requestCameraPermission();
            if (!hasPermission) {
                throw new Error('Camera permission not granted');
            }

            console.log('Step 2: Waiting for permissions to settle...');
            // Wait a bit for permissions to settle
            await new Promise(resolve => setTimeout(resolve, 1000));

            console.log('Step 3: Configuring WebGazer...');
            // Configure WebGazer step by step (more robust)
            try {
                webgazer.setRegression('ridge');
                console.log('  - Regression set to ridge');
            } catch (e) {
                console.warn('  - Failed to set regression:', e);
            }

            try {
                webgazer.setTracker('TFFacemesh');
                console.log('  - Tracker set to TFFacemesh');
            } catch (e) {
                console.warn('  - Failed to set tracker:', e);
                // Try alternative tracker
                try {
                    webgazer.setTracker('clmtrackr');
                    console.log('  - Tracker set to clmtrackr (fallback)');
                } catch (e2) {
                    console.warn('  - Failed to set fallback tracker:', e2);
                }
            }

            try {
                webgazer.setGazeListener((data, elapsedTime) => {
                    if (data && data.x !== null && data.y !== null) {
                        this.processGazeData(data, elapsedTime);
                    }
                });
                console.log('  - Gaze listener set');
            } catch (e) {
                console.warn('  - Failed to set gaze listener:', e);
            }

            console.log('Step 4: Starting WebGazer...');
            // Begin WebGazer - this is the critical step
            try {
                webgazer.begin();
                console.log('  - WebGazer.begin() called');
            } catch (e) {
                console.error('  - WebGazer.begin() failed:', e);
                throw new Error(`WebGazer initialization failed: ${e.message}`);
            }

            try {
                webgazer.showPredictionPoints(false);
                console.log('  - Prediction points hidden');
            } catch (e) {
                console.warn('  - Failed to hide prediction points:', e);
            }

            console.log('Step 5: Waiting for WebGazer to initialize...');
            // Wait for WebGazer to fully initialize and create video element
            let videoFound = false;
            for (let i = 0; i < 10; i++) {
                await new Promise(resolve => setTimeout(resolve, 500));
                const video = document.querySelector('video');
                if (video) {
                    console.log('  - Video element found');
                    videoFound = true;
                    
                    // Check if video stream is active
                    if (video.readyState >= 2) {
                        console.log('  - Video stream is active');
                    } else {
                        console.warn('  - Video element found but stream not ready yet');
                    }
                    break;
                }
            }

            if (!videoFound) {
                console.warn('Video element not found after 5 seconds');
                // Don't fail completely - WebGazer might still work
            }

            // Hide WebGazer's UI elements
            this.hideWebGazerUI();

            console.log('WebGazer initialization complete!');
            return true;
        } catch (error) {
            console.error('Failed to initialize WebGazer:', error);
            console.error('Error details:', {
                message: error.message,
                stack: error.stack,
                name: error.name
            });
            return false;
        }
    }

    /**
     * Process raw gaze data with smoothing
     */
    processGazeData(data, elapsedTime) {
        if (!this.isTracking) return;

        // Apply smoothing
        const smoothed = this.smoothGaze(data.x, data.y);
        
        const gazePoint = {
            x: smoothed.x,
            y: smoothed.y,
            timestamp: Date.now(),
            elapsedTime: elapsedTime,
            confidence: data.x !== null && data.y !== null ? 1 : 0
        };

        // Add to buffer (rolling window)
        this.gazeBuffer.push(gazePoint);
        if (this.gazeBuffer.length > FOCAL_CONFIG.gaze.bufferSize) {
            this.gazeBuffer.shift();
        }

        this.currentGaze = gazePoint;

        // Notify listener
        if (this.gazeListener) {
            this.gazeListener(gazePoint);
        }
    }

    /**
     * Smooth gaze coordinates using exponential moving average
     */
    smoothGaze(x, y) {
        const factor = FOCAL_CONFIG.gaze.smoothingFactor;
        
        if (this.smoothingBuffer.length === 0) {
            this.smoothingBuffer.push({ x, y });
            return { x, y };
        }

        const last = this.smoothingBuffer[this.smoothingBuffer.length - 1];
        const smoothed = {
            x: last.x * (1 - factor) + x * factor,
            y: last.y * (1 - factor) + y * factor
        };

        this.smoothingBuffer.push(smoothed);
        if (this.smoothingBuffer.length > 10) {
            this.smoothingBuffer.shift();
        }

        return smoothed;
    }

    /**
     * Start custom calibration routine (if WebGazer doesn't have calibrate method)
     */
    async startCustomCalibration() {
        return new Promise((resolve) => {
            // Create calibration overlay
            const overlay = document.createElement('div');
            overlay.id = 'focalCalibrationOverlay';
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.8);
                z-index: 10002;
                display: flex;
                align-items: center;
                justify-content: center;
            `;
            
            const container = document.createElement('div');
            container.style.cssText = `
                text-align: center;
                color: white;
            `;
            
            const title = document.createElement('h2');
            title.textContent = 'Calibration';
            title.style.cssText = 'color: white; margin-bottom: 20px;';
            
            const instruction = document.createElement('p');
            instruction.id = 'calibrationInstruction';
            instruction.textContent = 'Look at the dot and click when ready';
            instruction.style.cssText = 'color: white; font-size: 18px; margin-bottom: 30px;';
            
            const dot = document.createElement('div');
            dot.id = 'calibrationDot';
            dot.style.cssText = `
                width: 30px;
                height: 30px;
                background: #ffc107;
                border-radius: 50%;
                margin: 0 auto;
                cursor: pointer;
                box-shadow: 0 0 20px rgba(255, 193, 7, 0.8);
                animation: pulse 1s infinite;
            `;
            
            // Add pulse animation
            const style = document.createElement('style');
            style.textContent = `
                @keyframes pulse {
                    0%, 100% { transform: scale(1); opacity: 1; }
                    50% { transform: scale(1.2); opacity: 0.8; }
                }
            `;
            document.head.appendChild(style);
            
            container.appendChild(title);
            container.appendChild(instruction);
            container.appendChild(dot);
            overlay.appendChild(container);
            document.body.appendChild(overlay);
            
            // Calibration points (9-point grid)
            const points = [
                { x: 0.1, y: 0.1 },   // Top-left
                { x: 0.5, y: 0.1 },   // Top-center
                { x: 0.9, y: 0.1 },   // Top-right
                { x: 0.1, y: 0.5 },   // Middle-left
                { x: 0.5, y: 0.5 },   // Center
                { x: 0.9, y: 0.5 },   // Middle-right
                { x: 0.1, y: 0.9 },   // Bottom-left
                { x: 0.5, y: 0.9 },   // Bottom-center
                { x: 0.9, y: 0.9 }    // Bottom-right
            ];
            
            let currentPoint = 0;
            const calibrationData = [];
            
            const moveToNextPoint = () => {
                if (currentPoint >= points.length) {
                    // Calibration complete
                    overlay.remove();
                    style.remove();
                    console.log('Custom calibration complete');
                    resolve(true);
                    return;
                }
                
                const point = points[currentPoint];
                dot.style.position = 'absolute';
                dot.style.left = `${point.x * 100}%`;
                dot.style.top = `${point.y * 100}%`;
                dot.style.transform = 'translate(-50%, -50%)';
                
                instruction.textContent = `Point ${currentPoint + 1} of ${points.length}: Look at the dot and click`;
            };
            
            dot.addEventListener('click', async () => {
                // Record calibration point
                const rect = dot.getBoundingClientRect();
                const centerX = rect.left + rect.width / 2;
                const centerY = rect.top + rect.height / 2;
                
                // Get current gaze prediction from WebGazer
                const gazePoint = this.currentGaze || { x: centerX, y: centerY };
                
                calibrationData.push({
                    screenX: centerX,
                    screenY: centerY,
                    gazeX: gazePoint.x,
                    gazeY: gazePoint.y,
                    timestamp: Date.now()
                });
                
                // Try to feed calibration data to WebGazer if it supports it
                if (typeof webgazer.addCalibrationPoint === 'function') {
                    try {
                        webgazer.addCalibrationPoint(centerX, centerY, gazePoint.x, gazePoint.y);
                    } catch (e) {
                        console.warn('Could not add calibration point to WebGazer:', e);
                    }
                }
                
                currentPoint++;
                
                if (currentPoint >= points.length) {
                    // All points collected
                    overlay.remove();
                    style.remove();
                    console.log('Custom calibration complete with', calibrationData.length, 'points');
                    
                    // Store calibration data
                    this.customCalibrationData = calibrationData;
                    
                    // Mark as calibrated
                    this.isCalibrated = true;
                    
                    // Call the callback if it exists
                    if (this.calibrationCallback) {
                        this.calibrationCallback(true);
                    }
                    
                    resolve(true);
                } else {
                    moveToNextPoint();
                }
            });
            
            // Start with first point
            moveToNextPoint();
        });
    }

    /**
     * Start calibration process
     */
    async startCalibration(callback) {
        this.calibrationCallback = callback;
        
        try {
            // Verify camera is being used (not mouse tracking)
            if (!this.isUsingCamera()) {
                // Wait a bit more for video to initialize
                await new Promise(resolve => setTimeout(resolve, 2000));
                
                if (!this.isUsingCamera()) {
                    throw new Error('Camera not active. WebGazer may be using mouse tracking. Please:\n1. Refresh the page\n2. Grant camera permissions when prompted\n3. Ensure your webcam is not being used by another app');
                }
            }

            // Clear previous calibration data if possible
            // Note: clearCalibration() might not exist in all WebGazer versions
            try {
                if (typeof webgazer.clearCalibration === 'function') {
                    webgazer.clearCalibration();
                    console.log('Previous calibration cleared');
                } else {
                    // Alternative: clear using localForage if available
                    if (typeof localforage !== 'undefined') {
                        await localforage.removeItem('webgazer_calibration');
                        console.log('Calibration data cleared via localForage');
                    } else {
                        console.log('Skipping calibration clear (method not available)');
                    }
                }
            } catch (e) {
                console.warn('Could not clear previous calibration:', e);
                // Continue anyway - new calibration will overwrite
            }
            
            // Wait a moment before starting calibration
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Start calibration with 9 points
            // WebGazer API might vary - try different methods
            console.log('Starting WebGazer calibration...');
            console.log('Available WebGazer methods:', Object.keys(webgazer).filter(k => typeof webgazer[k] === 'function'));
            
            let calibrationStarted = false;
            
            // Try different calibration methods
            if (typeof webgazer.calibrate === 'function') {
                try {
                    webgazer.calibrate();
                    calibrationStarted = true;
                    console.log('Calibration started using webgazer.calibrate()');
                } catch (e) {
                    console.warn('webgazer.calibrate() failed:', e);
                }
            } else if (typeof webgazer.startCalibration === 'function') {
                try {
                    webgazer.startCalibration();
                    calibrationStarted = true;
                    console.log('Calibration started using webgazer.startCalibration()');
                } catch (e) {
                    console.warn('webgazer.startCalibration() failed:', e);
                }
            } else {
                // WebGazer might use self-calibration - we'll use custom calibration
                console.log('WebGazer uses self-calibration. Starting custom calibration routine...');
                calibrationStarted = await this.startCustomCalibration();
            }
            
            // If custom calibration was used, it handles completion internally
            // Only monitor if WebGazer's built-in calibration was started
            if (!calibrationStarted) {
                // Custom calibration should have completed, but if we get here,
                // it means WebGazer might use self-calibration
                console.log('Using WebGazer self-calibration - it will learn as you interact');
                // Allow self-calibration to proceed
                this.isCalibrated = true;
                if (this.calibrationCallback) {
                    this.calibrationCallback(true, 'Using self-calibration mode');
                }
                return;
            }
            
            console.log('Calibration process started - monitoring progress...');
            
            // Monitor calibration progress (only if WebGazer's built-in calibration was used)
            // WebGazer shows 9 calibration points, user clicks on each
            // We'll poll for calibration data to detect completion
            let attempts = 0;
            const maxAttempts = 90; // 90 seconds max (1 second intervals)
            
            const checkCalibration = setInterval(() => {
                attempts++;
                
                try {
                    // Check if calibration data exists
                    let calibrationData = null;
                    
                    // Try different methods to get calibration data
                    if (typeof webgazer.getCalibrationData === 'function') {
                        calibrationData = webgazer.getCalibrationData();
                    } else if (typeof webgazer.getStoredPoints === 'function') {
                        calibrationData = webgazer.getStoredPoints();
                    } else if (webgazer.params && webgazer.params.calibrationData) {
                        calibrationData = webgazer.params.calibrationData;
                    }
                    
                    if (calibrationData && calibrationData.length >= 9) {
                        // Calibration complete
                        clearInterval(checkCalibration);
                        this.isCalibrated = true;
                        console.log(`Calibration completed successfully with ${calibrationData.length} points`);
                        
                        if (this.calibrationCallback) {
                            this.calibrationCallback(true);
                        }
                    } else if (attempts >= maxAttempts) {
                        // Timeout - but WebGazer might still work with self-calibration
                        clearInterval(checkCalibration);
                        console.warn('Calibration monitoring timed out, but WebGazer may still work with self-calibration');
                        this.isCalibrated = true; // Allow it to proceed with self-calibration
                        if (this.calibrationCallback) {
                            this.calibrationCallback(true, 'Calibration timed out, but self-calibration will continue');
                        }
                    } else {
                        // Still in progress
                        if (attempts % 10 === 0) {
                            console.log(`Calibration in progress... (${attempts}s elapsed, ${calibrationData ? calibrationData.length : 0} points collected)`);
                        }
                    }
                } catch (e) {
                    console.error('Error checking calibration status:', e);
                    // Continue polling
                }
            }, 1000);
            
        } catch (error) {
            console.error('Calibration failed:', error);
            this.isCalibrated = false;
            if (this.calibrationCallback) {
                this.calibrationCallback(false, error.message || 'Calibration failed');
            }
        }
    }

    /**
     * Start gaze tracking
     */
    startTracking() {
        if (!this.isCalibrated) {
            console.warn('Not calibrated yet');
            return false;
        }

        this.isTracking = true;
        console.log('Gaze tracking started');
        return true;
    }

    /**
     * Stop gaze tracking
     */
    stopTracking() {
        this.isTracking = false;
        console.log('Gaze tracking stopped');
    }

    /**
     * Pause tracking (temporary stop)
     */
    pauseTracking() {
        this.isTracking = false;
    }

    /**
     * Resume tracking
     */
    resumeTracking() {
        if (this.isCalibrated) {
            this.isTracking = true;
        }
    }

    /**
     * Set gaze listener callback
     */
    setGazeListener(callback) {
        this.gazeListener = callback;
    }

    /**
     * Get current gaze point
     */
    getCurrentGaze() {
        return this.currentGaze;
    }

    /**
     * Get gaze buffer (recent gaze points)
     */
    getGazeBuffer() {
        return this.gazeBuffer;
    }

    /**
     * Clear gaze buffer
     */
    clearBuffer() {
        this.gazeBuffer = [];
        this.smoothingBuffer = [];
    }

    /**
     * Calculate distance between two gaze points
     */
    calculateDistance(point1, point2) {
        if (!point1 || !point2) return 0;
        const dx = point2.x - point1.x;
        const dy = point2.y - point1.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    /**
     * Hide WebGazer UI elements (video, prediction points)
     */
    hideWebGazerUI() {
        // Hide video element
        const video = document.querySelector('video');
        if (video) {
            video.style.display = 'none';
            video.style.visibility = 'hidden';
            video.style.position = 'fixed';
            video.style.top = '-9999px';
        }

        // Hide prediction points (red dots)
        const style = document.createElement('style');
        style.textContent = `
            .webgazerGazeDot,
            .webgazerVideoContainer,
            video#webgazerVideoContainer {
                display: none !important;
                visibility: hidden !important;
                opacity: 0 !important;
            }
        `;
        document.head.appendChild(style);
    }

    /**
     * Check if WebGazer is using camera (not mouse)
     */
    isUsingCamera() {
        const video = document.querySelector('video');
        if (!video) return false;
        
        // Check if video stream is active
        const stream = video.srcObject;
        if (stream && stream.active) {
            const tracks = stream.getVideoTracks();
            return tracks.length > 0 && tracks[0].readyState === 'live';
        }
        return false;
    }

    /**
     * Cleanup and stop WebGazer
     */
    cleanup() {
        this.stopTracking();
        if (typeof webgazer !== 'undefined') {
            webgazer.end();
        }
    }
}

// Initialize global gaze tracker
const gazeTracker = new GazeTracker();

