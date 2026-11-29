# Publishing a release

The plugin is distributed as a ZIP attachment to a GitHub release, like GeoRaster.
`dist/` is generated and is not committed. The manifest stays at the root of the
installable ZIP. No npm publication or GeoLibre marketplace registration is needed.

1. Update matching versions in `package.json`, `package-lock.json`, `plugin.json`
   and the plugin exported from `src/index.ts`. Update README download links,
   changelog and verification evidence.
2. Run `npm ci`, `npm run check`, `npx playwright install chromium` and
   `npm run test:browser`. For export changes also run the independent GDAL and
   actual-host checks described in README. They are not part of GitHub Actions.
3. Commit and push the reviewed sources. Confirm the CI workflow succeeds.
4. Push a matching version tag, for example `v0.3.1`. The Release workflow
   checks the tag against `plugin.json`, runs the same checks and browser tests,
   builds both archives and publishes them with SHA-256 checksums.

The workflow publishes these files from the parent of the checkout directory:

- `pdf-georeferencer-<version>.zip` — install in GeoLibre.
- `pdf-georeferencer-<version>-source.zip` — sources, tests, licenses and docs.
- `checksums-<version>.sha256` — hashes of both archives.

For a manual release of an already verified commit, run `npm run check`,
`npm run package:source` and upload those three files with `gh release create`.
Creating a release can also trigger the tag workflow. If a release already
exists when the workflow reaches publication, it keeps the existing assets.
Avoid running manual and automatic publication simultaneously for the same tag.
Never include `node_modules`, test output, local projects or original user PDFs.
