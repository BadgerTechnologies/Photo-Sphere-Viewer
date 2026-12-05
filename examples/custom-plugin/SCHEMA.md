# AutoGallery Manifest

The machine-readable schema is [gallery.schema.json](gallery.schema.json). It
uses JSON Schema Draft 2020-12 and allows unknown fields so exporters can include
diagnostic or future metadata without breaking validation.

## Example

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
      "panorama": "panoramas/front.png",
      "thumbnail": "thumbnails/front.jpg",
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

## Root Fields

- `headingReference`: optional label for the shared zero direction, such as
  `north`. It does not rotate images.
- `headingConvention`: optional direction convention. The only supported value
  is `clockwise-increasing`. If omitted, headings are assumed to use that
  convention. The loader does not convert source headings.
- `transitionPolicy`: optional object controlling transitions and zoom limits.
- `images`: required nonempty array. With multiple images, list them in unique
  increasing circular heading order; navigation wraps from last to first.

## Image Fields

- `id`: required unique identifier using letters, numbers, hyphens, or
  underscores.
- `name`: optional label shown in the gallery and viewer.
- `panorama`: required unique image URL or path.
- `thumbnail`: optional thumbnail URL or path.
- `headingDegrees`: required center heading of usable horizontal coverage, from
  0 inclusive to 360 exclusive. It uses the shared reference and increases
  clockwise in viewer yaw. Exporters must combine robot and camera mounting yaw
  and convert source coordinates before writing this value.
- `hfovDegrees`: required usable horizontal coverage in degrees, centered on
  `headingDegrees`. It must be greater than 0 and no greater than the horizontal
  extent represented by `panoData`.
- `panoData`: required pixel dimensions and crop offsets describing the image's
  placement within an imaginary full equirectangular sphere.
- `debug`: optional exporter diagnostics. The viewer ignores it.
- Other image fields are permitted and ignored by the current loader.

`fullWidth` and `fullHeight` define the complete 360-by-180-degree sphere and
must have a 2:1 ratio. `croppedWidth` and `croppedHeight` are the actual image
file dimensions. `croppedX` and `croppedY` locate the file from the virtual
sphere's left and top edges. Crops must fit inside the full dimensions. The
image dimensions must match the declared cropped dimensions.

Nonzero `poseHeading`, `posePitch`, and `poseRoll` are not supported. Bake
pitch and roll into the exported image; the loader sets panorama pose to zero.

## Transition Policy

All angles are in degrees. Omitted fields use these defaults:

- `hysteresisDegrees`: `1`; non-negative number.
- `horizontalMarginDegrees`: `0`; non-negative number.
- `fixedZoomMaxFov`: `null`; or a vertical FOV greater than 0 and less than 180.
- `coveragePolicy`: `horizontal-and-vertical`; `horizontal-only`,
  `vertical-only`, `horizontal-and-vertical`, or `allow-gaps`.
- `fastPanPolicy`: `allow-overshoot`; `block-overshoot`, `warn-overshoot`, or
  `allow-overshoot`.
- `marginPitchDegrees`: `0`; non-negative number.
- `thresholdMode`: `overlap-center`; `overlap-center` or `overlap-edge`.
- `deriveMaxFovFromOverlap`: `false`; boolean.

- `hysteresisDegrees`: mode-dependent threshold adjustment. In
  `overlap-center` mode, the clockwise and counterclockwise thresholds are
  separated by this value around the overlap midpoint. In `overlap-edge` mode,
  half this value shifts each directional threshold inward from its overlap
  edge, reducing the distance between the thresholds by this value.
- `horizontalMarginDegrees`: fixed safety margin inside horizontal overlap
  edges.
- `fixedZoomMaxFov`: fixed maximum vertical PSV field of view. `null` leaves
  PSV's configured/default `maxFov` unchanged.
- `coveragePolicy`: which horizontal and vertical crop coverage checks must pass.
  `allow-gaps` bypasses those coverage checks.
- `fastPanPolicy`: whether to block, warn about, or silently allow a switch after
  motion has overshot the overlap.
- `marginPitchDegrees`: tolerance applied to the vertical crop coverage check.
- `thresholdMode`: `overlap-center` places clockwise and counterclockwise
  thresholds around the shared-overlap midpoint. `overlap-edge` places each
  threshold near the far overlap edge after accounting for the viewport margin
  and `horizontalMarginDegrees`, then applies half the hysteresis inward.

In Edge mode, the threshold calculations are:

```text
clockwise = overlapEnd - viewportMargin - horizontalMarginDegrees - hysteresisDegrees / 2
counterclockwise = overlapStart + viewportMargin + horizontalMarginDegrees + hysteresisDegrees / 2
```

Thus, increasing hysteresis in Edge mode moves both thresholds toward the
overlap midpoint; it does not widen the separation between them.

- `deriveMaxFovFromOverlap`: when `true`, derive maximum vertical FOV from the
  narrowest pairwise overlap, subtracting twice `horizontalMarginDegrees` and
  converting horizontal FOV to vertical FOV using the viewer aspect ratio. If
  omitted or `false`, the viewer's configured/default `maxFov` is retained.
  `fixedZoomMaxFov` takes precedence when both options are supplied.

Unknown root, image, and policy fields are allowed by the schema and ignored
unless the loader explicitly supports them. JSON Schema defaults are
annotations; the loader applies the runtime defaults listed above.

## Paths and Runtime Validation

Relative `panorama` and `thumbnail` paths are resolved relative to the manifest,
not the HTML page. Absolute HTTP(S) URLs work when the server permits browser
access. For folder upload, select the folder containing `gallery.json` and the
referenced files. The manifest must be named `gallery.json`, unless it is the
only JSON file in that folder.

The schema describes field-level constraints. The runtime loader additionally
checks unique image IDs and panorama paths, increasing circular heading order,
the 2:1 full-sphere ratio, crop containment, HFOV versus crop width, and loaded
image dimensions. These cross-field rules are summarized in the schema's
`$comment`.

The prototype does not inspect black pixels or irregular invalid regions inside
declared usable coverage. `hfovDegrees` must therefore be conservative: all
angles it describes should contain valid image data.
