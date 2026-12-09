/**
 * The script tags the preview page gets after its content: the tags are inserted before the end of
 * the document, and the diagram kinds' bundles are the ones the registry says the content needs.
 */
import type { AssetResolver } from "../host-api/assetResolver";
import { type DiagramScriptSettings, diagramScripts } from "../core/render/diagramKinds";
import { escapeHtml } from "../core/syntax/markdownSyntax";

// @implements_req SwRS-MDOKFSTUDIO-TRUST-011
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
 * @implements_req SwRS-MDOKFSTUDIO-DIAG-129
 */
export function injectDiagramRenderers(
  html: string,
  content: string,
  settings: DiagramScriptSettings,
  assets: AssetResolver,
  nonce: string,
): string {
  const tags = diagramScripts(content, settings).map(({ bundle, attribute, type }) => {
    const uri = assets.bundleUri(bundle);
    if (uri === undefined) return "";
    const source = `nonce="${escapeHtml(nonce)}" src="${escapeHtml(uri)}"`;
    return type === "module"
      ? `<script type="module" ${source} ${attribute}></script>`
      : `<script ${source} defer ${attribute}></script>`;
  }).join("");
  return tags ? injectRuntimeTags(html, tags) : html;
}
