import { parse, serialize } from "parse5";

import { mathHeadAssets, typesetMathInTree } from "../../../src/core/render/mathRenderer";

/**
 * A whole page with its formulas typeset and the KaTeX assets at the end of its head: the page is
 * parsed and written again here, which the host's page builder never does (it typesets in the
 * sanitizer's tree and splices the assets). For tests and fixtures that render a bare page.
 */
export function renderMathHtml(html: string, stylesheet: string | { readonly element: string }, nonce: string): string {
  if (!/class="[^"]*\b(?:math-inline|math-display|math)\b/u.test(html)) return html;
  const document = parse(html);
  const typesetting = typesetMathInTree(document);
  const page = serialize(document);
  return typesetting
    ? page.replace(/<\/head>/iu, () => `${mathHeadAssets(typesetting, stylesheet, nonce)}</head>`)
    : page;
}
