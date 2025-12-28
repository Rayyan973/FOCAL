const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

function detector() {
    const context = vm.createContext({
        zoneManager: {
            getZoneAtPoint(x) {
                if(x < 0) return null;
                return x < 800 ? 'total' : 'terms';
            }
        }
    });
    for(const name of ['config', 'gaze-tracker', 'confusion-detector']) {
        vm.runInContext(readFileSync('js/'+name+'.js', 'utf8'), context);
    }
    return vm.runInContext('confusionDetector', context);
}

function gaze(d, x, timestamp) {
    d.processGaze({x, y: 100, timestamp});
}

test('count each interval once and escalate at 5, 10 and 15 seconds', () => {
    for(const step of [50, 250, 1000]) {
        const d = detector();
        const events = [];
        d.setOnConfusionDetected(e => events.push([e.timestamp, e.state]));
        for(let i=0; i<=16000; i+=step) gaze(d, 10, i);

        assert.equal(d.getZoneMetrics('total').totalDwellTime, 16000);
        assert.deepEqual(events, [[5000, 'MILD'], [10000, 'MODERATE'], [15000, 'SUSTAINED']]);
    }
});

test('resolve the original zone, exclude gaps, ignore invalid and old points', () => {
    const d = detector();
    let resolved;
    d.setOnConfusionResolved(e => resolved = e.zone);
    for(let i=0; i<=5000; i+=1000) gaze(d, 5, i);
    gaze(d, 900, 5100);
    assert.equal(resolved, 'total');
    assert.equal(d.getConfusionState(), 'NONE');

    gaze(d, -1, 5200);
    gaze(d, 5, 8000);
    gaze(d, NaN, 8100);
    gaze(d, 900, 7000);
    gaze(d, 5, 8200);
    gaze(d, 5, 16000);
    assert.equal(d.getZoneMetrics('total').totalDwellTime, 5200);
    assert.equal(d.getConfusionState(), 'NONE');
});

test('distinguish a single switch from an oscillation', () => {
    const d = detector();
    gaze(d, 10, 0);
    gaze(d, 900, 400);
    assert.equal(d.getConfusionState(), 'NONE');
    gaze(d, 10, 800);
    assert.equal(d.getConfusionState(), 'MODERATE');
    assert.ok(d.getConfusionEvents()[0].reasons.includes('Rapid zone switching'));
});

test('three revisits and five rapid distant jumps trigger independently', () => {
    const d = detector();
    for(let i=0; i<3; i++) {
        gaze(d, 0, i*1000);
        gaze(d, -1, i*1000+100);
    }
    gaze(d, 0, 3000);
    assert.equal(d.getZoneMetrics('total').revisitCount, 3);
    assert.equal(d.getConfusionState(), 'MILD');
    d.reset();

    for(let i=0; i<6; i++) gaze(d, (i%2)*600, i*150);
    assert.equal(d.getZoneMetrics('total').saccadeCount, 5);
    assert.equal(d.getConfusionState(), 'MILD');
});

test('raw mapping rejects degenerate fits and maps before smoothing', () => {
    const context = vm.createContext({innerWidth: 800, innerHeight: 600});
    for(const name of ['config', 'gaze-tracker']) {
        vm.runInContext(readFileSync('js/'+name+'.js', 'utf8'), context);
    }

    const tracker = vm.runInContext('gazeTracker', context);
    tracker.customCalibrationData = Array(9).fill({screenX: 1, screenY: 1, gazeX: 10, gazeY: 10});
    assert.equal(tracker.computeCalibrationModel(), false);
    tracker.customCalibrationData = [];
    for(let i=0; i<9; i++) {
        tracker.customCalibrationData.push({screenX: 2*i+10, screenY: 3*i+5, gazeX: i, gazeY: i});
    }
    assert.equal(tracker.computeCalibrationModel(), true);
    tracker.isCalibrated = true;
    tracker.startTracking();
    tracker.processGazeData({x: 10, y: 5});
    assert.equal(tracker.currentGaze.x, 30);
    tracker.processGazeData({x: 20, y: 15});
    assert.equal(tracker.currentGaze.x, 44);
    assert.equal(tracker.currentGaze.y, 41);
    for(let i=0; i<300; i++) tracker.processGazeData({x: 50, y: 50});
    assert.equal(tracker.gazeBuffer.length, 100);
});
