/**
 * Confusion Detection Engine
 * Analyzes gaze patterns to detect user confusion
 */

class ConfusionDetector {
    constructor() {
        this.zoneMetrics = new Map();
        this.confusionState = FOCAL_CONFIG.states.NONE;
        this.confusionStartTime = null;
        this.lastZone = null;
        this.lastGazePoint = null;
        this.confusionEvents = [];
        this.onConfusionDetected = null;
        this.onConfusionResolved = null;
    }

    /**
     * Process a new gaze point and update metrics
     */
    processGaze(gazePoint) {
        if (!gazePoint) return;

        // Map gaze to zone
        const zoneName = zoneManager.getZoneAtPoint(gazePoint.x, gazePoint.y);
        
        if (!zoneName) {
            // Gaze is outside defined zones
            this.lastGazePoint = gazePoint;
            return;
        }

        // Initialize zone metrics if needed
        if (!this.zoneMetrics.has(zoneName)) {
            this.zoneMetrics.set(zoneName, {
                zoneName: zoneName,
                totalDwellTime: 0,
                revisitCount: 0,
                visits: [],
                lastVisitTime: null,
                firstVisitTime: null,
                currentVisitStart: null,
                lastVisitDuration: 0,
                saccades: []
            });
        }

        const metrics = this.zoneMetrics.get(zoneName);
        const now = gazePoint.timestamp;

        // Check if this is a new visit or continuation
        if (metrics.currentVisitStart === null) {
            // New visit
            metrics.currentVisitStart = now;
            
            if (metrics.firstVisitTime === null) {
                metrics.firstVisitTime = now;
            } else {
                // This is a revisit (not the first visit)
                const timeSinceLastVisit = now - (metrics.lastVisitTime || 0);
                if (timeSinceLastVisit > 500) { // 500ms threshold for new visit
                    metrics.revisitCount++;
                }
            }
        }

        // Update dwell time (accumulated)
        if (metrics.currentVisitStart) {
            const currentVisitDuration = now - metrics.currentVisitStart;
            // Add previous visits duration
            const previousDwellTime = metrics.totalDwellTime - (metrics.lastVisitDuration || 0);
            metrics.totalDwellTime = previousDwellTime + currentVisitDuration;
        }

        // Calculate saccade distance if we have a previous point
        if (this.lastGazePoint) {
            const saccadeDistance = gazeTracker.calculateDistance(
                this.lastGazePoint,
                gazePoint
            );
            
            // Store saccade info
            if (!metrics.saccades) {
                metrics.saccades = [];
            }
            metrics.saccades.push({
                distance: saccadeDistance,
                timestamp: now
            });
        }

        // Update last visit time
        metrics.lastVisitTime = now;
        metrics.visits.push({
            timestamp: now,
            x: gazePoint.x,
            y: gazePoint.y
        });

        // Store previous zone before updating
        const previousZone = this.lastZone;
        this.lastZone = zoneName;
        this.lastGazePoint = gazePoint;

        // Check if user left the previous zone
        if (previousZone && previousZone !== zoneName) {
            const previousMetrics = this.zoneMetrics.get(previousZone);
            if (previousMetrics && previousMetrics.currentVisitStart) {
                const visitDuration = now - previousMetrics.currentVisitStart;
                previousMetrics.lastVisitDuration = visitDuration;
                previousMetrics.currentVisitStart = null;
            }
        }

        // Detect confusion
        this.detectConfusion(zoneName, metrics);
    }

    /**
     * Detect confusion based on metrics
     */
    detectConfusion(zoneName, metrics) {
        const thresholds = FOCAL_CONFIG.thresholds;
        let detectedState = FOCAL_CONFIG.states.NONE;
        let confusionReasons = [];

        // Check dwell time
        if (metrics.totalDwellTime > thresholds.dwellTime) {
            detectedState = FOCAL_CONFIG.states.MILD;
            confusionReasons.push(`Prolonged dwell time: ${(metrics.totalDwellTime / 1000).toFixed(1)}s`);
        }

        // Check revisit count
        if (metrics.revisitCount > thresholds.revisitCount) {
            if (detectedState === FOCAL_CONFIG.states.NONE) {
                detectedState = FOCAL_CONFIG.states.MILD;
            } else {
                detectedState = FOCAL_CONFIG.states.MODERATE;
            }
            confusionReasons.push(`Multiple revisits: ${metrics.revisitCount}`);
        }

        // Check for erratic saccades
        if (metrics.saccades && metrics.saccades.length > 0) {
            const recentSaccades = metrics.saccades.slice(-5);
            const avgSaccadeDistance = recentSaccades.reduce((sum, s) => sum + s.distance, 0) / recentSaccades.length;
            
            if (avgSaccadeDistance > thresholds.saccadeDistance) {
                if (detectedState === FOCAL_CONFIG.states.NONE) {
                    detectedState = FOCAL_CONFIG.states.MILD;
                } else if (detectedState === FOCAL_CONFIG.states.MILD) {
                    detectedState = FOCAL_CONFIG.states.MODERATE;
                }
                confusionReasons.push(`Erratic scanning detected`);
            }
        }

        // Check for oscillation between zones
        if (this.lastZone && this.lastZone !== zoneName) {
            const lastMetrics = this.zoneMetrics.get(this.lastZone);
            if (lastMetrics && lastMetrics.lastVisitTime) {
                const timeSinceLastVisit = Date.now() - lastMetrics.lastVisitTime;
                if (timeSinceLastVisit < thresholds.oscillationTime) {
                    detectedState = FOCAL_CONFIG.states.MODERATE;
                    confusionReasons.push(`Rapid oscillation between zones`);
                }
            }
        }

        // Check for sustained confusion
        if (detectedState !== FOCAL_CONFIG.states.NONE) {
            if (!this.confusionStartTime) {
                this.confusionStartTime = Date.now();
            } else {
                const confusionDuration = Date.now() - this.confusionStartTime;
                if (confusionDuration > thresholds.sustainedConfusionDuration) {
                    detectedState = FOCAL_CONFIG.states.SUSTAINED;
                    confusionReasons.push(`Sustained confusion: ${(confusionDuration / 1000).toFixed(1)}s`);
                }
            }
        } else {
            // Reset confusion start time if no confusion detected
            this.confusionStartTime = null;
        }

        // Update state and trigger callbacks
        if (detectedState !== this.confusionState) {
            const previousState = this.confusionState;
            this.confusionState = detectedState;

            if (detectedState !== FOCAL_CONFIG.states.NONE) {
                // Confusion detected
                this.confusionEvents.push({
                    zone: zoneName,
                    state: detectedState,
                    reasons: confusionReasons,
                    timestamp: Date.now(),
                    metrics: { ...metrics }
                });

                if (this.onConfusionDetected) {
                    this.onConfusionDetected({
                        zone: zoneName,
                        state: detectedState,
                        reasons: confusionReasons,
                        metrics: metrics
                    });
                }
            } else if (previousState !== FOCAL_CONFIG.states.NONE) {
                // Confusion resolved
                if (this.onConfusionResolved) {
                    this.onConfusionResolved({
                        previousState: previousState,
                        zone: zoneName
                    });
                }
            }
        }
    }

    /**
     * Get current confusion state
     */
    getConfusionState() {
        return this.confusionState;
    }

    /**
     * Get metrics for a specific zone
     */
    getZoneMetrics(zoneName) {
        return this.zoneMetrics.get(zoneName) || null;
    }

    /**
     * Get all zone metrics
     */
    getAllMetrics() {
        return Object.fromEntries(this.zoneMetrics);
    }

    /**
     * Get confusion events
     */
    getConfusionEvents() {
        return this.confusionEvents;
    }

    /**
     * Reset all metrics
     */
    reset() {
        this.zoneMetrics.clear();
        this.confusionState = FOCAL_CONFIG.states.NONE;
        this.confusionStartTime = null;
        this.lastZone = null;
        this.lastGazePoint = null;
        this.confusionEvents = [];
    }

    /**
     * Set callbacks
     */
    setOnConfusionDetected(callback) {
        this.onConfusionDetected = callback;
    }

    setOnConfusionResolved(callback) {
        this.onConfusionResolved = callback;
    }
}

// Initialize global confusion detector
const confusionDetector = new ConfusionDetector();

