/**
 * The texts that stand in place of a diagram whose file is not read or whose directive is empty,
 * the same for every kind: `label` is the kind's name in the sentence.
 */
import * as path from "../path/hostPath";

import { type BoundedTextRead, MAX_INCLUDED_FILE_BYTES } from "../security/resource-policy";

type Refusal = Exclude<BoundedTextRead, { ok: true }>["refusal"];

const MAX_FILE_MIB = Math.round(MAX_INCLUDED_FILE_BYTES / (1024 * 1024));

// @implements_req SwRS-MDOKFSTUDIO-DIAG-136
// @implements_req SwRS-MDOKFSTUDIO-DIAG-068
/** Why a local diagram file is not read, for the preview message. */
export function describeDiagramFileRefusal(label: string, request: string, refusal: Refusal): string {
  // An absolute path is refused for being absolute, whatever the policy saw first: a Windows
  // drive path looks like a scheme (C:) and its backslashes like an undecodable path.
  if (path.isAbsolute(request)) {
    return `${label} file ${request} must be a relative path to a local file.`;
  }
  switch (refusal) {
    case "missing-resource":
      return `${label} file not found: ${request}.`;
    case "resource-outside-root":
    case "symlink-escape":
      return `${label} file ${request} is outside the folders the preview reads `
        + "(the workspace, or only the document's folder in Restricted Mode).";
    case "blocked-resource-scheme":
      return `${label} file ${request} must be a relative path to a local file.`;
    case "too-large":
      return `${label} file ${request} is larger than the ${MAX_FILE_MIB} MiB preview limit.`;
    default:
      return unreadDiagramFileText(label, request);
  }
}

/** The text of a file that was not read for another reason, or that nothing tried to read. */
export function unreadDiagramFileText(label: string, request: string): string {
  return `${label} file ${request} could not be read.`;
}

/** The text of a file left unread because the render's include budget is exhausted. */
export function budgetDiagramFileText(label: string, request: string): string {
  return `${label} file ${request} was not read: the include budget of this render is exhausted.`;
}

/** The text of a directive with neither a file path nor a body; `name` is the directive's name. */
export function emptyDiagramDirectiveText(name: string): string {
  return `The {${name}} directive needs a diagram file path or a diagram body.`;
}
