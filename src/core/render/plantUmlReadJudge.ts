/**
 * The refusals, bounds and file answers shared by the two readings of the file-read check of a
 * diagram sent to the PlantUML JAR (`plantUmlIncludes.ts` and `plantUmlStrictReads.ts`).
 *
 * This module must not import `vscode`.
 */
import * as path from "../path/hostPath";
import { type BoundedTextRead, createPreviewResourcePolicy, type PolicyFiles, readBoundedText } from "../security/resource-policy";
import { describeDiagramFileRefusal } from "./diagramRefusal";

export const MAX_JAR_INCLUDE_DEPTH = 8;
export const MAX_JAR_INCLUDED_FILES = 64;
export const MAX_JAR_INCLUDE_SCANS = 256;
/** The characters of included files scanned in one walk of the include tree (a file scanned again counts again). */
export const MAX_JAR_SCANNED_CHARACTERS = 8 * 1024 * 1024;
const MAX_CACHED_TEXT_LENGTH = 64 * 1024;

/** A `scheme:` start (a drive letter is one character). */
export const URL_SCHEME = /^[a-z][a-z\d+.-]+:/iu;

/**
 * A file name as a policy reference: the policy reads a `#` or a `?` as the start of a fragment or a
 * query and drops the rest, while PlantUML keeps both in the name (`dummy#1/../x` climbs out).
 */
export const literalReference = (name: string): string => name.replace(/#/gu, "%23").replace(/\?/gu, "%3F");

/** A name with the characters `~` hides shown as the diagram writes them. */
export const asWritten = (name: string): string =>
  name.replace(/(?<=~)[\uE000-\uE07F]/gu, (character) => String.fromCharCode(character.charCodeAt(0) - 0xE000));

export interface PlantUmlReadJudge {
  readonly files: PolicyFiles;
  /** The workspace folder, the folder the JAR is started in. */
  readonly root: string;
  outside(name: string): string;
  computed(name: string): string;
  unchecked(name: string): string;
  /** What a request resolves to from `base`; with `text`, the text of the file too. */
  readOf(request: string, base: string, text: boolean): Promise<BoundedTextRead>;
  /** The refusal message for a read that failed; undefined for a missing file, left to the JAR to report. */
  refusalOf(refusal: Extract<BoundedTextRead, { ok: false }>["refusal"], shown: string): string | undefined;
}

export function createPlantUmlReadJudge(files: PolicyFiles, workspaceRoot: string, restrictedReads: boolean): PlantUmlReadJudge {
  const root = path.resolve(workspaceRoot);
  const policy = createPreviewResourcePolicy(files, root, undefined, restrictedReads);
  const outside = (name: string): string =>
    `PlantUML include "${asWritten(name)}" is outside the workspace folder and was not read.`;
  const computed = (name: string): string =>
    `PlantUML include "${asWritten(name)}" is computed and cannot be checked; `
    + "write the path out so it can be confirmed to stay inside the workspace.";
  const unchecked = (name: string): string =>
    `PlantUML include "${asWritten(name)}" could not be checked (too many, too deep or too large); the diagram was not drawn.`;

  // What a request resolved to (and the text of a small file), kept for the passes and for a file
  // scanned again: the answer of one call does not change during it.
  const reads = new Map<string, BoundedTextRead>();
  const readOf = async (request: string, base: string, text: boolean): Promise<BoundedTextRead> => {
    const key = `${text ? "text" : "path"}\0${base}\0${request}`;
    const known = reads.get(key);
    if (known) {
      return known;
    }
    // A file that is only checked (`%load_json`, `<img:>`) is not read.
    const read: BoundedTextRead = text
      ? await readBoundedText(policy, request, base)
      : await policy.resolveResourceDetailed(request, base).then((found): BoundedTextRead =>
        "path" in found ? { ok: true, path: found.path, source: "" } : { ok: false, refusal: found.refusal });
    if (!read.ok || read.source.length <= MAX_CACHED_TEXT_LENGTH) {
      reads.set(key, read);
    }
    return read;
  };

  const refusalOf: PlantUmlReadJudge["refusalOf"] = (refusal, shown) => {
    if (refusal === "restricted-root" || refusal === "hidden-path") {
      return describeDiagramFileRefusal("PlantUML", asWritten(shown), refusal);
    }
    if (refusal === "too-large" || refusal === "unreadable") {
      return unchecked(shown);
    }
    // resource-outside-root, symlink-escape, invalid-resource-path, blocked-resource-scheme
    return refusal === "missing-resource" ? undefined : outside(shown);
  };

  return { files, root, outside, computed, unchecked, readOf, refusalOf };
}
