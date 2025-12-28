/**
 * ============================================================
 * Confusion Detection Engine
 * ------------------------------------------------------------
 * Purpose:
 * Analyze gaze behavior across semantic zones to infer
 * cognitive confusion during checkout.
 *
 * Design Philosophy:
 * - Rule-based (deterministic, explainable)
 * - No black-box ML for hackathon reliability
 * - Metrics inspired by human-computer interaction research
 *
 * Signals Used:
 * 1. Dwell time (hesitation)
 * 2. Revisit frequency (re-reading)
 * 3. Saccade magnitude (erratic scanning)
 * 4. Zone oscillation (comparison confusion)
 * 5. Sustained duration (unresolved confusion)
 * ============================================================
 */

class ConfusionDetector {
    constructor() {
        /**
         * Per-zone metrics store
         * Key   → zoneName
         * Value → behavioral metrics object
         */
        this.zoneMetrics = new Map();

        /**
         * Current confusion state
         * NONE | MILD | MODERATE | SUSTAINED
         */
        this.confusionState = FOCAL_CONFIG.states.NONE;

        /**
         * Timestamp marking when confusion began
         * Used to detect sustained confusion
         */
        this.confusionStartTime = null;

        /**
         * Track last known zone and gaze point
         * Needed for oscillation and saccade analysis
         */
        this.lastZone = null;
        this.lastGazePoint = null;

        /**
         * Historical log of confusion events
         * Useful for analytics & judges’ dashboard
         */
        this.confusionEvents = [];

        /**
         * External callbacks (Adaptive UI layer hooks)
         */
        this.onConfusionDetected = null;
        this.onConfusionResolved = null;
    }

    /* =========================================================
       MAIN ENTRY POINT — CALLED ON EVERY GAZE UPDATE
       ========================================================= */

    processGaze(gazePoint) {
        if (!gazePoint) return;

        /**
         * Step 1: Map gaze → semantic zone
         */
        const zoneName = zoneManager.getZoneAtPoint(
            gazePoint.x,
            gazePoint.y
        );

        /**
         * If gaze is outside all zones:
         * - Update last gaze
         * - Do NOT pollute zone metrics
         */
        if (!zoneName) {
            this.lastGazePoint = gazePoint;
            return;
        }

        /**
         * Step 2: Initialize zone metrics if first encounter
         */
        if (!this.zoneMetrics.has(zoneName)) {
            this.zoneMetrics.set(zoneName, {
                zoneName,

                // Total accumulated time spent in this zone
                totalDwellTime: 0,

                // Number of times user revisited this zone
                revisitCount: 0,

                // Timestamp markers
                firstVisitTime: null,
                lastVisitTime: null,

                // Visit session tracking
                currentVisitStart: null,
                lastVisitDuration: 0,

                // Saccade history (movement intensity)
                saccades: []
            });
        }

        const metrics = this.zoneMetrics.get(zoneName);
        const now = gazePoint.timestamp;

        /* =====================================================
           VISIT & DWELL TIME LOGIC
           ===================================================== */

        /**
         * If not currently inside this zone → new visit
         */
        if (metrics.currentVisitStart === null) {
            metrics.currentVisitStart = now;

            if (metrics.firstVisitTime === null) {
                metrics.firstVisitTime = now;
            } else {
                /**
                 * If returning after a short gap,
                 * count as a "revisit"
                 */
                const gap = now - (metrics.lastVisitTime || 0);
                if (gap > 500) {
                    metrics.revisitCount++;
                }
            }
        }

        /**
         * Update dwell time continuously
         */
        const currentVisitDuration = now - metrics.currentVisitStart;
        metrics.totalDwellTime =
            (metrics.totalDwellTime - metrics.lastVisitDuration) +
            currentVisitDuration;

        /* =====================================================
           SACCADE (EYE MOVEMENT) ANALYSIS
           ===================================================== */

        if (this.lastGazePoint) {
            const distance = gazeTracker.calculateDistance(
                this.lastGazePoint,
                gazePoint
            );

            metrics.saccades.push({
                distance,
                timestamp: now
            });

            /**
             * Limit saccade history size
             * Prevents unbounded memory growth
             */
            if (metrics.saccades.length > 20) {
                metrics.saccades.shift();
            }
        }

        /* =====================================================
           ZONE TRANSITION HANDLING
           ===================================================== */

        const previousZone = this.lastZone;

        /**
         * If user just left a zone, finalize that visit
         */
        if (previousZone && previousZone !== zoneName) {
            const prevMetrics = this.zoneMetrics.get(previousZone);
            if (prevMetrics && prevMetrics.currentVisitStart) {
                prevMetrics.lastVisitDuration =
                    now - prevMetrics.currentVisitStart;
                prevMetrics.currentVisitStart = null;
            }
        }

        /**
         * Update last-known pointers
         */
        metrics.lastVisitTime = now;
        this.lastZone = zoneName;
        this.lastGazePoint = gazePoint;

        /* =====================================================
           CONFUSION INFERENCE
           ===================================================== */

        this.detectConfusion(zoneName, metrics);
    }

    /* =========================================================
       CONFUSION DETECTION LOGIC
       ========================================================= */

    detectConfusion(zoneName, metrics) {
        const T = FOCAL_CONFIG.thresholds;

        let detectedState = FOCAL_CONFIG.states.NONE;
        let reasons = [];

        /**
         * Rule 1: Excessive dwell time
         * Indicates hesitation / comprehension difficulty
         */
        if (metrics.totalDwellTime > T.dwellTime) {
            detectedState = FOCAL_CONFIG.states.MILD;
            reasons.push(
                `Long dwell time (${(metrics.totalDwellTime / 1000).toFixed(1)}s)`
            );
        }

        /**
         * Rule 2: Multiple revisits
         * Indicates re-reading / uncertainty
         */
        if (metrics.revisitCount > T.revisitCount) {
            detectedState =
                detectedState === FOCAL_CONFIG.states.NONE
                    ? FOCAL_CONFIG.states.MILD
                    : FOCAL_CONFIG.states.MODERATE;

            reasons.push(`Repeated revisits (${metrics.revisitCount})`);
        }

        /**
         * Rule 3: Erratic scanning (large saccades)
         * Indicates searching behavior
         */
        if (metrics.saccades.length >= 5) {
            const recent = metrics.saccades.slice(-5);
            const avgDistance =
                recent.reduce((sum, s) => sum + s.distance, 0) / recent.length;

            if (avgDistance > T.saccadeDistance) {
                detectedState =
                    detectedState === FOCAL_CONFIG.states.NONE
                        ? FOCAL_CONFIG.states.MILD
                        : FOCAL_CONFIG.states.MODERATE;

                reasons.push('Erratic gaze movement');
            }
        }

        /**
         * Rule 4: Rapid oscillation between zones
         * Indicates comparison confusion
         */
        if (this.lastZone && this.lastZone !== zoneName) {
            const lastMetrics = this.zoneMetrics.get(this.lastZone);
            if (lastMetrics?.lastVisitTime) {
                const delta = Date.now() - lastMetrics.lastVisitTime;
                if (delta < T.oscillationTime) {
                    detectedState = FOCAL_CONFIG.states.MODERATE;
                    reasons.push('Rapid zone switching');
                }
            }
        }

        /**
         * Rule 5: Sustained confusion over time
         */
        if (detectedState !== FOCAL_CONFIG.states.NONE) {
            if (!this.confusionStartTime) {
                this.confusionStartTime = Date.now();
            } else {
                const duration =
                    Date.now() - this.confusionStartTime;

                if (duration > T.sustainedConfusionDuration) {
                    detectedState = FOCAL_CONFIG.states.SUSTAINED;
                    reasons.push(
                        `Sustained confusion (${(duration / 1000).toFixed(1)}s)`
                    );
                }
            }
        } else {
            this.confusionStartTime = null;
        }

        /* =====================================================
           STATE TRANSITION HANDLING
           ===================================================== */

        if (detectedState !== this.confusionState) {
            const previousState = this.confusionState;
            this.confusionState = detectedState;

            if (detectedState !== FOCAL_CONFIG.states.NONE) {
                /**
                 * Confusion detected
                 */
                const event = {
                    zone: zoneName,
                    state: detectedState,
                    reasons,
                    timestamp: Date.now()
                };

                this.confusionEvents.push(event);

                if (this.onConfusionDetected) {
                    this.onConfusionDetected(event);
                }
            } else if (previousState !== FOCAL_CONFIG.states.NONE) {
                /**
                 * Confusion resolved
                 */
                if (this.onConfusionResolved) {
                    this.onConfusionResolved({
                        previousState,
                        zone: zoneName
                    });
                }
            }
        }
    }

    /* =========================================================
       PUBLIC API
       ========================================================= */

    getConfusionState() {
        return this.confusionState;
    }

    getZoneMetrics(zoneName) {
        return this.zoneMetrics.get(zoneName) || null;
    }

    getAllMetrics() {
        return Object.fromEntries(this.zoneMetrics);
    }

    getConfusionEvents() {
        return this.confusionEvents;
    }

    reset() {
        this.zoneMetrics.clear();
        this.confusionState = FOCAL_CONFIG.states.NONE;
        this.confusionStartTime = null;
        this.lastZone = null;
        this.lastGazePoint = null;
        this.confusionEvents = [];
    }

    setOnConfusionDetected(callback) {
        this.onConfusionDetected = callback;
    }

    setOnConfusionResolved(callback) {
        this.onConfusionResolved = callback;
    }
}

/**
 * Global singleton
 * Used by Adaptive UI + Analytics
 */
const confusionDetector = new ConfusionDetector();
