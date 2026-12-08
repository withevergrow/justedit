# JustEdit

JustEdit is a browser-based photo editor with a Design Studio and a PDF Studio, plus a collection of utilities. Editing runs on your device. Optional stock search, maps and model downloads make network requests described in the [privacy policy](https://justedit.io/about/).

JustEdit is an open source project maintained by [Evergrow](https://withevergrow.com/). It is based on the design agents Evergrow uses to make the media for its own blogs, with many more resources and features added so that anyone can use it.

[Open JustEdit](https://justedit.io/) · [Design Studio](https://justedit.io/studio/) · [PDF Studio](https://justedit.io/pdf-studio/) · [Help](https://justedit.io/help/)

## Run locally

Install Node.js 24, then run:

```sh
git clone https://github.com/withevergrow/justedit.git
cd justedit
node scripts/serve.js
```

Open http://127.0.0.1:8765/.

## Develop and deploy

- [Contributing](CONTRIBUTING.md) covers builds, tests and project layout.
- [S3 and CloudFront deployment](docs/DEPLOY.md) covers infrastructure, release checks and rollback.
- [Agent guide](docs/AGENT-GUIDE.md), [CLI reference](docs/AGENT-CLI.md) and [design format](docs/FORMAT-DESIGN.md) cover integrations.
- [Security policy](SECURITY.md) explains how to report vulnerabilities privately.

## No warranty or liability

JustEdit is free and provided as is, without warranty. You use it at your own risk. To the fullest extent the law allows, Evergrow and the project’s contributors are not liable for any loss that comes from using it. See the [Terms of Use](https://justedit.io/terms/) and the [license](LICENSE).

## License and credits

[MIT](LICENSE) covers first-party application source code. Third-party libraries, fonts, models and media carry their own terms. See [third-party notices](assets/vendor/LICENSES.md), [artwork notices](docs/licenses/) and the credits alongside each asset collection.
