# Contributing to JustEdit

Use Node.js 24. Start the preview with `node scripts/serve.js`.

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node tests/run.js
```

Run an individual suite with `node tests/run.js NAME.test.js`. See [the test guide](tests/README.md) for model-dependent coverage and runner options.

Pages live in top-level folders. Browser code and styles are in `assets/js/` and `assets/css/`, page data is in `assets/data/`, build tooling is in `scripts/`, and the CLI and MCP server are in `tools/le-cli/`.

Run `node scripts/build.js` after changing pages or precached assets. Review the resulting changes to the service worker, site indexes and manifests. Deployment configuration is in `infra/`.

Keep editing local to the device. Update the privacy policy at `about/index.html` when a change affects network requests, permissions, storage or server logging. Identify the source and license of any added library or asset.
