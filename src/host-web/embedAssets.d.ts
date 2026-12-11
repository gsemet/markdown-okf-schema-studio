/**
 * The page assets of the build (`out/embed/page/index.js`, written by `scripts/embed-page-assets.mjs`):
 * for each asset name, a function that loads the module whose default export is the asset's text. The
 * bundle step of the web host resolves this specifier to that index; `src/host-web/index.ts` is the
 * only module that imports it.
 */
declare module "@studio/embed-page-assets" {
  const assets: Readonly<Record<string, () => Promise<{ readonly default: string }>>>;
  export default assets;
}
