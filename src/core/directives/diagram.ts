/**
 * The plug-in of the diagram directives: the names come from the diagram kind registry, and the
 * sanitizer rules are those of the attributes the common renderer writes plus each kind's own. Its
 * render pass does nothing: the "diagram figures" pass builds the figure earlier, so that numbering,
 * references and lone images treat it as a `{figure}`. The parser registers none of these
 * directives. Pure module: no host API, no DOM, no Node built-ins.
 */

import { DIAGRAM_STYLES } from "../preview/styles/diagramStyles";
import { diagramKinds } from "../render/diagramKinds";
import type { DirectiveAttributeRule, MystDirectiveDescriptor } from "./directive";

/** A relative path: not empty, not rooted, without a scheme. */
function isRelativePath(value: string): boolean {
  return value.length > 0 && !/^(?:[a-z][a-z\d+.-]*:|[/\\])/iu.test(value);
}

/** A JSON object whose values are all strings. */
function isStringRecord(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      && Object.values(parsed).every((entry) => typeof entry === "string");
  } catch {
    return false;
  }
}

function rule(
  attribute: string,
  valid: (value: string) => boolean,
): [string, DirectiveAttributeRule] {
  return [attribute, {
    valid,
    diagnostic: { code: `blocked-${attribute.slice("data-".length)}`, message: `Removed an unsupported ${attribute} value.` },
  }];
}

const GENERIC_ATTRIBUTES: Readonly<Record<string, DirectiveAttributeRule>> = Object.fromEntries([
  rule("data-diagram-kind", (value) => diagramKinds().some((kind) => kind.id === value)),
  rule("data-diagram-file", isRelativePath),
  rule("data-diagram-refused", (value) => value === "true"),
  rule("data-diagram-options", isStringRecord),
  rule("data-diagram-alt", () => true),
]);

/** The diagram plug-in; its lists follow the registered kinds. */
export const DIAGRAM_DIRECTIVE: MystDirectiveDescriptor = {
  id: "diagram",
  get names() {
    return diagramKinds().flatMap((kind) => kind.directives);
  },
  get attributes() {
    return Object.assign({}, GENERIC_ATTRIBUTES, ...diagramKinds().map((kind) => kind.attributes ?? {}));
  },
  render: () => {},
  style: DIAGRAM_STYLES,
};
