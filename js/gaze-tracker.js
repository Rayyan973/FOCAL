class GazeTracker {
    constructor() {
        this.gazeListener = null;
        this.frame = null;
        this.camera = null;
        this.isTracking = false;
        this.isCalibrated = false;
        this.isCalibrating = false;
        this.currentGaze = null;
        this.gazeBuffer = [];
        this.customCalibrationData = [];
        this.calibrationModel = null;
    }

    waitForWebGazer() {
        //a fresh document keeps training clicks and camera resources in one session
        const frame = document.createElement('iframe');
        frame.className = 'camera-frame';
        frame.tabIndex = -1;
        frame.title = 'Eye tracking';
        frame.src = 'camera.html';
        this.frame = frame;

        return new Promise((resolve, reject) => {
            frame.onload = () => {
                const camera = frame.contentWindow?.webgazer;
                if(camera) resolve(camera);
                else reject(new Error('WebGazer unavailable. Check the local installation.'));
            };
            document.body.appendChild(frame);
        });
    }

    async requestCameraPermission() {
        if(!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access unavailable.');
        await this.camera.begin();
    }

    async initialize() {
        const camera = await this.waitForWebGazer();
        if(!this.frame || this.frame.contentWindow.webgazer !== camera) return false;

        this.camera = camera;
        camera.saveDataAcrossSessions(false);
        camera.setRegression('ridge');
        camera.setTracker('TFFacemesh');
        this.hideWebGazerUI();
        camera.setGazeListener((data, elapsed) => {
            if(camera === this.camera) this.processGazeData(data, elapsed);
        });

        await this.requestCameraPermission();
        if(camera !== this.camera) return false;
        camera.removeMouseEventListeners();

        const video = this.frame.contentDocument.querySelector('video');
        this.track = video?.srcObject?.getVideoTracks()[0];
        if(!this.track || this.track.readyState !== 'live') throw new Error('Camera unavailable.');
        this.track.onended = () => this.onFailure?.('Camera disconnected.');
        return true;
    }

    hideWebGazerUI() {
        this.camera.showPredictionPoints(false);
        this.camera.showVideoPreview(false);
    }

    mapRawGazeToScreen(x, y) {
        const model = this.calibrationModel;
        if(!model) return {x, y};
        return {x: model.x.a*x + model.x.b, y: model.y.a*y + model.y.b};
    }

    //only fit a separate mapping for callers supplying raw coordinates
    computeCalibrationModel() {
        this.calibrationModel = null;
        const samples = this.customCalibrationData;
        if(samples.length < 5) return false;

        function fit(input, output) {
            let mx = 0, my = 0;
            for(const sample of samples) {
                mx += sample[input];
                my += sample[output];
            }
            mx /= samples.length;
            my /= samples.length;

            let num = 0, den = 0;
            for(const sample of samples) {
                num += (sample[input]-mx)*(sample[output]-my);
                den += (sample[input]-mx)**2;
            }

            const a = num/den, b = my-a*mx;
            if(!Number.isFinite(a) || !Number.isFinite(b) || a === 0) return null;
            return {a, b};
        }

        const x = fit('gazeX', 'screenX'), y = fit('gazeY', 'screenY');
        if(!x || !y) return false;
        this.calibrationModel = {x, y};
        return true;
    }

    smoothGaze(x, y) {
        const last = this.currentGaze;
        const alpha = FOCAL_CONFIG.gaze.smoothingFactor;
        if(!last || Date.now()-last.timestamp > FOCAL_CONFIG.gaze.maxGap) return {x, y};

        return {
            x: last.x*(1-alpha) + x*alpha,
            y: last.y*(1-alpha) + y*alpha
        };
    }

    processGazeData(data, elapsedTime) {
        if(!this.isTracking && !this.isCalibrating) return;
        if(!FOCAL_CONFIG.privacy.eyeTrackingEnabled) {
            this.onFailure?.('Tracking has been disabled.');
            return;
        }
        if(!data) return;

        const {x, y, confidence} = data;
        const config = FOCAL_CONFIG.gaze;
        if(!Number.isFinite(x) || !Number.isFinite(y)) return;
        if(confidence !== undefined && (!Number.isFinite(confidence) ||
            confidence < config.minConfidence || confidence > 1)) return;

        if(this.isCalibrating) {
            this.onPrediction?.(x, y);
            return;
        }

        const mapped = this.mapRawGazeToScreen(x, y);
        if(mapped.x < 0 || mapped.x >= innerWidth || mapped.y < 0 || mapped.y >= innerHeight) return;
        const point = {...this.smoothGaze(mapped.x, mapped.y), timestamp: Date.now(), elapsedTime};
        this.currentGaze = point;
        this.gazeBuffer.push(point);
        if(this.gazeBuffer.length > config.bufferSize) this.gazeBuffer.shift();
        this.gazeListener?.(point);
    }

    async startCustomCalibration() {
        const overlay = document.getElementById('focalCalibrationOverlay');
        const dot = document.getElementById('calibrationDot');
        const instruction = document.getElementById('instructions');
        const camera = this.camera;
        const samples = [];
        this.isCalibrating = true;
        this.isCalibrated = false;
        overlay.showModal();

        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                finish('Calibration timed out. Check lighting and try again.');
            }, FOCAL_CONFIG.gaze.calibrationTimeout);

            const finish = message => {
                clearTimeout(timeout);
                this.cancelCalibration = null;
                this.onPrediction = null;
                this.isCalibrating = false;
                dot.onclick = null;
                overlay.close();
                if(message) reject(new Error(message));
                else resolve(true);
            };
            this.cancelCalibration = () => finish('Calibration cancelled.');

            const move = () => {
                const i = samples.length;
                dot.style.left = 10 + (i%3)*40 + '%';
                dot.style.top = 10 + Math.floor(i/3)*40 + '%';
                instruction.textContent = 'Point ' + (i+1) + ' of 9. Look at the dot and click.';
                dot.disabled = false;
            };

            dot.onclick = () => {
                const rect = dot.getBoundingClientRect();
                const x = rect.left + rect.width/2, y = rect.top + rect.height/2;
                try {
                    //WebGazer needs one labelled eye sample before it can predict
                    const regression = camera.getRegression()[0];
                    const count = regression.getData().length;
                    camera.recordScreenPosition(x, y, 'click');
                    if(regression.getData().length <= count) {
                        instruction.textContent = 'No eyes detected. Face the camera and click again.';
                        return;
                    }
                } catch {
                    finish('Could not record the calibration point.');
                    return;
                }

                dot.disabled = true;
                instruction.textContent = 'Keep looking at the dot…';
                this.onPrediction = (x, y) => {
                    this.onPrediction = null;
                    samples.push({x, y});
                    if(samples.length < 9) {
                        move();
                        return;
                    }

                    const xs = samples.map(p => p.x), ys = samples.map(p => p.y);
                    if(Math.max(...xs)-Math.min(...xs) < 1 || Math.max(...ys)-Math.min(...ys) < 1) {
                        finish('Gaze predictions did not move. Try again.');
                        return;
                    }
                    this.isCalibrated = true;
                    finish();
                };
            };
            move();
        });
    }

    async startCalibration(callback) {
        try {
            await this.startCustomCalibration();
        } catch(err) {
            if(!callback) throw err;
            callback(false, err.message);
            return false;
        }
        callback?.(true, null);
        return true;
    }

    startTracking() {
        if(!this.isCalibrated || !FOCAL_CONFIG.privacy.eyeTrackingEnabled) return false;
        this.isTracking = true;
        return true;
    }

    stopTracking() {
        this.isTracking = false;
        this.currentGaze = null;
        this.gazeBuffer = [];
    }

    pauseTracking() {
        this.stopTracking();
        this.camera?.pause();
        if(this.track) this.track.enabled = false;
    }

    async resumeTracking() {
        if(!this.track || this.track.readyState !== 'live' || !this.startTracking()) return false;
        this.track.enabled = true;
        await this.camera.resume();
        return this.isTracking;
    }

    setGazeListener(cb) {
        this.gazeListener = cb;
    }

    getCurrentGaze() {
        return this.currentGaze;
    }

    calculateDistance(p, q) {
        if(!p || !q) return 0;
        return Math.hypot(p.x-q.x, p.y-q.y);
    }

    cleanup() {
        this.cancelCalibration?.();
        this.stopTracking();
        this.isCalibrated = false;
        this.calibrationModel = null;
        this.customCalibrationData = [];
        if(this.track) {
            this.track.onended = null;
            this.track.stop();
        }
        const video = this.frame?.contentDocument?.querySelector('video');
        for(const track of video?.srcObject?.getTracks() || []) track.stop();
        if(video) this.camera?.pause();
        this.frame?.remove();
        this.frame = null;
        this.camera = null;
        this.track = null;
    }
}

const gazeTracker = new GazeTracker();
