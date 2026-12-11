// Companion of: esbuild.mjs
// Requirement marker for the build of the draw.io drawer bundle.
// The bundle is produced by esbuild.mjs (buildDrawioBundle of scripts/drawio-bundle.mjs: the prologue,
// the two vendored viewer files verbatim and checked by sha256, then the drawer, written to
// out/bundle/drawioPreview.js, with a copy of the licences), which is outside the source directories
// that carry markers, so the marker lives here, next to the bundle's entry module, and names the
// build entry in esbuild.mjs.
// @implements_req SwRS-MDOKFSTUDIO-DIAG-139 — writeFileSync("out/bundle/drawioPreview.js", await buildDrawioBundle({ onMetafile: (metafile) => drawioMetafiles.push(metafile) }));
export {};
