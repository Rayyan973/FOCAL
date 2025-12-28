//times in ms, distances in viewport pixels
const FOCAL_CONFIG = {
    thresholds: {
        dwellTime: 5000,
        revisitCount: 3,
        saccadeDistance: 300, //average of the last five jumps
        oscillationTime: 2000,
        sustainedConfusionDuration: 15000
    },

    states: {
        NONE: 'NONE',
        MILD: 'MILD',
        MODERATE: 'MODERATE',
        SUSTAINED: 'SUSTAINED'
    },

    zones: {}, //filled by ZoneManager after layout
    gaze: {
        bufferSize: 100,
        maxGap: 1500,
        setupTimeout: 30000,
        calibrationTimeout: 60000,
        smoothingFactor: 0.7, //weight of the newest point
        minConfidence: 0.5,
        calibrationPoints: 9
    },

    ui: {
        tooltipDelay: 1000,
        animationDuration: 300,
        autoExpand: true
    },

    voice: {
        enabled: true
    },
    summariser: {
        enabled: true
    },

    privacy: {
        localOnly: true,
        persistData: false,
        eyeTrackingEnabled: true
    }
};
