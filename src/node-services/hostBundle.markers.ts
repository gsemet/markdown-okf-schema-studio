// Companion of: esbuild.mjs
// Requirement marker for the host bundles. The extension code that runs outside the preview page is
// built by esbuild.mjs (the extension bundle, and the render worker at out/bundle/renderWorker.js), which
// is outside the source directories that carry markers, so the marker lives here and names a build entry.
// @implements_req SwRS-MDOKFSTUDIO-TRUST-021 — out/bundle/renderWorker.js
export {};
