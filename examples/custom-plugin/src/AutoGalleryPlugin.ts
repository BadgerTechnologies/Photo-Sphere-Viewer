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

export type AutoGalleryConfig = {
    rules: AutoGalleryRule[];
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

    constructor(viewer: Viewer, private readonly config: AutoGalleryConfig) {
        super(viewer);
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
                    const { start, end, minPitch, maxPitch } = candidate.overlap;
                    const pitch = event.position.pitch;
                    const horizontal = this.viewer.state.hFov * Math.PI / 360;
                    const vertical = this.viewer.state.vFov * Math.PI / 360;
                    const radius = Math.atan(Math.hypot(Math.tan(horizontal), Math.tan(vertical)));
                    const reachesPole = Math.abs(pitch) + radius >= Math.PI / 2;
                    const margin = reachesPole ? Math.PI : Math.asin(Math.sin(radius) / Math.cos(pitch));
                    const padding = Math.PI / 180;
                    const width = end - start;
                    const positionInOverlap = ((yaw - start) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
                    const safe = !reachesPole && width > 2 * (margin + padding)
                        && pitch - radius >= minPitch && pitch + radius <= maxPitch;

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

                    targetYaw = candidate.direction === 'increasing'
                        ? end - margin - padding
                        : start + margin + padding;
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
