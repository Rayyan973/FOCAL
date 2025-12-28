class ConfusionDetector {
    constructor() {
        this.zoneMetrics = new Map();
        this.onConfusionDetected = null;
        this.onConfusionResolved = null;
        this.reset();
    }

    endVisit() {
        if(this.lastZone) {
            const metrics = this.zoneMetrics.get(this.lastZone);
            metrics.currentVisitStart = null;
        }

        this.lastZone = null;
        this.previousZone = null;
        this.lastGazePoint = null;
        this.resolve();
    }

    resolve() {
        const previousState = this.confusionState;
        if(previousState === FOCAL_CONFIG.states.NONE) return;

        const zone = this.confusedZone;
        this.confusionState = FOCAL_CONFIG.states.NONE;
        this.confusionStartTime = null;
        this.confusedZone = null;
        this.onConfusionResolved?.({previousState, zone});
    }

    processGaze(point) {
        if(!point || ![point.x, point.y, point.timestamp].every(Number.isFinite)) return;

        const now = point.timestamp;
        const last = this.lastGazePoint;
        if(last && now < last.timestamp) return;
        if(last && now-last.timestamp > FOCAL_CONFIG.gaze.maxGap) this.endVisit();

        const zone = zoneManager.getZoneAtPoint(point.x, point.y);
        if(!zone) {
            this.endVisit();
            return;
        }

        if(!this.zoneMetrics.has(zone)) {
            this.zoneMetrics.set(zone, {
                zoneName: zone,
                totalDwellTime: 0,
                revisitCount: 0,
                firstVisitTime: now,
                lastVisitTime: null,
                currentVisitStart: null,
                lastVisitDuration: 0,
                saccades: [],
                saccadeCount: 0
            });
        }

        const metrics = this.zoneMetrics.get(zone);
        const thresholds = FOCAL_CONFIG.thresholds;
        if(this.lastGazePoint) {
            const distance = gazeTracker.calculateDistance(last, point);
            if(distance >= thresholds.saccadeDistance) metrics.saccadeCount++;
            metrics.saccades.push({distance, timestamp: now});
            if(metrics.saccades.length > 20) metrics.saccades.shift();
        }

        let oscillating = false;
        if(this.lastZone !== zone) {
            if(this.lastZone) {
                const prev = this.zoneMetrics.get(this.lastZone);
                oscillating = zone === this.previousZone &&
                    now-metrics.lastVisitTime <= thresholds.oscillationTime;
                prev.currentVisitStart = null;
                this.resolve();
            }

            if(metrics.lastVisitTime !== null && now-metrics.lastVisitTime > 500) {
                metrics.revisitCount++;
            }
            metrics.currentVisitStart = now;
            this.previousZone = this.lastZone;
            this.lastZone = zone;
        } else {
            metrics.totalDwellTime += now-metrics.lastVisitTime;
        }

        metrics.lastVisitDuration = now-metrics.currentVisitStart;
        metrics.lastVisitTime = now;
        this.lastGazePoint = point;
        this.detectConfusion(zone, metrics, oscillating);
    }

    detectConfusion(zone, metrics, oscillating = false) {
        const {thresholds, states} = FOCAL_CONFIG;
        const now = metrics.lastVisitTime;
        const duration = metrics.lastVisitDuration;
        const reasons = [];

        if(duration >= thresholds.dwellTime) reasons.push('Long dwell');
        if(metrics.revisitCount >= thresholds.revisitCount) reasons.push('Repeated visits');
        if(oscillating) reasons.push('Rapid zone switching');

        const recent = metrics.saccades.slice(-5);
        if(recent.length === 5 && now-recent[0].timestamp <= thresholds.oscillationTime) {
            let total = 0;
            for(const step of recent) total += step.distance;
            if(total/recent.length >= thresholds.saccadeDistance) reasons.push('Erratic gaze movement');
        }

        //keep help in place for the rest of this visit
        if(!reasons.length) return;
        if(this.confusionStartTime === null) this.confusionStartTime = now;

        let state = states.MILD;
        if(oscillating || reasons.length > 1 || duration >= 2*thresholds.dwellTime) {
            state = states.MODERATE;
        }
        if(duration >= thresholds.sustainedConfusionDuration) {
            state = states.SUSTAINED;
            reasons.push('Sustained confusion');
        }

        const levels = [states.NONE, states.MILD, states.MODERATE, states.SUSTAINED];
        if(levels.indexOf(state) <= levels.indexOf(this.confusionState)) return;

        this.confusedZone = zone;
        this.confusionState = state;
        const event = {zone, state, reasons, timestamp: now};
        this.confusionEvents.push(event);
        this.onConfusionDetected?.(event);
    }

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
        this.confusedZone = null;
        this.lastZone = null;
        this.previousZone = null;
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

const confusionDetector = new ConfusionDetector();
