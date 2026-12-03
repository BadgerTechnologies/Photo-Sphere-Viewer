# Getting Started

These instructions use the VS Code terminal on Linux. Open a terminal with
**Terminal > New Terminal**.

## One-Time Setup

1. Install [nvm](https://github.com/nvm-sh/nvm), the Node Version Manager:

   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
   ```

   Load it in the current terminal:

   ```bash
   export NVM_DIR="$HOME/.nvm"
   [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
   ```

   Skip installation if `nvm` is already installed. In a new terminal, nvm is
   normally loaded by your shell configuration. If `nvm` is not found, run the
   two load commands above.

2. Install Node 24, which meets this repository's Node 24 or newer requirement:

   ```bash
   nvm install 24
   nvm use 24
   node --version
   corepack enable
   ```

   Corepack supplies the Yarn version specified by the repository.

3. Install the repository dependencies and build its packages, including core:

   ```bash
   cd ~/other_code/Photo-Sphere-Viewer
   yarn install
   yarn build
   ```

4. Install the custom plugin's separate dependencies. Its core dependency points
   to the core build from the previous step:

   ```bash
   cd examples/custom-plugin
   npm install
   ```

If the checkout is elsewhere, replace the `cd` path above with its actual path.
Dependencies are installed locally; nvm manages Node versions separately.

## Building

In each new terminal, select Node 24 and build the plugin:

```bash
nvm use 24
cd ~/other_code/Photo-Sphere-Viewer/examples/custom-plugin
npm run build
```

Run `npm run build` again after changing the plugin. The output is in `dist/`;
the build does not watch for changes. For plugin configuration and a gallery
example, see [README.md](README.md).

## Running the Repository Examples

In another terminal, select Node 24 and start the repository's development
server and package watchers:

```bash
nvm use 24
cd ~/other_code/Photo-Sphere-Viewer
yarn serve
```

Open the address printed in the terminal. The local HTTPS certificate is
self-signed, so the browser may display a certificate warning. Stop the server
with `Ctrl+C`.

Choose **Automatic gallery** on the examples page, or open
`/plugin-auto-gallery.html` on the server. Turn left or right to switch panoramas;
reverse direction to return, or keep turning to loop through them. The default
[gallery.json](gallery.json) uses sample images hosted online. Edit that JSON to
use your own images, headings, coverage, and crop metadata; see the JSON format
and limitations in [README.md](README.md). Local image paths are relative to the
JSON file. Refresh the demo after editing the JSON.

Build the custom plugin first, and rebuild it after changes; the repository
watchers do not rebuild this separate example package.
