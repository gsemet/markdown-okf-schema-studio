/**
 * The script tags the preview page gets after its content: the tags are inserted before the end of
 * the document, and the diagram kinds' bundles are the ones the registry says the content needs. A
 * standalone page gets a placeholder of each bundle instead of its URL.
 */
import type { AssetResolver } from "../host-api/assetResolver";
import { assetPlaceholder, DIAGRAM_BUNDLE_ASSETS } from "../core/preview/standalonePage";
import { type DiagramScriptSettings, diagramScripts } from "../core/render/diagramKinds";
import { escapeHtml } from "../core/syntax/markdownSyntax";

// @implements_req SwRS-MDOKFSTUDIO-TRUST-023
export function injectRuntimeTags(html: string, tag: string): string {
  if (/<\/body>/iu.test(html)) {
    return html.replace(/<\/body>/iu, () => `${tag}</body>`);
  }
  if (/<\/html>/iu.test(html)) {
    return html.replace(/<\/html>/iu, () => `${tag}</html>`);
  }
  return `${html}${tag}`;
}

/**
 * The scripts of the registered diagram kinds that `content` asks for.
 *
 * @implements_req SwRS-MDOKFSTUDIO-DIAG-028
 * @implements_req SwRS-MDOKFSTUDIO-DIAG-043
 */
export function injectDiagramRenderers(
  html: string,
  content: string | readonly string[],
  settings: DiagramScriptSettings,
  assets: AssetResolver,
  nonce: string,
): string {
  const tags = diagramScripts(content, settings).map(({ bundle, attribute, type }) => {
    // The inline engines are classic scripts: the Mermaid asset is built as one, never a module.
    if (assets.inlineBundles) return assetPlaceholder(DIAGRAM_BUNDLE_ASSETS[bundle]!, nonce, attribute);
    const uri = assets.bundleUri(bundle);
    if (uri === undefined) return "";
    const source = `nonce="${escapeHtml(nonce)}" src="${escapeHtml(uri)}"`;
    return type === "module"
      ? `<script type="module" ${source} ${attribute}></script>`
      : `<script ${source} defer ${attribute}></script>`;
  }).join("");
  return tags ? injectRuntimeTags(html, tags) : html;
}
