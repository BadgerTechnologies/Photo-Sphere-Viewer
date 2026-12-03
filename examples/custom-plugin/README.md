# Photo Sphere Viewer Custom Plugin

This is an example of how to implement, build and publish a custom plugin for Photo Sphere Viewer.

Features :

-   TypeScript
-   SCSS
-   custom button with SVG icon
-   custom events

For more informationn check https://photo-sphere-viewer.js.org/plugins/writing-a-plugin.html

## Automatic gallery navigation

The [demo](../plugin-auto-gallery.html) loads [gallery.json](gallery.json) and
passes its image metadata and calculated rules to `AutoGalleryPlugin`. The
plugin itself does not fetch the JSON, so another application can supply its
own data. See [GETTING_STARTED.md](GETTING_STARTED.md) for running the demo.

### JSON format

The file contains a `headingReference` label and an `images` array. The first
image is displayed initially. This example describes one cropped image; add
more image objects to navigate among them:

```json
{
	"headingReference": "north",
	"images": [
		{
			"id": "front",
			"name": "Front",
			"panorama": "../panoramas/front.jpg",
			"thumbnail": "../panoramas/front-thumb.jpg",
			"headingDegrees": 0,
			"hfovDegrees": 150,
			"panoData": {
				"fullWidth": 7200,
				"fullHeight": 3600,
				"croppedWidth": 3000,
				"croppedHeight": 1500,
				"croppedX": 2100,
				"croppedY": 1050
			}
		}
	]
}
```

- `headingReference`: optional description of the shared zero direction, such
	as `north`. This is a label; changing it does not rotate images.
- `images`: a nonempty array. With multiple images, list them in increasing
	circular heading order. Navigation wraps from the last image to the first.
- `id`: required unique identifier using letters, numbers, hyphens, or underscores.
- `name`: optional label displayed in the gallery and viewer.
- `panorama`: required unique URL or path to an equirectangular image.
- `thumbnail`: optional URL or path for the gallery thumbnail.
- `headingDegrees`: required heading of the center of the image's usable
	horizontal coverage, from 0 inclusive to 360 exclusive. Headings share the
	reference direction and increase in the viewer's yaw direction.
- `hfovDegrees`: required width of the usable horizontal coverage, in degrees,
	centered on `headingDegrees`. It must be greater than 0 and no greater than
	the horizontal extent described by `panoData`.
- `panoData`: required integer pixel dimensions and offsets. `fullWidth` and
	`fullHeight` describe the imaginary complete 360-by-180-degree panorama and
	must have a 2:1 ratio. `croppedWidth` and `croppedHeight` describe the actual
	image file; `croppedX` and `croppedY` locate it inside the full panorama.

Paths are resolved relative to the JSON file, not the HTML page. For example,
`../panoramas/front.jpg` in `examples/custom-plugin/gallery.json` refers to
`examples/panoramas/front.jpg`. Absolute HTTP(S) URLs also work when their
server permits the viewer to load the images. Use unique panorama paths.

The default JSON uses online 360-degree sample images and labels only 300 degrees
of each as usable to demonstrate switching; those sample headings and coverage
are not calibrated measurements. For one complete panorama, provide one image
with `hfovDegrees: 360`; no switching rules are created. Multiple images with
360-degree coverage are not supported by this prototype because they have no
coverage edge from which to calculate a switch.

### Alignment and switching

The prototype assumes a uniformly scaled equirectangular image. The usable HFOV
must be centered on the crop's horizontal center, and the entire vertical crop
must contain valid imagery. Any black padding or irregular invalid regions inside
the declared usable area are not detected. The image's actual dimensions must
match `croppedWidth` and `croppedHeight`; the viewer rejects the image if they
do not match.

The demo aligns the crop center with `headingDegrees` using a sphere correction.
Images must already be rectified for pitch and roll. Nonzero `panoData` pose
fields are not supported; the demo overrides embedded XMP pose values with zero.
It also cannot describe an off-center usable region or per-transition overrides.

For each image and direction, the demo calculates the overlap with its neighbor.
It switches near the far edge of that overlap and uses the opposite edge when
reversing direction. The check accounts conservatively for viewport size, zoom,
and pitch. If the overlap is insufficient, it warns and does not start the
automatic switch. Zoom in or adjust the view, then cross the threshold again
to retry. A fast pan that crosses the threshold can still switch after the view
has moved beyond the safe overlap, so missing areas may be visible.

This is a prototype, not a guarantee against showing missing pixels: it does
not detect black pixels, prevent panning beyond a crop, preload images, or
recheck the viewport while an image is loading. Fast motion, zoom changes during
loading, and manual gallery selections can still expose uncovered areas. Load
only trusted configuration and images.

After building the plugin, run `npm test` in this directory to check the JSON
preparation and automatic transition logic.
