/**
 * The `AssetResolver` port: how a page of the preview reaches files. A host serves the page from
 * its own scheme (VS Code: `vscode-webview://` URIs and a webview CSP source; a standalone app: an
 * asset protocol or a loopback server), so the page builder asks this port for every URL.
 */

/** URLs of the files one preview page may load. */
export interface AssetResolver {
  /**
   * The source expression the page's Content-Security-Policy allows for these URLs. With
   * {@link AssetResolver.inlineBundles}, the origins of the URLs {@link AssetResolver.resourceUri}
   * returns (empty when they are `data:` URLs): the policy of such a page allows them for images and
   * media only.
   */
  readonly cspSource: string;
  /** The URL of a workspace file (a file system path) as the page loads it. */
  resourceUri(path: string): string;
  /**
   * The URL of a file of the extension's bundle (`out/bundle/<segments>`); undefined when the host
   * serves no bundle (the page then gets inline styles and scripts instead).
   */
  bundleUri(...segments: string[]): string | undefined;
  /**
   * Set by a host whose page can load no file by URL: the builder writes a placeholder where it would
   * write the URL of a bundle file, and the host fills it with the file's text
   * (`assembleStandalonePage`, `src/core/preview/standalonePage.ts`). {@link AssetResolver.bundleUri}
   * is not asked then.
   */
  readonly inlineBundles?: true;
}
