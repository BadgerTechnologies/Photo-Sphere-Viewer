# Photo Sphere Viewer Custom Plugin

This is an example of how to implement, build and publish a custom plugin for Photo Sphere Viewer.

Features :

-   TypeScript
-   SCSS
-   custom button with SVG icon
-   custom events

For more informationn check https://photo-sphere-viewer.js.org/plugins/writing-a-plugin.html

## Automatic gallery navigation

`AutoGalleryPlugin` switches between string panorama URLs when the viewer crosses a
configured yaw angle. It can be used alongside `GalleryPlugin`, which updates its
active thumbnail when the panorama changes.

```ts
import { Viewer } from '@photo-sphere-viewer/core';
import { GalleryPlugin } from '@photo-sphere-viewer/gallery-plugin';
import { AutoGalleryPlugin } from 'photo-sphere-viewer-custom-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/gallery-plugin/index.css';

const first = '/panorama-1.jpg';
const second = '/panorama-2.jpg';

const viewer = new Viewer({
	container: 'viewer',
	panorama: first,
	plugins: [
		GalleryPlugin.withConfig({
			items: [
				{ id: 'first', panorama: first, thumbnail: '/thumbnail-1.jpg' },
				{ id: 'second', panorama: second, thumbnail: '/thumbnail-2.jpg' },
			],
		}),
		AutoGalleryPlugin.withConfig({
			rules: [
				{ from: first, to: second, yaw: Math.PI / 2, direction: 'increasing' },
				{ from: second, to: first, yaw: Math.PI / 2, direction: 'decreasing' },
			],
		}),
	],
});
```

Yaw angles are in radians, from `0` to `2 * Math.PI`. Rules apply only to the
currently loaded panorama. A crossing must move in the configured direction; merely
starting on an angle does not trigger a switch. If multiple rules match an update,
the first rule in the array wins. The plugin ignores crossings while a panorama is
loading or an automatic transition is in progress. Automatic loads use
`viewer.setPanorama`, so gallery item options and custom click handlers are not applied.

Install `@photo-sphere-viewer/gallery-plugin` separately when using the gallery.
