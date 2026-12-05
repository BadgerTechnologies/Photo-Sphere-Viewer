import type { PanoramaOptions, PluginConstructor, Viewer } from '@photo-sphere-viewer/core';
import { AbstractPlugin, events, utils } from '@photo-sphere-viewer/core';

export type AutoGalleryRule = {
    from: string;
    to: string;
    yaw: number;
    direction: 'increasing' | 'decreasing';
    options?: PanoramaOptions;
    overlap?: {
        start: number;
        end: number;
        minPitch: number;
        maxPitch: number;
    };
};

export type TransitionPolicy = {
    hysteresisDegrees: number;
    horizontalMarginDegrees: number;
    coveragePolicy: 'horizontal-only' | 'vertical-only' | 'horizontal-and-vertical' | 'allow-gaps';
    fastPanPolicy: 'block-overshoot' | 'warn-overshoot' | 'allow-overshoot';
    marginPitchDegrees: number;
    thresholdMode: 'overlap-center' | 'overlap-edge';
    fixedZoomMaxFov: number | null;
    deriveMaxFovFromOverlap: boolean;
};

export type AutoGalleryConfig = {
    rules: AutoGalleryRule[];
    transitionPolicy?: Partial<TransitionPolicy>;
};

export class AutoGalleryPlugin extends AbstractPlugin {
    static override readonly id = 'auto-gallery';

    private panorama?: string;
    private previousYaw?: number;
    private loading = false;
    private automaticLoad = false;
    private warned = false;

    static withConfig(config: AutoGalleryConfig): [PluginConstructor, AutoGalleryConfig] {
        return [AutoGalleryPlugin, config];
    }

    private readonly policy: TransitionPolicy;

    constructor(viewer: Viewer, private readonly config: AutoGalleryConfig) {
        super(viewer);
        this.policy = {
            hysteresisDegrees: 1,
            horizontalMarginDegrees: 0,
            coveragePolicy: 'horizontal-and-vertical',
            fastPanPolicy: 'allow-overshoot',
            marginPitchDegrees: 0,
            thresholdMode: 'overlap-center',
            fixedZoomMaxFov: null,
            deriveMaxFovFromOverlap: false,
            ...config.transitionPolicy,
        };
    }

    updateTransitionPolicy(
        options: Partial<Pick<TransitionPolicy, 'hysteresisDegrees' | 'thresholdMode'>>,
    ): TransitionPolicy {
        const validatedOptions = { ...options };
        if (options.thresholdMode !== undefined
            && !['overlap-center', 'overlap-edge'].includes(options.thresholdMode)) {
            throw new Error('The transition threshold mode is invalid.');
        }

        if (options.hysteresisDegrees !== undefined) {
            const overlapWidths = this.config.rules
                .filter(rule => rule.overlap)
                .map(rule => (rule.overlap.end - rule.overlap.start) * 180 / Math.PI);
            const maximum = overlapWidths.length ? Math.max(0, Math.min(...overlapWidths)) : 360;
            if (!Number.isFinite(options.hysteresisDegrees)
                || options.hysteresisDegrees < 0
                || options.hysteresisDegrees > maximum + 0.000001) {
                throw new Error(`Hysteresis must be from 0 to ${maximum.toFixed(1)} degrees for this gallery.`);
            }
            validatedOptions.hysteresisDegrees = Math.min(options.hysteresisDegrees, maximum);
        }

        Object.assign(this.policy, validatedOptions);
        return { ...this.policy };
    }

    override init() {
        super.init();
        this.viewer.addEventListener(events.PanoramaLoadEvent.type, this);
        this.viewer.addEventListener(events.PanoramaLoadedEvent.type, this);
        this.viewer.addEventListener(events.PanoramaErrorEvent.type, this);
        this.viewer.addEventListener(events.PositionUpdatedEvent.type, this);
    }

    override destroy() {
        this.viewer.removeEventListener(events.PanoramaLoadEvent.type, this);
        this.viewer.removeEventListener(events.PanoramaLoadedEvent.type, this);
        this.viewer.removeEventListener(events.PanoramaErrorEvent.type, this);
        this.viewer.removeEventListener(events.PositionUpdatedEvent.type, this);
        super.destroy();
    }

    handleEvent(event: Event) {
        if (event instanceof events.PanoramaLoadEvent) {
            this.loading = true;
        } else if (event instanceof events.PanoramaLoadedEvent) {
            this.panorama = event.data.panorama;
            this.previousYaw = this.viewer.getPosition().yaw;
            this.loading = false;
            this.warned = false;
        } else if (event instanceof events.PanoramaErrorEvent) {
            this.loading = false;
        } else if (event instanceof events.PositionUpdatedEvent) {
            const yaw = event.position.yaw;
            const previousYaw = this.previousYaw;
            this.previousYaw = yaw;

            if (previousYaw === undefined || this.loading || this.automaticLoad) {
                return;
            }

            const movement = utils.getShortestArc(previousYaw, yaw);
            const rule = this.config.rules.find((candidate) => {
                if (candidate.from !== this.panorama || (
                    candidate.direction === 'increasing' ? movement <= 0 : movement >= 0
                )) {
                    return false;
                }

                let targetYaw = candidate.yaw;
                if (candidate.overlap) {
                    const { start, end } = candidate.overlap;
                    const overshot = candidate.direction === 'increasing'
                        ? yaw > end
                        : yaw < start;
                    if (overshot && this.policy.fastPanPolicy === 'block-overshoot') {
                        return false;
                    }
                    if (overshot && this.policy.fastPanPolicy === 'warn-overshoot'
                        && !this.warned) {
                        this.warned = true;
                        this.viewer.notification.show({
                            id: 'auto-gallery-fast-pan',
                            content: 'Automatic switch crossed beyond the overlap edge.',
                            timeout: 5000,
                        });
                    }
                    const { minPitch, maxPitch } = candidate.overlap;
                    const pitch = event.position.pitch;
                    const horizontal = this.viewer.state.hFov * Math.PI / 360;
                    const radius = this.viewer.state.vFov * Math.PI / 360;
                    const reachesPole = Math.abs(pitch) + radius >= Math.PI / 2;
                    const viewportMargin = reachesPole
                        ? Math.PI
                        : Math.asin(Math.sin(horizontal) / Math.cos(pitch));
                    const fixedHorizontalMargin = this.policy.horizontalMarginDegrees * Math.PI / 180;
                    const thresholdMargin = viewportMargin + fixedHorizontalMargin;
                    const pitchMargin = this.policy.marginPitchDegrees * Math.PI / 180;
                    const width = end - start;
                    const positionInOverlap = ((yaw - start) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);

                    const horizontalSafe = !reachesPole
                        && width > 2 * fixedHorizontalMargin;
                    const verticalSafe = !reachesPole
                        && pitch - radius >= minPitch - pitchMargin
                        && pitch + radius <= maxPitch + pitchMargin;
                    const safe = this.policy.coveragePolicy === 'allow-gaps'
                        || (this.policy.coveragePolicy === 'horizontal-only' && horizontalSafe)
                        || (this.policy.coveragePolicy === 'vertical-only' && verticalSafe)
                        || (this.policy.coveragePolicy === 'horizontal-and-vertical' && horizontalSafe && verticalSafe);

                    if (!safe) {
                        if (!this.warned && (width <= 0 || positionInOverlap <= width)) {
                            this.warned = true;
                            this.viewer.notification.show({
                                id: 'auto-gallery-overlap',
                                content: 'Not enough image overlap at this view. Zoom in or adjust the view.',
                                timeout: 5000,
                            });
                        }
                        return false;
                    }

                    const hysteresis = this.policy.hysteresisDegrees * Math.PI / 180;
                    const halfHysteresis = hysteresis / 2;
                    if (this.policy.thresholdMode === 'overlap-center') {
                        const midpoint = (start + end) / 2;
                        targetYaw = candidate.direction === 'increasing'
                            ? midpoint + halfHysteresis
                            : midpoint - halfHysteresis;
                    } else {
                        targetYaw = candidate.direction === 'increasing'
                            ? end - thresholdMargin - halfHysteresis
                            : start + thresholdMargin + halfHysteresis;
                    }
                    this.warned = false;
                }

                const threshold = utils.getShortestArc(previousYaw, targetYaw);
                return candidate.direction === 'increasing'
                    ? threshold > 0 && threshold <= movement
                    : threshold < 0 && threshold >= movement;
            });

            if (rule) {
                this.automaticLoad = true;
                void this.viewer.setPanorama(rule.to, rule.options).catch((): undefined => undefined).finally(() => {
                    this.automaticLoad = false;
                });
            }
        }
    }
}
