/**
 * Main Application Controller
 * --------------------------------------------------
 * Orchestrates all FOCAL components:
 *  - Consent & privacy handling
 *  - Gaze tracking lifecycle
 *  - Confusion detection pipeline
 *  - Adaptive UI responses
 *  - Analytics recording
 */

class FOCALApp {
    constructor() {
        // Whether user has granted eye-tracking consent
        this.consentGiven = false;

        // Whether gaze tracking is currently active
        this.trackingActive = false;

        // Whether the app has finished initialization
        this.initialized = false;
    }

    /**
     * Initialize the FOCAL application
     */
    async initialize() {
        console.log('Initializing FOCAL – The Clarity Guardian');

        // Wire up all UI and system event listeners
        this.setupEventListeners();

        // Display privacy consent modal on first load
        this.showConsentModal();

        // Initialize analytics module
        analytics.initialize();

        this.initialized = true;
    }

    /**
     * Register all UI + system event listeners
     */
    setupEventListeners() {

        /* ===============================
           CONSENT MODAL BUTTONS
           =============================== */
        const acceptBtn = document.getElementById('consentAccept');
        const declineBtn = document.getElementById('consentDecline');

        if (acceptBtn) {
            acceptBtn.addEventListener('click', () => this.handleConsent(true));
        }

        if (declineBtn) {
            declineBtn.addEventListener('click', () => this.handleConsent(false));
        }

        /* ===============================
           TRACKING INDICATOR TOGGLE
           =============================== */
        const indicator = document.getElementById('trackingIndicator');
        if (indicator) {
            indicator.addEventListener('click', () => this.toggleTracking());
        }

        /* ===============================
           TOOLTIP DISMISS
           =============================== */
        const dismissTooltip = document.getElementById('dismissTooltip');
        if (dismissTooltip) {
            dismissTooltip.addEventListener('click', () => {
                adaptiveUI.hideTooltip();
            });
        }

        /* ===============================
           CHATBOT CLOSE BUTTON
           =============================== */
        const closeChatbot = document.getElementById('closeChatbot');
        if (closeChatbot) {
            closeChatbot.addEventListener('click', () => {
                adaptiveUI.hideHelpChatbot();
            });
        }

        /* ===============================
           TERMS & CONDITIONS CHECKBOX
           =============================== */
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

        /* ===============================
           CONFUSION DETECTOR CALLBACKS
           =============================== */
        confusionDetector.setOnConfusionDetected((data) => {
            adaptiveUI.handleConfusion(data);
            analytics.recordConfusionEvent(data);
        });

        confusionDetector.setOnConfusionResolved((data) => {
            adaptiveUI.handleConfusionResolved(data);
        });

        /* ===============================
           GAZE STREAM PIPELINE
           =============================== */
        gazeTracker.setGazeListener((gazePoint) => {
            // Respect privacy kill-switch
            if (!FOCAL_CONFIG.privacy.eyeTrackingEnabled) return;

            // Only process gaze when tracking is active
            if (this.trackingActive && gazePoint) {
                confusionDetector.processGaze(gazePoint);
                analytics.recordGazePoint(gazePoint);
            }
        });

        /* ===============================
           TAB VISIBILITY HANDLING
           =============================== */
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                gazeTracker.pauseTracking();
            } else if (this.trackingActive && this.consentGiven) {
                gazeTracker.resumeTracking();
            }
        });
    }

    /**
     * Display consent modal
     */
    showConsentModal() {
        const modal = document.getElementById('consentModal');
        if (modal) {
            modal.style.display = 'flex';
        }
    }

    /**
     * Hide consent modal
     */
    hideConsentModal() {
        const modal = document.getElementById('consentModal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    /**
     * Handle user consent decision
     */
    async handleConsent(accepted) {
        this.consentGiven = accepted;
        this.hideConsentModal();

        if (!accepted) {
            this.updateTrackingIndicator(false);
            console.log('User declined eye tracking. Continuing without FOCAL.');
            return;
        }

        this.showLoadingMessage('Requesting camera access…');

        try {
            // Initialize gaze tracker (WebGazer / FaceMesh)
            const initialized = await gazeTracker.initialize();
            this.hideLoadingMessage();

            if (!initialized) {
                throw new Error('Eye tracking initialization failed');
            }

            // Allow camera feed to stabilize
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Begin calibration flow
            await this.startCalibration();

        } catch (error) {
            console.error(error);
            this.hideLoadingMessage();
            alert(
                'Failed to initialize eye tracking.\n\n' +
                'Please ensure:\n' +
                '- Camera permissions are granted\n' +
                '- Webcam is not used by another app\n' +
                '- You are using Chrome / Edge\n\n' +
                'You may continue without eye tracking.'
            );
            this.updateTrackingIndicator(false);
        }
    }

    /**
     * Start calibration flow
     */
    async startCalibration() {
        const proceed = confirm(
            'Calibration Instructions:\n\n' +
            '1. Look directly at each dot\n' +
            '2. Keep your head still\n' +
            '3. Ensure good lighting\n\n' +
            'Click OK to begin.'
        );

        if (!proceed) {
            this.updateTrackingIndicator(false);
            return;
        }

        this.showLoadingMessage('Calibrating eye tracking…');

        await gazeTracker.startCalibration((success, errorMessage) => {
            this.hideLoadingMessage();

            if (success) {
                this.startTracking();
                alert('Calibration complete! Eye tracking is now active.');
            } else {
                const retry = confirm(
                    `Calibration failed.\n\n${errorMessage || ''}\n\nTry again?`
                );

                retry ? this.startCalibration() : this.updateTrackingIndicator(false);
            }
        });
    }

    /**
     * Start gaze tracking
     */
    startTracking() {
        if (gazeTracker.startTracking()) {
            this.trackingActive = true;
            this.updateTrackingIndicator(true);
        }
    }

    /**
     * Stop gaze tracking
     */
    stopTracking() {
        gazeTracker.stopTracking();
        this.trackingActive = false;
        this.updateTrackingIndicator(false);
    }

    /**
     * Toggle gaze tracking
     */
    toggleTracking() {
        if (!this.consentGiven) {
            alert('Please enable eye tracking via consent first.');
            return;
        }

        this.trackingActive
            ? this.stopTracking()
            : gazeTracker.isCalibrated
                ? this.startTracking()
                : this.startCalibration();
    }

    /**
     * Update UI tracking indicator
     */
    updateTrackingIndicator(active) {
        const indicator = document.getElementById('trackingIndicator');
        const status = document.getElementById('trackingStatus');
        const eyeStatus = document.getElementById('eyeStatus');

        if (!indicator || !status || !eyeStatus) return;

        indicator.classList.toggle('active', active);
        indicator.classList.toggle('inactive', !active);
        status.textContent = active ? 'Active' : 'Inactive';
        eyeStatus.textContent = active ? '👁️' : '👁️‍🗨️';
    }

    /**
     * Handle payment completion (demo)
     */
    handlePaymentComplete() {
        analytics.recordCompletion();
        alert('Payment completed successfully! (Demo mode)');
    }

    /**
     * Cleanup resources
     */
    cleanup() {
        gazeTracker.cleanup();
    }
}

/* =====================================================
   APP BOOTSTRAP
   ===================================================== */

let app;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        app = new FOCALApp();
        app.initialize();
    });
} else {
    app = new FOCALApp();
    app.initialize();
}

window.addEventListener('beforeunload', () => {
    app?.cleanup();
});
