class FOCALApp {
    constructor() {
        this.consentGiven = false;
        this.trackingActive = false;
        this.initialized = false;
        this.session = 0;
        this.completed = false;
    }

    async initialize() {
        if(this.initialized) return;
        this.setupEventListeners();
        this.showConsentModal();
        analytics.initialize();
        this.initialized = true;
    }

    setupEventListeners() {
        const get = id => document.getElementById(id);
        get('consentAccept').onclick = () => this.handleConsent(true);
        get('consentDecline').onclick = () => this.handleConsent(false);
        get('consentModal').oncancel = () => this.handleConsent(false);
        get('trackingIndicator').onclick = () => this.toggleTracking();
        get('cancelSetup').onclick = get('cancelCalibration').onclick = () => this.stopTracking();
        get('loadingMessage').oncancel = get('focalCalibrationOverlay').oncancel = () => this.stopTracking();
        setupSecurityPanel(this);

        get('dismissTooltip').onclick = () => adaptiveUI.hideTooltip();
        get('closeChatbot').onclick = () => get('helpChatbot').style.display = 'none';
        get('closeSummaryPanel').onclick = () => adaptiveUI.hideSummariser();
        const termsCheckbox = document.getElementById('termsCheckbox');
        if (termsCheckbox) {
            termsCheckbox.addEventListener('change', (e) => {
                const submitBtn = document.getElementById('submitButton');
                if (submitBtn) {
                    submitBtn.disabled = !e.target.checked;
                }
            });
        }

        /* ===============================
           FEE BREAKDOWN TOGGLE
           =============================== */
        const feeHeader = document.getElementById('feeBreakdownHeader');
        if (feeHeader) {
            feeHeader.addEventListener('click', () => {
                const content = document.getElementById('feeBreakdownContent');
                if (content) {
                    const isVisible = content.style.display !== 'none';
                    content.style.display = isVisible ? 'none' : 'block';
                    feeHeader.classList.toggle('expanded');
                }
            });
        }

        /* ===============================
           SUBMIT BUTTON (DEMO MODE)
           =============================== */
        const submitBtn = document.getElementById('submitButton');
        if (submitBtn) {
            submitBtn.addEventListener('click', () => {
                this.handlePaymentComplete();
            });
        }

        /* ===============================
           PROMO CODE (DEMO)
           =============================== */
        const applyPromo = document.getElementById('applyPromo');
        if (applyPromo) {
            applyPromo.addEventListener('click', () => {
                const promoCode = document.getElementById('promoCode')?.value;
                if (promoCode) {
                    alert('Promo code applied! (Demo mode)');
                }
            });
        }

        confusionDetector.setOnConfusionDetected(event => {
            adaptiveUI.handleConfusion(event);
            analytics.recordConfusionEvent(event);
        });
        confusionDetector.setOnConfusionResolved(event => adaptiveUI.handleConfusionResolved(event));
        gazeTracker.onFailure = message => this.stopTracking(message);
        gazeTracker.setGazeListener(point => {
            if(!this.trackingActive || !FOCAL_CONFIG.privacy.eyeTrackingEnabled) return;
            if(get('analyticsDashboard').style.display !== 'block') confusionDetector.processGaze(point);
            analytics.recordGazePoint(point);
            clearTimeout(this.gapTimer);
            this.gapTimer = setTimeout(() => confusionDetector.endVisit(), FOCAL_CONFIG.gaze.maxGap);
        });

        document.addEventListener('visibilitychange', () => {
            if(!document.hidden) return;
            if(this.trackingActive) this.pauseTracking();
            else if(this.settingUp || this.resuming) this.stopTracking();
        });
        window.addEventListener('pagehide', () => this.cleanup());
        window.addEventListener('pageshow', e => {
            if(e.persisted) analytics.startMetricsCollection();
        });
    }

    showConsentModal() {
        document.getElementById('consentModal').showModal();
    }

    hideConsentModal() {
        document.getElementById('consentModal').close();
    }

    async handleConsent(accepted) {
        this.hideConsentModal();
        this.stopTracking();
        if(!accepted || this.completed || !FOCAL_CONFIG.privacy.eyeTrackingEnabled) return;

        this.consentGiven = true;
        this.settingUp = true;
        const session = this.session;
        this.showLoadingMessage('Requesting camera access…');
        this.setupTimer = setTimeout(() => this.stopTracking('Camera setup timed out.'), FOCAL_CONFIG.gaze.setupTimeout);

        try {
            const ready = await gazeTracker.initialize();
            if(session !== this.session) return;
            if(!ready) throw new Error('Camera unavailable.');
            this.hideLoadingMessage();
            await this.startCalibration();
            if(session === this.session) this.startTracking();
        } catch(err) {
            if(session !== this.session) return;
            const message = err.name === 'NotAllowedError' ? 'Camera permission denied.' : err.message;
            this.stopTracking(message || 'Camera setup failed.');
        }
    }

    async startCalibration() {
        return gazeTracker.startCalibration();
    }

    startTracking() {
        this.settingUp = false;
        if(!gazeTracker.startTracking()) {
            this.stopTracking();
            return;
        }
        this.trackingActive = true;
        this.updateTrackingIndicator(true);
    }

    pauseTracking() {
        gazeTracker.pauseTracking();
        this.trackingActive = false;
        clearTimeout(this.gapTimer);
        confusionDetector.endVisit();
        this.updateTrackingIndicator(false);
    }

    stopTracking(message = '') {
        this.session++;
        this.resuming = false;
        this.settingUp = false;
        this.consentGiven = false;
        this.trackingActive = false;
        this.hideLoadingMessage();
        clearTimeout(this.gapTimer);
        confusionDetector.endVisit();
        gazeTracker.cleanup();
        this.updateTrackingIndicator(false);
        document.getElementById('notice').textContent = message ?
            message + ' Continue without tracking or click Inactive to retry.' : '';
    }

    async toggleTracking() {
        if(this.completed || this.settingUp || this.resuming) return;
        if(!this.consentGiven) return this.showConsentModal();
        if(this.trackingActive) return this.pauseTracking();

        const session = this.session;
        this.resuming = true;
        try {
            const ready = await gazeTracker.resumeTracking();
            if(session !== this.session) return;
            if(!ready) throw new Error();
            this.startTracking();
        } catch {
            if(session === this.session) this.stopTracking('Could not resume camera.');
        } finally {
            if(session === this.session) this.resuming = false;
        }
    }

    updateTrackingIndicator(active) {
        const indicator = document.getElementById('trackingIndicator');
        indicator.classList.toggle('active', active);
        indicator.classList.toggle('inactive', !active);
        indicator.disabled = this.completed;
        document.getElementById('trackingStatus').textContent = active ? 'Active' : this.consentGiven ? 'Paused' : 'Inactive';
        document.getElementById('eyeStatus').textContent = active ? '👁️' : '👁️‍🗨️';
        document.getElementById('disableTracking').disabled = !this.consentGiven;
        const recalibrate = document.getElementById('recalibrate');
        recalibrate.disabled = this.completed;
        recalibrate.textContent = this.consentGiven ? 'Recalibrate' : 'Enable tracking';
    }

    showLoadingMessage(message) {
        const dialog = document.getElementById('loadingMessage');
        dialog.querySelector('p').textContent = message;
        dialog.showModal();
    }

    hideLoadingMessage() {
        clearTimeout(this.setupTimer);
        document.getElementById('loadingMessage').close();
    }

    handlePaymentComplete() {
        if(this.completed || !document.getElementById('termsCheckbox').checked) return;
        this.completed = true;
        this.stopTracking();
        analytics.recordCompletion();
        for(const id of ['termsCheckbox', 'applyPromo', 'promoCode', 'submitButton']) {
            document.getElementById(id).disabled = true;
        }
        document.getElementById('submitButton').textContent = 'Demo payment complete';
        document.querySelector('.secure-note').textContent = 'Completed. No money was charged.';
    }

    cleanup() {
        this.stopTracking();
        clearInterval(analytics.metricsInterval);
    }
}

const app = new FOCALApp();
app.initialize();
