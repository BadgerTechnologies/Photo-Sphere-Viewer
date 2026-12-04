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
	"headingConvention": "clockwise-increasing",
	"transitionPolicy": {
		"hysteresisDegrees": 2,
		"horizontalMarginDegrees": 0,
		"fixedZoomMaxFov": null,
		"coveragePolicy": "horizontal-and-vertical",
		"fastPanPolicy": "allow-overshoot",
		"marginPitchDegrees": 0,
		"thresholdMode": "overlap-center",
		"deriveMaxFovFromOverlap": false
	},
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
- `headingConvention`: optional direction convention. The only supported value
	is `clockwise-increasing`. When omitted, manifest headings are assumed to use
	that convention. Other values are rejected.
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

The optional root `transitionPolicy` object controls switching behavior:

```json
"transitionPolicy": {
  "hysteresisDegrees": 2,
  "horizontalMarginDegrees": 0,
  "fixedZoomMaxFov": null,
  "coveragePolicy": "horizontal-and-vertical",
  "fastPanPolicy": "allow-overshoot",
  "marginPitchDegrees": 0,
  "thresholdMode": "overlap-center"
}
```

- `hysteresisDegrees`: forward/reverse threshold gap. Default `1`.
- `horizontalMarginDegrees`: fixed margin inside overlap edges. Default `0`.
- `fixedZoomMaxFov`: optional vertical maximum-FOV limit. `null` uses PSV defaults.
- `coveragePolicy`: `horizontal-only`, `vertical-only`, `horizontal-and-vertical`,
  or `allow-gaps`. Default `horizontal-and-vertical`.
- `fastPanPolicy`: `block-overshoot`, `warn-overshoot`, or `allow-overshoot`.
  Default `allow-overshoot`.
- `marginPitchDegrees`: optional pitch tolerance for vertical coverage. Default `0`.
- `thresholdMode`: `overlap-center` or `overlap-edge`. Default `overlap-center`.
  Center mode switches near the midpoint of the shared overlap; edge mode keeps
  switches near the far edge after accounting for viewport margin.
- `deriveMaxFovFromOverlap`: optional boolean. If `true`, the demo derives maximum
  vertical FOV from the smallest pairwise overlap. If omitted or `false`, PSV's
  configured/default `maxFov` is preserved. `fixedZoomMaxFov` takes precedence
  over derivation. The derived value is based on the
  smallest pairwise overlap, minus twice `horizontalMarginDegrees`, converted
  from horizontal FOV to PSV's vertical `maxFov` using the viewport aspect ratio.
  When omitted, derivation is disabled and PSV's existing default is used.
  switches near the far edge after accounting for viewport margin.

When `transitionPolicy` is omitted or a field is omitted inside it, the viewer
uses these defaults for backward compatibility:

| Field                   | Default                   | Accepted values                                          |
| ----------------------- | ------------------------- | -------------------------------------------------------- |
| hysteresisDegrees       | `1`                       | non-negative number                                      |
| horizontalMarginDegrees | `0`                       | non-negative number                                      |
| fixedZoomMaxFov         | `null`                    | `null`, or vertical FOV greater than 0 and less than 180 |
| coveragePolicy          | `horizontal-and-vertical` | policy list above                                        |
| fastPanPolicy           | `allow-overshoot`         | policy list above                                        |
| marginPitchDegrees      | `0`                       | non-negative number                                      |
| thresholdMode           | `overlap-center`          | `overlap-center` or `overlap-edge`                       |
| deriveMaxFovFromOverlap | `false`                   | boolean                                                  |

Numeric fields use degrees. `fixedZoomMaxFov` is a vertical PSV FOV limit, not
an image or panorama HFOV. `null` preserves the viewer's configured default.

Unknown fields in the root or image objects are ignored by the current loader.
Recognized fields are validated; invalid values reject the manifest with an
error. The `debug` object is diagnostic metadata and is not used for switching,
heading conversion, or zoom limits.

The loader does not convert source headings. Exporters must provide
`headingDegrees` in clockwise-increasing form before writing the manifest.
Map yaw and mounting yaw must already be combined and converted as required.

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

### Local folder upload

The demo supports loading a complete gallery folder from the browser. Select the
folder that contains `gallery.json` and its relative panorama paths. Prefer this
layout:

```text
gallery/
├── gallery.json
├── thumbnails/
└── panoramas/
```

The manifest must be named `gallery.json`, or it must be the only JSON file in
the selected folder. Panorama and thumbnail paths remain relative to the
manifest. Uploaded files are mapped to temporary browser URLs, so the JSON does
not need `file://` paths and the source folder is never modified.
