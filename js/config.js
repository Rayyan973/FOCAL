/**
 * FOCAL Configuration
 * --------------------------------------------------
 * Centralized configuration for gaze tracking,
 * confusion detection, adaptive UI behavior,
 * and privacy controls.
 *
 * This file MUST be loaded before:
 *  - zones.js
 *  - confusion-detector.js
 *  - adaptive-ui.js
 *  - main.js
 */

const FOCAL_CONFIG = {
    /* =====================================================
       CONFUSION DETECTION THRESHOLDS
       ===================================================== */
    thresholds: {
        /**
         * Total dwell time (ms) in a single zone
         * beyond which confusion may be inferred
         */
        dwellTime: 5000, // 5 seconds

        /**
         * Number of revisits to the same zone
         * indicating uncertainty or re-reading
         */
        revisitCount: 3,

        /**
         * Average saccade distance (px) over recent gaze points
         * Higher values indicate erratic scanning
         */
        saccadeDistance: 300,

        /**
         * Time between zone switches (ms)
         * Lower values indicate oscillation
         */
        oscillationTime: 2000,

        /**
         * Duration (ms) confusion must persist
         * before escalating to sustained confusion
         */
        sustainedConfusionDuration: 15000 // 15 seconds
    },

    /* =====================================================
       CONFUSION STATES
       IMPORTANT: MUST MATCH EXACT STRING VALUES
       USED IN ALL OTHER FILES
       ===================================================== */
    states: {
        NONE: 'NONE',
        MILD: 'MILD',
        MODERATE: 'MODERATE',
        SUSTAINED: 'SUSTAINED'
    },

    /* =====================================================
       ZONE REGISTRY
       Populated dynamically by zones.js
       ===================================================== */
    zones: {},

    /* =====================================================
       GAZE TRACKING SETTINGS
       ===================================================== */
    gaze: {
        /**
         * Number of recent gaze points retained
         * for smoothing and saccade calculation
         */
        bufferSize: 100,
        maxGap: 1500,
        setupTimeout: 30000,
        calibrationTimeout: 60000,

        /**
         * Exponential smoothing factor
         * Range: 0 (no smoothing) → 1 (heavy smoothing)
         */
        smoothingFactor: 0.7,

        /**
         * Minimum confidence score (0–1)
         * required to accept a gaze point
         */
        minConfidence: 0.5,

        /**
         * Number of calibration points
         * (typically 9 for quick calibration)
         */
        calibrationPoints: 9
    },

    /* =====================================================
       UI RESPONSE SETTINGS
       ===================================================== */
    ui: {
        /**
         * Delay before showing contextual tooltip (ms)
         */
        tooltipDelay: 1000,

        /**
         * UI animation duration (ms)
         */
        animationDuration: 300,

        /**
         * Whether expandable sections
         * auto-open during confusion
         */
        autoExpand: true
    },

    /* =====================================================
       VOICE ASSISTANT SETTINGS
       ===================================================== */
    voice: {
        /**
         * Enables browser-native speech synthesis
         * (No cloud, no external APIs)
         */
        enabled: true
    },

    /* =====================================================
       SUMMARISER SETTINGS
       ===================================================== */
    summariser: {
        /**
         * Enables extractive summaries
         * based on zone content
         */
        enabled: true
    },

    /* =====================================================
       PRIVACY & SECURITY SETTINGS
       ===================================================== */
    privacy: {
        /**
         * Ensures all processing is done locally
         * in the browser
         */
        localOnly: true,

        /**
         * Prevents storage of gaze or facial data
         */
        persistData: false,

        /**
         * Master kill-switch for eye tracking
         * (used by security panel)
         */
        eyeTrackingEnabled: true
    }
};
