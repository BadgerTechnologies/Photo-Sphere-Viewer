import type { PluginConstructor, Viewer } from '@photo-sphere-viewer/core';
import { AbstractPlugin, events, utils } from '@photo-sphere-viewer/core';

export type AutoGalleryRule = {
    from: string;
    to: string;
    yaw: number;
    direction: 'increasing' | 'decreasing';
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
                const threshold = utils.getShortestArc(previousYaw, candidate.yaw);
                return candidate.from === this.panorama && (
                    candidate.direction === 'increasing'
                        ? movement > 0 && threshold > 0 && threshold <= movement
                        : movement < 0 && threshold < 0 && threshold >= movement
                );
            });

            if (rule) {
                this.automaticLoad = true;
                void this.viewer.setPanorama(rule.to).catch((): undefined => undefined).finally(() => {
                    this.automaticLoad = false;
                });
            }
        }
    }
}