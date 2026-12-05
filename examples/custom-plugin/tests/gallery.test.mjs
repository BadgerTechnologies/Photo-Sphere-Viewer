import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { overlapToMaxFov, prepareGallery } from '../gallery-config.mjs';

const require = createRequire(import.meta.url);
const { events } = require('@photo-sphere-viewer/core');
const { AutoGalleryPlugin } = require('../dist/index.cjs');
const baseUrl = 'http://localhost/config/gallery.json';
const panoData = {
    fullWidth: 3600,
    fullHeight: 1800,
    croppedWidth: 2400,
    croppedHeight: 1200,
    croppedX: 600,
    croppedY: 300,
};

function makeImages(headings) {
    return headings.map((heading, index) => ({
        id: `image-${index}`,
        panorama: `${index}.jpg`,
        headingDegrees: heading,
        hfovDegrees: 240,
        panoData,
    }));
}

class FakeViewer extends EventTarget {
    state = { hFov: 60, vFov: 40 };
    position = { yaw: 0, pitch: 0 };
    calls = [];
    warnings = [];
    notification = { show: warning => this.warnings.push(warning) };

    getPosition() {
        return this.position;
    }

    setPanorama(panorama, options) {
        this.calls.push({ panorama, options });
        return Promise.resolve(true);
    }

    move(yaw, pitch = 0) {
        this.position = { yaw, pitch };
        this.dispatchEvent(new events.PositionUpdatedEvent(this.position));
    }
}

test('creates circular rules and resolves paths relative to the JSON', () => {
    for (const headings of [[0, 180], [0, 120, 240], [0, 90, 180, 270]]) {
        const { images, rules } = prepareGallery({ images: makeImages(headings) }, baseUrl);
        assert.equal(rules.length, images.length * 2);
        assert.equal(images[0].panorama, 'http://localhost/config/0.jpg');
        assert.equal(rules[0].to, images[1].panorama);
        assert.equal(rules[1].to, images.at(-1).panorama);
        assert.equal(rules[0].options.panoData({ width: 2400, height: 1200 }).croppedWidth, 2400);
    }
});

test('derives maximum vertical FOV from overlap', () => {
    assert.ok(overlapToMaxFov(104.776, 0, 16 / 9) > 60);
    assert.ok(overlapToMaxFov(104.776, 0, 16 / 9)
        > overlapToMaxFov(104.776, 10, 16 / 9));
    assert.throws(() => overlapToMaxFov(0, 0, 16 / 9), /overlap/);
});

test('returns and validates transition policy', () => {
    const config = {
        transitionPolicy: {
            hysteresisDegrees: 2,
            horizontalMarginDegrees: 0,
            fixedZoomMaxFov: null,
            coveragePolicy: 'horizontal-only',
            fastPanPolicy: 'allow-overshoot',
            marginPitchDegrees: 0,
            thresholdMode: 'overlap-center',
            deriveMaxFovFromOverlap: false,
        },
        images: makeImages([0, 180]),
    };
    const gallery = prepareGallery(config, baseUrl);
    assert.equal(gallery.transitionPolicy.hysteresisDegrees, 2);
    assert.equal(gallery.transitionPolicy.coveragePolicy, 'horizontal-only');
    assert.equal(gallery.transitionPolicy.deriveMaxFovFromOverlap, false);
    assert.ok(gallery.minimumOverlapDegrees > 0);

    const omitted = prepareGallery({ images: makeImages([0, 180]) }, baseUrl);
    assert.equal(omitted.transitionPolicy.deriveMaxFovFromOverlap, false);

    assert.throws(() => prepareGallery({
        ...config,
        transitionPolicy: { ...config.transitionPolicy, coveragePolicy: 'invalid' },
    }, baseUrl), /coveragePolicy/);
});

test('updates runtime threshold settings within the minimum overlap', () => {
    const { rules } = prepareGallery({ images: makeImages([0, 120, 240]) }, baseUrl);
    const plugin = new AutoGalleryPlugin(new FakeViewer(), { rules });
    const updated = plugin.updateTransitionPolicy({
        thresholdMode: 'overlap-edge',
        hysteresisDegrees: 10,
    });

    assert.equal(updated.thresholdMode, 'overlap-edge');
    assert.equal(updated.hysteresisDegrees, 10);
    assert.ok(Math.abs(plugin.updateTransitionPolicy({ hysteresisDegrees: 120 }).hysteresisDegrees - 120) < 0.000001);
    assert.throws(() => plugin.updateTransitionPolicy({ hysteresisDegrees: 121 }), /0 to 120\.0 degrees/);
    assert.throws(() => plugin.updateTransitionPolicy({ thresholdMode: 'invalid' }), /threshold mode/);
});

test('accepts one complete panorama without transitions', () => {
    const fullData = {
        fullWidth: 3600, fullHeight: 1800, croppedWidth: 3600,
        croppedHeight: 1800, croppedX: 0, croppedY: 0,
    };
    const image = { ...makeImages([0])[0], hfovDegrees: 360, panoData: fullData };
    assert.equal(prepareGallery({ images: [image] }, baseUrl).rules.length, 0);
});

test('rejects invalid crops, poses, and heading order', () => {
    const images = makeImages([0, 120, 240]);
    assert.throws(() => prepareGallery({ images: [images[0], images[0]] }, baseUrl), /unique/);
    assert.throws(() => prepareGallery({ images: [images[0], images[2], images[1]] }, baseUrl), /order/);
    assert.throws(() => prepareGallery({ images: [{ ...images[0], hfovDegrees: 300 }] }, baseUrl), /wider/);
    assert.throws(() => prepareGallery({ images: [{ ...images[0], panoData: { ...panoData, posePitch: 10 } }] }, baseUrl), /pose/);
    assert.throws(() => prepareGallery({ images: [{ ...images[0], id: 'unsafe"id' }] }, baseUrl), /id/);
});

test('escapes image names used by the viewer', () => {
    const image = { ...makeImages([0])[0], name: '<img src=x>' };
    const { images } = prepareGallery({ images: [image] }, baseUrl);
    assert.equal(images[0].name, '&lt;img src=x&gt;');
    assert.equal(images[0].options.caption, '&lt;img src=x&gt;');
});

test('rejects image dimensions that do not match the declared crop', () => {
    const { images } = prepareGallery({ images: makeImages([0]) }, baseUrl);
    assert.throws(() => images[0].options.panoData({ width: 1200, height: 600 }), /dimensions/);
});

test('switches near the edge of a safe overlap with destination panoData', () => {
    const { images, rules } = prepareGallery({ images: makeImages([0, 120, 240]) }, baseUrl);
    const viewer = new FakeViewer();
    const plugin = new AutoGalleryPlugin(viewer, { rules });
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[0].panorama }));

    const midpoint = (rules[0].overlap.start + rules[0].overlap.end) / 2;
    const halfHysteresis = Math.PI / 360;
    const threshold = midpoint + halfHysteresis;
    viewer.move(threshold - 0.01);
    assert.equal(viewer.calls.length, 0);
    viewer.move(threshold + 0.005);
    assert.equal(viewer.calls.length, 1);
    assert.equal(viewer.calls[0].panorama, images[1].panorama);
    assert.equal(viewer.calls[0].options.panoData({ width: 2400, height: 1200 }).croppedWidth, 2400);
    plugin.destroy();
});

test('switches back at the opposite edge of the overlap', () => {
    const { images, rules } = prepareGallery({ images: makeImages([0, 120, 240]) }, baseUrl);
    const viewer = new FakeViewer();
    const plugin = new AutoGalleryPlugin(viewer, { rules });
    const rule = rules.find(candidate => candidate.from === images[1].panorama && candidate.direction === 'decreasing');
    const midpoint = (rule.overlap.start + rule.overlap.end) / 2;
    const halfHysteresis = Math.PI / 360;
    const threshold = midpoint - halfHysteresis;
    viewer.position.yaw = threshold + 0.01;
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[1].panorama }));
    viewer.move(threshold - 0.005);
    assert.equal(viewer.calls.length, 1);
    assert.equal(viewer.calls[0].panorama, images[0].panorama);
    plugin.destroy();
});

test('does not warn just for entering an overlap', () => {
    const { images, rules } = prepareGallery({ images: makeImages([0, 120, 240]) }, baseUrl);
    const viewer = new FakeViewer();
    const plugin = new AutoGalleryPlugin(viewer, { rules });
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[0].panorama }));
    viewer.move(0.01);
    assert.equal(viewer.warnings.length, 0);
    assert.equal(viewer.calls.length, 0);
    plugin.destroy();
});

test('warns and does not switch when the horizontal margin exceeds overlap', () => {
    const { images, rules, transitionPolicy } = prepareGallery({
        transitionPolicy: { horizontalMarginDegrees: 70 },
        images: makeImages([0, 120, 240]),
    }, baseUrl);
    const viewer = new FakeViewer();
    viewer.state = { hFov: 120, vFov: 90 };
    const plugin = new AutoGalleryPlugin(viewer, { rules, transitionPolicy });
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[0].panorama }));
    viewer.move(Math.PI / 3);
    assert.equal(viewer.calls.length, 0);
    assert.equal(viewer.warnings.length, 1);
    plugin.destroy();
});

test('warns and does not switch when adjacent images have a gap', () => {
    const configImages = makeImages([0, 180]).map(image => ({ ...image, hfovDegrees: 120 }));
    const { images, rules } = prepareGallery({ images: configImages }, baseUrl);
    const viewer = new FakeViewer();
    const plugin = new AutoGalleryPlugin(viewer, { rules });
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[0].panorama }));
    viewer.move(0.01);
    assert.equal(viewer.calls.length, 0);
    assert.equal(viewer.warnings.length, 1);
    plugin.destroy();
});

test('switches when a movement skips past the safe part of an overlap', () => {
    const { images, rules } = prepareGallery({ images: makeImages([0, 120, 240]) }, baseUrl);
    const viewer = new FakeViewer();
    const plugin = new AutoGalleryPlugin(viewer, { rules });
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[0].panorama }));
    const midpoint = (rules[0].overlap.start + rules[0].overlap.end) / 2;
    const halfHysteresis = Math.PI / 360;
    const threshold = midpoint + halfHysteresis;
    viewer.move(threshold + 0.1);
    assert.equal(viewer.calls.length, 1);
    assert.equal(viewer.calls[0].panorama, images[1].panorama);
    assert.equal(viewer.warnings.length, 0);
    plugin.destroy();
});

test('switches on a fast reverse movement beyond the safe overlap', () => {
    const { images, rules } = prepareGallery({ images: makeImages([0, 120, 240]) }, baseUrl);
    const viewer = new FakeViewer();
    const plugin = new AutoGalleryPlugin(viewer, { rules });
    const rule = rules.find(candidate => candidate.from === images[1].panorama && candidate.direction === 'decreasing');
    const midpoint = (rule.overlap.start + rule.overlap.end) / 2;
    const halfHysteresis = Math.PI / 360;
    const threshold = midpoint - halfHysteresis;
    viewer.position.yaw = threshold + 0.01;
    plugin.init();
    viewer.dispatchEvent(new events.PanoramaLoadedEvent({ panorama: images[1].panorama }));
    viewer.move(threshold - 0.1);
    assert.equal(viewer.calls.length, 1);
    assert.equal(viewer.calls[0].panorama, images[0].panorama);
    assert.equal(viewer.warnings.length, 0);
    plugin.destroy();
});
