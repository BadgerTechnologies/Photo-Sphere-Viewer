const radians = degrees => degrees * Math.PI / 180;
const clockwiseDistance = (from, to) => (to - from + 360) % 360;
const escapeText = text => text.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;',
})[character]);

export function overlapToMaxFov(minimumOverlapDegrees, horizontalMarginDegrees, aspect) {
    if (!Number.isFinite(minimumOverlapDegrees) || minimumOverlapDegrees <= 0
        || !Number.isFinite(horizontalMarginDegrees) || horizontalMarginDegrees < 0
        || !Number.isFinite(aspect) || aspect <= 0) {
        throw new Error('The overlap FOV derivation needs a positive overlap, non-negative margin, and positive aspect ratio.');
    }

    const allowedHorizontalFov = Math.max(1, minimumOverlapDegrees - 2 * horizontalMarginDegrees);
    const verticalFov = 2 * Math.atan(
        Math.tan(allowedHorizontalFov * Math.PI / 360) / aspect
    ) * 180 / Math.PI;

    return Math.min(179, Math.max(30, verticalFov));
}

export function prepareGallery(config, configUrl) {
    const transitionPolicy = {
        hysteresisDegrees: 1,
        horizontalMarginDegrees: 0,
        fixedZoomMaxFov: null,
        coveragePolicy: 'horizontal-and-vertical',
        fastPanPolicy: 'allow-overshoot',
        marginPitchDegrees: 0,
        thresholdMode: 'overlap-center',
        deriveMaxFovFromOverlap: false,
        ...config.transitionPolicy,
    };

    const policyNumbers = ['hysteresisDegrees', 'horizontalMarginDegrees', 'marginPitchDegrees'];
    if (policyNumbers.some(field => !Number.isFinite(transitionPolicy[field]) || transitionPolicy[field] < 0)
        || (transitionPolicy.fixedZoomMaxFov !== null
            && (!Number.isFinite(transitionPolicy.fixedZoomMaxFov)
                || transitionPolicy.fixedZoomMaxFov <= 0
                || transitionPolicy.fixedZoomMaxFov >= 180))) {
        throw new Error('The transition policy needs non-negative numeric margins and a fixed zoom max FOV from 0 to 180 degrees.');
    }
    if (!['horizontal-only', 'vertical-only', 'horizontal-and-vertical', 'allow-gaps'].includes(transitionPolicy.coveragePolicy)) {
        throw new Error('The transition policy has an invalid coveragePolicy.');
    }
    if (typeof transitionPolicy.deriveMaxFovFromOverlap !== 'boolean') {
        throw new Error('The transition policy deriveMaxFovFromOverlap must be a boolean.');
    }
    if (!['overlap-center', 'overlap-edge'].includes(transitionPolicy.thresholdMode)) {
        throw new Error('The transition policy has an invalid thresholdMode.');
    }
    if (!['block-overshoot', 'warn-overshoot', 'allow-overshoot'].includes(transitionPolicy.fastPanPolicy)) {
        throw new Error('The transition policy has an invalid fastPanPolicy.');
    }

    if (config.headingConvention !== undefined && config.headingConvention !== 'clockwise-increasing') {
        throw new Error('Heading convention must be clockwise-increasing.');
    }

    if (!Array.isArray(config.images) || config.images.length === 0) {
        throw new Error('The gallery must contain at least one image.');
    }

    const identifiers = new Set();
    const panoramas = new Set();
    const images = config.images.map((image, index) => {
        if (typeof image.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(image.id) || identifiers.has(image.id)) {
            throw new Error(`Image ${index + 1} needs a unique id using letters, numbers, hyphens, or underscores.`);
        }
        identifiers.add(image.id);
        if (typeof image.panorama !== 'string' || !image.panorama) {
            throw new Error(`Image ${image.id} needs a panorama path.`);
        }
        if (image.name !== undefined && typeof image.name !== 'string') {
            throw new Error(`Image ${image.id} has an invalid name.`);
        }
        if (image.thumbnail !== undefined && typeof image.thumbnail !== 'string') {
            throw new Error(`Image ${image.id} has an invalid thumbnail path.`);
        }
        if (!Number.isFinite(image.headingDegrees) || image.headingDegrees < 0 || image.headingDegrees >= 360) {
            throw new Error(`Image ${image.id} needs a heading from 0 to less than 360 degrees.`);
        }
        if (!Number.isFinite(image.hfovDegrees) || image.hfovDegrees <= 0 || image.hfovDegrees > 360) {
            throw new Error(`Image ${image.id} needs an HFOV greater than 0 and at most 360 degrees.`);
        }

        const data = image.panoData;
        const fields = ['fullWidth', 'fullHeight', 'croppedWidth', 'croppedHeight', 'croppedX', 'croppedY'];
        if (!data || fields.some(field => !Number.isInteger(data[field]))) {
            throw new Error(`Image ${image.id} needs integer panoData dimensions and offsets.`);
        }
        if (data.fullWidth <= 0 || data.fullHeight <= 0 || data.fullWidth !== 2 * data.fullHeight
            || data.croppedWidth <= 0 || data.croppedHeight <= 0 || data.croppedX < 0 || data.croppedY < 0
            || data.croppedX + data.croppedWidth > data.fullWidth
            || data.croppedY + data.croppedHeight > data.fullHeight) {
            throw new Error(`Image ${image.id} has invalid panoData crop geometry.`);
        }
        if (image.hfovDegrees > 360 * data.croppedWidth / data.fullWidth + 0.000001) {
            throw new Error(`Image ${image.id} has an HFOV wider than its panoData crop.`);
        }
        if (['poseHeading', 'posePitch', 'poseRoll'].some(field => data[field] !== undefined && data[field] !== 0)) {
            throw new Error(`Image ${image.id} must not use a panoData pose in this prototype.`);
        }

        const panorama = new URL(image.panorama, configUrl).href;
        if (panoramas.has(panorama)) {
            throw new Error(`Image ${image.id} needs a unique panorama path.`);
        }
        panoramas.add(panorama);
        const cropCenter = (data.croppedX + data.croppedWidth / 2) / data.fullWidth * 360 - 180;
        const name = escapeText(image.name || image.id);
        const options = {
            panoData: (loadedImage) => {
                if (loadedImage.width !== data.croppedWidth || loadedImage.height !== data.croppedHeight) {
                    throw new Error(`Image ${image.id} dimensions do not match its panoData crop.`);
                }
                return { ...data, poseHeading: 0, posePitch: 0, poseRoll: 0 };
            },
            sphereCorrection: { pan: radians(cropCenter - image.headingDegrees), tilt: 0, roll: 0 },
            position: { yaw: radians(image.headingDegrees), pitch: 0 },
            caption: name,
        };

        return {
            ...image,
            name,
            panorama,
            thumbnail: image.thumbnail ? new URL(image.thumbnail, configUrl).href : undefined,
            options,
            minPitch: Math.PI / 2 - Math.PI * (data.croppedY + data.croppedHeight) / data.fullHeight,
            maxPitch: Math.PI / 2 - Math.PI * data.croppedY / data.fullHeight,
        };
    });

    if (images.length > 1) {
        if (images.some(image => image.hfovDegrees === 360)) {
            throw new Error('A full 360-degree image must be the only image in this prototype.');
        }
        const steps = images.map((image, index) =>
            clockwiseDistance(image.headingDegrees, images[(index + 1) % images.length].headingDegrees));
        if (steps.some(step => step === 0) || Math.abs(steps.reduce((sum, step) => sum + step, 0) - 360) > 0.000001) {
            throw new Error('Image headings must be unique and listed in increasing circular order.');
        }
    }

    const rules = images.length < 2
        ? []
        : images.flatMap((image, index) =>
                ['increasing', 'decreasing'].map((direction) => {
                    const nextIndex = direction === 'increasing'
                        ? (index + 1) % images.length
                        : (index - 1 + images.length) % images.length;
                    const next = images[nextIndex];
                    const distance = direction === 'increasing'
                        ? clockwiseDistance(image.headingDegrees, next.headingDegrees)
                        : -clockwiseDistance(next.headingDegrees, image.headingDegrees);
                    const nextHeading = image.headingDegrees + distance;
                    const start = Math.max(image.headingDegrees - image.hfovDegrees / 2, nextHeading - next.hfovDegrees / 2);
                    const end = Math.min(image.headingDegrees + image.hfovDegrees / 2, nextHeading + next.hfovDegrees / 2);

                    const { position, ...automaticOptions } = next.options;
                    return {
                        from: image.panorama,
                        to: next.panorama,
                        direction,
                        yaw: radians((start + end) / 2),
                        options: { ...automaticOptions, transition: false, showLoader: false },
                        overlap: {
                            start: radians(start),
                            end: radians(end),
                            minPitch: Math.max(image.minPitch, next.minPitch),
                            maxPitch: Math.min(image.maxPitch, next.maxPitch),
                        },
                    };
                }));

    const minimumOverlapDegrees = rules.length
        ? Math.min(...rules.map(rule => rule.overlap
            ? (rule.overlap.end - rule.overlap.start) * 180 / Math.PI
            : 360))
        : 360;

    return { images, rules, transitionPolicy, minimumOverlapDegrees };
}
