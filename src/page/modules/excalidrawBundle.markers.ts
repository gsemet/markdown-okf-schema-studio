// Companion of: esbuild.mjs
// Requirement marker for the build of the Excalidraw drawer bundle.
// The bundle is produced by esbuild.mjs (an entry point from excalidrawPreview.ts to
// out/bundle/excalidrawPreview.js, with the stub plugin of scripts/excalidraw-bundle.mjs and a copy
// of the licences), which is outside the source directories that carry markers, so the marker lives
// here, next to the bundle's entry module, and names the build entry in esbuild.mjs.
// @implements_req SwRS-MDOKFSTUDIO-DIAG-131 — await build(excalidrawBundleOptions({ metafile: true }));
export {};
