# AutoGallery Plugin

This example adds automatic panorama switching to Photo Sphere Viewer. The
[demo](../plugin-auto-gallery.html) loads [gallery.json](gallery.json), sends
image metadata to the Gallery plugin, and sends calculated transition rules
and policy to `AutoGalleryPlugin`. The plugin does not fetch or parse the
manifest; another application can prepare and provide its own rules. See
[GETTING_STARTED.md](GETTING_STARTED.md) to build the plugin and run the demo.

## Manifest schema

The detailed manifest reference, field semantics, transition policy defaults,
path rules, and runtime validation behavior are documented in
[SCHEMA.md](SCHEMA.md). The machine-readable contract is
[gallery.schema.json](gallery.schema.json). The first image in the manifest is
shown initially; multiple images must be listed in increasing circular heading
order.

## Alignment and switching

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
By default, `overlap-center` switches around the overlap midpoint; `overlap-edge`
moves each directional threshold toward the far edge. Hysteresis adjusts the
thresholds to reduce repeated switching near a boundary. Coverage checks account
for viewport size, zoom, and pitch. With the default `horizontal-and-vertical`
coverage policy, an unsafe view warns and skips the switch. Other policies can
check only one axis or allow gaps. Zoom in or adjust the view, then cross the
threshold again to retry. The default fast-pan policy allows a switch even if a
quick pan has passed the safe overlap, so missing areas may be visible; other
policies can block or warn about overshoot.

This is a prototype, not a guarantee against showing missing pixels: it does
not detect black pixels, prevent panning beyond a crop, preload images, or
recheck the viewport while an image is loading. Fast motion, zoom changes during
loading, and manual gallery selections can still expose uncovered areas. Load
only trusted configuration and images.

After building the plugin, run `npm test` in this directory to check the JSON
preparation and automatic transition logic.

## Local folder upload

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
