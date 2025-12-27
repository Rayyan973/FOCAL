/**
 * Main Application Controller
 * Orchestrates all FOCAL components
 */

class FOCALApp {
    constructor() {
        this.consentGiven = false;
        this.trackingActive = false;
        this.initialized = false;
    }

    /**
     * Initialize the application
     */
    async initialize() {
        console.log('Initializing FOCAL - The Clarity Guardian');

        // Setup UI event listeners
        this.setupEventListeners();

        // Show consent modal
        this.showConsentModal();

        // Initialize analytics
        analytics.initialize();

        this.initialized = true;
    }

    /**
     * Setup all event listeners
     */
    setupEventListeners() {
        // Consent modal
        const acceptBtn = document.getElementById('consentAccept');
        const declineBtn = document.getElementById('consentDecline');

        if (acceptBtn) {
            acceptBtn.addEventListener('click', () => this.handleConsent(true));
        }

        if (declineBtn) {
            declineBtn.addEventListener('click', () => this.handleConsent(false));
        }

        // Tracking indicator
        const indicator = document.getElementById('trackingIndicator');
        if (indicator) {
            indicator.addEventListener('click', () => this.toggleTracking());
        }

        // Tooltip dismiss
        const dismissTooltip = document.getElementById('dismissTooltip');
        if (dismissTooltip) {
            dismissTooltip.addEventListener('click', () => {
                adaptiveUI.hideTooltip();
            });
        }

        // Chatbot close
        const closeChatbot = document.getElementById('closeChatbot');
        if (closeChatbot) {
            closeChatbot.addEventListener('click', () => {
                adaptiveUI.hideHelpChatbot();
            });
        }

        // Terms checkbox
        const termsCheckbox = document.getElementById('termsCheckbox');
        if (termsCheckbox) {
            termsCheckbox.addEventListener('change', (e) => {
                const submitBtn = document.getElementById('submitButton');
                if (submitBtn) {
                    submitBtn.disabled = !e.target.checked;
                }
            });
        }

        // Fee breakdown toggle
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

        // Submit button
        const submitBtn = document.getElementById('submitButton');
        if (submitBtn) {
            submitBtn.addEventListener('click', () => {
                this.handlePaymentComplete();
            });
        }

        // Promo code
        const applyPromo = document.getElementById('applyPromo');
        if (applyPromo) {
            applyPromo.addEventListener('click', () => {
                const promoCode = document.getElementById('promoCode').value;
                if (promoCode) {
                    alert('Promo code applied! (Demo mode)');
                }
            });
        }

        // Setup confusion detection callbacks
        confusionDetector.setOnConfusionDetected((data) => {
            adaptiveUI.handleConfusion(data);
            analytics.recordConfusionEvent(data);
        });

        confusionDetector.setOnConfusionResolved((data) => {
            adaptiveUI.handleConfusionResolved(data);
        });

        // Setup gaze listener
        gazeTracker.setGazeListener((gazePoint) => {
            if (this.trackingActive) {
                confusionDetector.processGaze(gazePoint);
                analytics.recordGazePoint(gazePoint);
            }
        });

        // Handle tab visibility (pause when tab is hidden)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                gazeTracker.pauseTracking();
            } else if (this.trackingActive && this.consentGiven) {
                gazeTracker.resumeTracking();
            }
        });
    }

    /**
     * Show consent modal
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
     * Handle consent decision
     */
    async handleConsent(accepted) {
        this.consentGiven = accepted;
        this.hideConsentModal();

        if (accepted) {
            // Show loading message
            this.showLoadingMessage('Requesting camera access...');
            
            try {
                // Initialize WebGazer (this will request camera permissions)
                const initialized = await gazeTracker.initialize();
                
                this.hideLoadingMessage();
                
                if (initialized) {
                    // Wait a moment for WebGazer to stabilize
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    
                    // Start calibration
                    await this.startCalibration();
                } else {
                    const errorDetails = 'Failed to initialize eye tracking.\n\n' +
                        'Please:\n' +
                        '1. Open browser console (Press F12) and check for error messages\n' +
                        '2. Look for messages starting with "Step 1:", "Step 2:", etc.\n' +
                        '3. Common issues:\n' +
                        '   - Camera permissions not granted (check browser address bar)\n' +
                        '   - Webcam being used by another app\n' +
                        '   - WebGazer library failed to load (check internet connection)\n' +
                        '   - Browser compatibility issues\n\n' +
                        'See TROUBLESHOOTING.md for detailed help.\n\n' +
                        'You can continue without tracking if needed.';
                    
                    alert(errorDetails);
                    this.updateTrackingIndicator(false);
                }
            } catch (error) {
                this.hideLoadingMessage();
                console.error('Error during initialization:', error);
                alert(`Failed to initialize eye tracking:\n\n${error.message}\n\nPlease check the browser console (F12) for more details.\n\nYou can continue without tracking if needed.`);
                this.updateTrackingIndicator(false);
            }
        } else {
            // User declined - continue without tracking
            this.updateTrackingIndicator(false);
            console.log('User declined eye tracking. Continuing without FOCAL.');
        }
    }

    /**
     * Start calibration process
     */
    async startCalibration() {
        // Show calibration instructions
        const proceed = confirm('Calibration Instructions:\n\n1. Look directly at each dot as it appears\n2. Keep your head still\n3. Ensure good lighting\n4. This takes about 30 seconds\n\nClick OK to start calibration.');
        
        if (!proceed) {
            this.updateTrackingIndicator(false);
            return;
        }

        this.showLoadingMessage('Starting calibration...');

        await gazeTracker.startCalibration((success, errorMessage) => {
            this.hideLoadingMessage();
            
            if (success) {
                // Start tracking
                this.startTracking();
                alert('✅ Calibration complete! Eye tracking is now active.\n\nYou can now use the checkout normally. The system will detect if you\'re confused and offer help.');
            } else {
                const retry = confirm(`Calibration failed: ${errorMessage || 'Unknown error'}\n\nPossible causes:\n- Poor lighting\n- Camera blocked\n- Head too close/far from screen\n\nWould you like to try again?`);
                if (retry) {
                    this.startCalibration();
                } else {
                    this.updateTrackingIndicator(false);
                    alert('You can continue without eye tracking. The checkout will work normally.');
                }
            }
        });
    }

    /**
     * Show loading message
     */
    showLoadingMessage(message) {
        // Create or update loading message
        let loader = document.getElementById('focalLoader');
        if (!loader) {
            loader = document.createElement('div');
            loader.id = 'focalLoader';
            loader.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: white;
                padding: 20px 30px;
                border-radius: 8px;
                box-shadow: 0 4px 20px rgba(0,0,0,0.3);
                z-index: 10001;
                text-align: center;
            `;
            document.body.appendChild(loader);
        }
        loader.innerHTML = `<p style="margin: 0; font-size: 16px;">${message}</p>`;
        loader.style.display = 'block';
    }

    /**
     * Hide loading message
     */
    hideLoadingMessage() {
        const loader = document.getElementById('focalLoader');
        if (loader) {
            loader.style.display = 'none';
        }
    }

    /**
     * Start tracking
     */
    startTracking() {
        const started = gazeTracker.startTracking();
        if (started) {
            this.trackingActive = true;
            this.updateTrackingIndicator(true);
        }
    }

    /**
     * Stop tracking
     */
    stopTracking() {
        gazeTracker.stopTracking();
        this.trackingActive = false;
        this.updateTrackingIndicator(false);
    }

    /**
     * Toggle tracking on/off
     */
    toggleTracking() {
        if (!this.consentGiven) {
            alert('Please enable eye tracking first by accepting the consent modal.');
            return;
        }

        if (this.trackingActive) {
            this.stopTracking();
        } else {
            if (gazeTracker.isCalibrated) {
                this.startTracking();
            } else {
                this.startCalibration();
            }
        }
    }

    /**
     * Update tracking indicator UI
     */
    updateTrackingIndicator(active) {
        const indicator = document.getElementById('trackingIndicator');
        const status = document.getElementById('trackingStatus');
        const eyeStatus = document.getElementById('eyeStatus');

        if (indicator && status && eyeStatus) {
            if (active) {
                indicator.classList.remove('inactive');
                indicator.classList.add('active');
                status.textContent = 'Active';
                eyeStatus.textContent = '👁️';
            } else {
                indicator.classList.remove('active');
                indicator.classList.add('inactive');
                status.textContent = 'Inactive';
                eyeStatus.textContent = '👁️‍🗨️';
            }
        }
    }

    /**
     * Handle payment completion
     */
    handlePaymentComplete() {
        analytics.recordCompletion();
        alert('Payment completed successfully! (Demo mode)\n\nCheck the analytics dashboard to see your session metrics.');
    }

    /**
     * Cleanup on page unload
     */
    cleanup() {
        gazeTracker.cleanup();
    }
}

// Initialize app when DOM is ready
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

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (app) {
        app.cleanup();
    }
});

