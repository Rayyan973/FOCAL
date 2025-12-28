const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {chromium} = require('playwright');
const serve = require('../server');

const server = http.createServer(serve);
let browser, url;

before(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    url = 'http://localhost:' + server.address().port;
    browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader']
    });
});

after(async () => {
    server.close();
    await browser?.close();
});

async function checkout(t) {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}});
    const errors = [];
    page.setDefaultTimeout(7000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('request', req => {
        if(!req.url().startsWith(url+'/')) errors.push(req.url());
    });
    t.after(async () => {
        await page.close();
        assert.deepEqual(errors, []);
    });
    const response = await page.goto(url);
    assert.equal(response.status(), 200);
    return page;
}

function fakeCamera() {
    const samples = [];
    window.webgazer = {
        saveDataAcrossSessions(value) {
            if(value) throw new Error('persistence enabled');
            this.private = true;
        },
        setRegression() {},
        setTracker() {},
        showPredictionPoints() {},
        showVideoPreview() {},
        removeMouseEventListeners() {},
        setGazeListener(listener) {
            this.send = listener;
        },
        async begin() {
            if(!this.private) throw new Error('missing privacy setting');
            const video = document.createElement('video');
            video.srcObject = await navigator.mediaDevices.getUserMedia({video: true});
            document.body.appendChild(video);
        },
        getRegression() {
            return [{getData: () => samples}];
        },
        recordScreenPosition(x, y) {
            if(this.noEyes) return;
            samples.push([x, y]);
            setTimeout(() => this.send(this.flat ? {x: 0, y: 0} : {x, y}), 10);
        },
        pause() {},
        resume() {},
        end() {}
    };
}

async function calibrate(page, flat = false) {
    await page.route('**/webgazer.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: '(' + fakeCamera.toString() + ')()'
    }));
    await page.click('#consentAccept');
    await page.waitForSelector('#calibrationDot');
    await page.evaluate(() => gazeTracker.camera.noEyes = true);
    await page.click('#calibrationDot');
    assert.match(await page.textContent('#instructions'), /No eyes/);
    await page.evaluate(flat => {
        gazeTracker.camera.noEyes = false;
        gazeTracker.camera.flat = flat;
    }, flat);
    for(let i=0; i<9; i++) await page.click('#calibrationDot');
    await page.waitForSelector('#focalCalibrationOverlay', {state: 'hidden'});
}

test('opt out, validate terms and promo, complete once and check analytics', async t => {
    const page = await checkout(t);
    assert.equal((await page.request.get(url+'/.git/config')).status(), 404);
    assert.equal((await page.request.get(url+'/unknown')).status(), 404);
    await page.click('#consentDecline');
    assert.equal(page.frames().length, 1);
    assert.ok(await page.isDisabled('#submitButton'));
    await page.click('#termsLink');
    assert.ok(await page.isVisible('#termsText'));
    assert.ok(await page.isDisabled('#submitButton'));
    await page.click('#feeBreakdownHeader');
    assert.ok(await page.isVisible('#feeBreakdownContent'));
    await page.fill('#promoCode', 'bad');
    await page.click('#applyPromo');
    assert.equal(await page.textContent('#totalAmount'), '$35.19');
    await page.fill('#promoCode', ' save20 ');
    await page.click('#applyPromo');
    assert.equal(await page.textContent('#feeTotal'), '$28.15');
    assert.match(await page.textContent('#submitButton'), /28.15/);
    await page.check('#termsCheckbox');
    await page.click('#submitButton');
    assert.ok(await page.isDisabled('#submitButton'));
    await page.click('#dashboardToggle');
    assert.equal(await page.textContent('#completionStatus'), 'Completed');
    assert.equal(await page.textContent('#confusionEvents'), '0');
});

test('permission denied, unavailable library and cancelled setup allow retry', async t => {
    const page = await checkout(t);
    await page.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError'); };
    });
    await page.click('#consentAccept');
    await page.waitForSelector('#notice:not(:empty)');
    assert.match(await page.textContent('#notice'), /denied/);
    assert.equal(page.frames().length, 1);
    await page.click('#trackingIndicator');
    await page.route('**/webgazer.js', route => route.abort());
    await page.click('#consentAccept');
    await page.waitForSelector('#notice:not(:empty)');
    assert.match(await page.textContent('#notice'), /WebGazer unavailable/);
    await page.click('#trackingIndicator');
    await page.evaluate(() => {
        document.getElementById('consentAccept').click();
        document.getElementById('cancelSetup').click();
    });
    assert.equal(page.frames().length, 1);
    await page.check('#termsCheckbox');
    await page.click('#submitButton');
    assert.equal(await page.textContent('#completionStatus'), 'Completed');
});

test('real WebGazer and local MediaPipe load with a faceless test stream', async t => {
    const page = await checkout(t);
    const assets = [];
    page.on('response', response => {
        if(response.url().includes('mediapipe/')) assets.push([response.url(), response.status()]);
    });
    page.on('console', msg => {
        if(msg.type() === 'error') t.diagnostic(msg.text().slice(0, 180));
    });
    await page.click('#consentAccept');
    await page.waitForSelector('#calibrationDot, #notice:not(:empty)', {timeout: 35000});
    assert.equal(await page.textContent('#notice'), '');
    assert.ok(assets.some(([name]) => name.endsWith('.wasm')));
    assert.ok(assets.every(([,status]) => status === 200));
    assert.equal(await page.evaluate(() => gazeTracker.camera.params.saveDataAcrossSessions), false);
    await page.click('#calibrationDot');
    assert.match(await page.textContent('#instructions'), /No eyes/);
    await page.evaluate(() => window.testTrack = gazeTracker.track);
    await page.click('#cancelCalibration');
    assert.equal(await page.evaluate(() => testTrack.readyState), 'ended');
    assert.equal(await page.textContent('#trackingStatus'), 'Inactive');
    assert.equal(page.frames().length, 1);
});

test('reject constant predictions, time out, then retry and release camera', async t => {
    const page = await checkout(t);
    await calibrate(page, true);
    assert.match(await page.textContent('#notice'), /did not move/);
    await page.click('#trackingIndicator');
    await page.evaluate(() => FOCAL_CONFIG.gaze.calibrationTimeout = 150);
    await page.click('#consentAccept');
    await page.waitForSelector('#notice:not(:empty)');
    assert.match(await page.textContent('#notice'), /timed out/);
    await page.click('#trackingIndicator');
    await page.evaluate(() => FOCAL_CONFIG.gaze.calibrationTimeout = 60000);
    await calibrate(page);
    await page.evaluate(() => window.testTrack = gazeTracker.track);
    await page.click('#disableTracking');
    assert.equal(await page.evaluate(() => testTrack.readyState), 'ended');
    assert.equal(page.frames().length, 1);
});

test('calibrated gaze, live help, dashboard, pause, resume and completion', async t => {
    const page = await checkout(t);
    await calibrate(page);
    assert.equal(await page.textContent('#trackingStatus'), 'Active');
    const result = await page.evaluate(() => {
        const camera = gazeTracker.camera;
        camera.send({x: 1, y: 1, confidence: 0.1});
        camera.send({x: 1, y: Infinity});
        camera.send({x: -5, y: 100});
        const initial = analytics.gazeHeatmap.length;
        const el = document.querySelector('[data-zone="TOTAL_SUMMARY"]');
        const rect = el.getBoundingClientRect();
        let now = Date.now();
        Date.now = () => now;
        FOCAL_CONFIG.ui.tooltipDelay = 0;
        window.dwell = seconds => {
            for(let i=0; i<seconds; i++) {
                now += 1000;
                camera.send({x: rect.left+30, y: rect.top+20});
            }
        };
        dwell(6);
        return initial;
    });
    assert.equal(result, 0);
    await page.waitForSelector('#confusionTooltip');
    assert.ok(await page.isVisible('.summary-total.confusion-highlight'));
    await page.evaluate(() => dwell(5));
    assert.ok(await page.isVisible('#feeBreakdownContent'));
    assert.ok(await page.isVisible('#summaryPanel'));
    await page.evaluate(() => dwell(5));
    assert.ok(await page.isVisible('#helpChatbot'));
    await page.click('#faqHelp');
    assert.match(await page.textContent('#chatReply'), /35.19/);
    await page.click('#closeChatbot');
    await page.click('#dashboardToggle');
    assert.equal(await page.textContent('#trackingStatus'), 'Paused');
    assert.equal(await page.textContent('#confusionEvents'), '3');
    assert.equal(await page.textContent('#interventionsShown'), '3');
    assert.equal(await page.locator('#timeline li').count(), 3);
    assert.match(await page.textContent('#zoneMetrics'), /15.0s/);
    assert.ok(await page.evaluate(() => {
        const canvas = document.getElementById('heatmapCanvas');
        return canvas.getContext('2d').getImageData(0, 0, 800, 400).data.some(v => v) &&
            analytics.metricsChart.data.datasets[0].data.join() === '1,2,3';
    }));
    await page.click('#liveHeatmap');
    await page.evaluate(() => dwell(2));
    assert.equal(await page.evaluate(() => analytics.gazeHeatmap.length), 18);
    assert.equal(await page.evaluate(() => confusionDetector.lastZone), null);
    await page.click('#liveHeatmap');
    await page.click('#closeDashboard');
    assert.equal(await page.evaluate(() => gazeTracker.track.enabled), false);
    await page.evaluate(() => dwell(1));
    assert.equal(await page.evaluate(() => analytics.gazeHeatmap.length), 18);
    await page.click('#trackingIndicator');
    assert.equal(await page.textContent('#trackingStatus'), 'Active');
    await page.check('#termsCheckbox');
    await page.click('#submitButton');
    assert.equal(await page.textContent('#completionStatus'), 'Completed');
    assert.equal(page.frames().length, 1);
});

test('scrolled and expanded zones match the viewport, stale tooltips stay closed', async t => {
    const page = await checkout(t);
    await page.setViewportSize({width: 390, height: 620});
    await page.click('#consentDecline');
    await page.click('#feeBreakdownHeader');
    assert.ok(await page.evaluate(() => {
        const checkout = document.querySelector('.checkout-container');
        return checkout.scrollWidth === checkout.clientWidth;
    }));
    await page.locator('#termsCheckbox').scrollIntoViewIfNeeded();
    const zone = await page.evaluate(() => {
        const rect = document.querySelector('#termsCheckbox').getBoundingClientRect();
        FOCAL_CONFIG.ui.tooltipDelay = 10;
        adaptiveUI.handleModerateConfusion('TERMS_TEXT');
        adaptiveUI.handleConfusionResolved({zone: 'TERMS_TEXT'});
        return zoneManager.getZoneAtPoint(rect.left+1, rect.top+1);
    });
    assert.equal(zone, 'TERMS_TEXT');
    assert.ok(await page.isVisible('#termsText'));
    await page.waitForTimeout(40);
    assert.ok(await page.isHidden('#confusionTooltip'));
});

test('train the installed WebGazer regression with synthetic eye patches', async t => {
    const page = await checkout(t);
    await page.route('**/webgazer.js', async route => {
        const response = await route.fetch();
        const script = await response.text();
        await route.fulfill({
            response,
            body: script + '\nwebgazer.tracker.TFFaceMesh.prototype.getEyePatches = ' + patches.toString()
        });
    });

    function patches() {
        const rect = parent.document.getElementById('calibrationDot').getBoundingClientRect();
        const x = Math.round(rect.x/100), y = Math.round(rect.y/100);
        const patch = new ImageData(16, 10);
        for(let i=0; i<160; i++) {
            const value = (i*(x+3) + (i%16)*y*13)%255;
            patch.data.set([value, value, value, 255], 4*i);
        }
        const eye = {patch, width: 16, height: 10};
        return {left: eye, right: eye};
    }

    await page.click('#consentAccept');
    await page.waitForSelector('#calibrationDot');
    for(let i=0; i<9; i++) {
        await page.waitForFunction(i => document.getElementById('instructions').textContent.startsWith('Point '+(i+1)), i);
        await page.click('#calibrationDot');
    }
    await page.waitForFunction(() => gazeTracker.isTracking || document.getElementById('notice').textContent);
    assert.equal(await page.textContent('#notice'), '');
    assert.equal(await page.evaluate(() => gazeTracker.camera.getRegression()[0].getData().length), 9);
    await page.waitForFunction(() => analytics.gazeHeatmap.length > 0);
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    await page.click('#trackingIndicator');
    await page.click('#trackingIndicator');
    await page.check('#termsCheckbox');
    await page.click('#submitButton');
    assert.equal(await page.textContent('#completionStatus'), 'Completed');
    assert.equal(await page.textContent('#confusionEvents'), '0');
});

test('hide, resume, unplug and retry without a surviving session', async t => {
    const page = await checkout(t);
    await calibrate(page);
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', {value: true, configurable: true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
    });
    assert.equal(await page.textContent('#trackingStatus'), 'Paused');
    await page.click('#trackingIndicator');
    await page.evaluate(() => gazeTracker.track.dispatchEvent(new Event('ended')));
    assert.match(await page.textContent('#notice'), /disconnected/);
    assert.equal(page.frames().length, 1);

    await page.click('#trackingIndicator');
    await calibrate(page);
    await page.evaluate(() => {
        FOCAL_CONFIG.privacy.eyeTrackingEnabled = false;
        gazeTracker.camera.send({x: 50, y: 50});
    });
    assert.equal(page.frames().length, 1);
    assert.equal(await page.evaluate(() => analytics.gazeHeatmap.length), 0);
});
