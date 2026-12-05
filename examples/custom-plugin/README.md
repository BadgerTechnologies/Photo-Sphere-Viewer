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

### Manifest schema

The detailed manifest reference, field semantics, transition policy defaults,
path rules, and runtime validation behavior are documented in
[SCHEMA.md](SCHEMA.md). The machine-readable contract is
[gallery.schema.json](gallery.schema.json). The first image in the manifest is
shown initially; multiple images must be listed in increasing circular heading
order.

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
