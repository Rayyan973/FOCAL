function get(id) {
    return document.getElementById(id);
}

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
        get('consentAccept').onclick = () => this.handleConsent(true);
        get('consentDecline').onclick = () => this.handleConsent(false);
        get('consentModal').oncancel = () => this.handleConsent(false);
        get('trackingIndicator').onclick = () => this.toggleTracking();

        const cancel = () => this.stopTracking();
        get('cancelSetup').onclick = cancel;
        get('cancelCalibration').onclick = cancel;
        get('loadingMessage').oncancel = cancel;
        get('focalCalibrationOverlay').oncancel = cancel;

        get('liveHeatmap').onclick = () => this.toggleTracking();
        setupSecurityPanel(this);

        this.setupHelp();
        this.setupCheckout();
        this.setupGaze();
    }

    setupHelp() {
        get('dismissTooltip').onclick = () => adaptiveUI.hideTooltip();
        get('closeChatbot').onclick = () => get('helpChatbot').style.display = 'none';
        get('closeSummaryPanel').onclick = () => adaptiveUI.hideSummariser();
        get('agentHelp').onclick = () => {
            get('chatReply').textContent = 'Agent preview only. In a real checkout, use the merchant’s support channel before paying.';
        };
        get('emailHelp').onclick = () => {
            get('chatReply').textContent = 'Sample message only. “Could you explain the processing fee on this order?” No email was sent.';
        };
        get('faqHelp').onclick = () => {
            get('chatReply').textContent = adaptiveUI.getSummary('TOTAL_SUMMARY');
            adaptiveUI.expandSection('FEE_BREAKDOWN');
        };
    }

    setupCheckout() {
        get('termsCheckbox').onchange = e => get('submitButton').disabled = this.completed || !e.target.checked;
        get('termsLink').onclick = e => {
            e.preventDefault();
            adaptiveUI.toggleSection('TERMS_TEXT');
        };
        get('feeBreakdownHeader').onclick = () => adaptiveUI.toggleSection('FEE_BREAKDOWN');
        get('submitButton').onclick = () => this.handlePaymentComplete();
        get('applyPromo').onclick = () => {
            const hint = document.querySelector('.promo-hint');
            if(get('promoCode').value.trim().toUpperCase() !== 'SAVE20') {
                hint.textContent = 'Invalid code. Try SAVE20.';
                return;
            }

            get('discount').hidden = get('promoFee').hidden = false;
            get('feeTotal').textContent = get('totalAmount').textContent = '$28.15';
            get('submitButton').textContent = 'Complete Payment - $28.15';
            get('promoCode').disabled = get('applyPromo').disabled = true;
            hint.textContent = 'SAVE20 applied. You saved $7.04.';
        };
    }

    setupGaze() {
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
        get('consentModal').showModal();
    }

    hideConsentModal() {
        get('consentModal').close();
    }

    async handleConsent(accepted) {
        this.hideConsentModal();
        this.stopTracking();
        if(!accepted || this.completed || !FOCAL_CONFIG.privacy.eyeTrackingEnabled) return;

        this.consentGiven = true;
        this.settingUp = true;
        //ignore a late camera response if the user cancelled or retried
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
        adaptiveUI.hideSupport();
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
        adaptiveUI.hideSupport();
        gazeTracker.cleanup();
        this.updateTrackingIndicator(false);
        get('notice').textContent = message ?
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
        const indicator = get('trackingIndicator');
        indicator.classList.toggle('active', active);
        indicator.classList.toggle('inactive', !active);
        indicator.disabled = this.completed;

        const live = get('liveHeatmap');
        live.hidden = !this.consentGiven;
        live.textContent = active ? 'Pause live heatmap' : 'Resume live heatmap';

        const status = this.consentGiven ? 'Paused' : 'Inactive';
        get('trackingStatus').textContent = active ? 'Active' : status;
        get('eyeStatus').textContent = active ? '👁️' : '👁️‍🗨️';

        get('disableTracking').disabled = !this.consentGiven;
        const recalibrate = get('recalibrate');
        recalibrate.disabled = this.completed;
        recalibrate.textContent = this.consentGiven ? 'Recalibrate' : 'Enable tracking';
    }

    showLoadingMessage(message) {
        const dialog = get('loadingMessage');
        dialog.querySelector('p').textContent = message;
        dialog.showModal();
    }

    hideLoadingMessage() {
        clearTimeout(this.setupTimer);
        get('loadingMessage').close();
    }

    handlePaymentComplete() {
        if(this.completed || !get('termsCheckbox').checked) return;
        this.completed = true;
        this.stopTracking();
        analytics.recordCompletion();
        for(const id of ['termsCheckbox', 'applyPromo', 'promoCode', 'submitButton']) {
            get(id).disabled = true;
        }
        get('submitButton').textContent = 'Demo payment complete';
        document.querySelector('.secure-note').textContent = 'Completed. No money was charged.';
    }

    cleanup() {
        this.stopTracking();
        clearInterval(analytics.metricsInterval);
    }
}

const app = new FOCALApp();
app.initialize();
