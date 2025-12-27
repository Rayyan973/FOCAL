/**
 * FOCAL Configuration
 * Centralized configuration for confusion detection thresholds and behavior
 */

const FOCAL_CONFIG = {
    // Confusion Detection Thresholds
    thresholds: {
        // Dwell time in milliseconds before flagging confusion
        dwellTime: 5000, // 5 seconds
        // Number of revisits to the same zone
        revisitCount: 3,
        // Saccade distance threshold (pixels) - high = erratic scanning
        saccadeDistance: 300,
        // Time between visits (ms) - short = rapid oscillation
        oscillationTime: 2000,
        // Sustained confusion duration (ms) before escalation
        sustainedConfusionDuration: 15000, // 15 seconds
    },

    // Confusion States
    states: {
        NONE: 'none',
        MILD: 'mild',
        MODERATE: 'moderate',
        SUSTAINED: 'sustained'
    },

    // Zone Definitions (will be populated by zones.js)
    zones: {},

    // Gaze Tracking Settings
    gaze: {
        // Buffer size for gaze points (rolling window)
        bufferSize: 100,
        // Smoothing factor (0-1, higher = more smoothing)
        smoothingFactor: 0.7,
        // Minimum confidence threshold (0-1)
        minConfidence: 0.5,
        // Calibration points
        calibrationPoints: 9
    },

    // UI Response Settings
    ui: {
        // Delay before showing tooltip (ms)
        tooltipDelay: 1000,
        // Animation duration (ms)
        animationDuration: 300,
        // Auto-expand sections on confusion
        autoExpand: true
    },

    // Privacy Settings
    privacy: {
        // Process locally only
        localOnly: true,
        // No data persistence
        persistData: false
    }
};

