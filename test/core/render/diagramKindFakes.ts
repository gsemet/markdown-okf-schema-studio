/**
 * Fake diagram kinds for the tests of the common renderer: the registry reads one list, and a test
 * registers its own kinds for the length of one render (`useDiagramKindsForTest`), so the shared
 * pipeline is proved without any shipped kind.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { type DiagramKindDescriptor, type DiagramKindScript, useDiagramKindsForTest } from "../../../src/core/render/diagramKinds";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { renderPreviewDocument, type PreviewDocument } from "../../../src/core/render/renderPipeline";
import { parseHtml } from "./dom";

/** A classic kind with a fence, a directive, an extension and one option with `values`. */
export const SKETCH_KIND: DiagramKindDescriptor = {
  id: "sketch",
  label: "Sketch",
  fences: ["sketch"],
  directives: ["sketch"],
  extensions: [".sketch"],
  plainImageSuffixes: [".plain.sketch"],
  sourceLanguage: "json",
  options: [{ name: "style", values: ["plain", "bold"] }, { name: "page" }],
  script: { bundle: "sketchPreview.js", attribute: "data-sphinx-preview-sketch-renderer", type: "classic" },
  ownPageModule: false,
};

/** A `module` kind with two markers and a `loadWhen`. */
export function moduleKind(loadWhen?: DiagramKindScript["loadWhen"]): DiagramKindDescriptor {
  return {
    id: "x",
    label: "X",
    fences: ["x-diagram"],
    directives: ["x-diagram"],
    extensions: [".x"],
    plainImageSuffixes: [],
    sourceLanguage: "text",
    options: [],
    script: {
      bundle: "xPreview.js",
      attribute: "data-sphinx-preview-x-renderer",
      type: "module",
      markers: ['data-diagram-kind="x"', 'class="myst-x-figure"'],
      loadWhen,
    },
    ownPageModule: true,
  };
}

/** A kind with its own page module and every cosmetic field. */
export const OWN_KIND: DiagramKindDescriptor = {
  id: "own",
  cssName: "stem",
  label: "Own",
  fences: ["own"],
  directives: ["own"],
  extensions: [".own"],
  plainImageSuffixes: [],
  sourceLanguage: "text",
  sourceSummary: "Own source",
  options: [],
  attributes: {
    "data-own-kept": { valid: (value) => /^[a-z]+$/u.test(value), diagnostic: { code: "blocked-own-kept", message: "Removed an unsupported data-own-kept value." } },
  },
  fileMessageClass: "myst-own-error",
  script: { bundle: "ownPreview.js", attribute: "data-sphinx-preview-own-renderer", type: "classic" },
  ownPageModule: true,
};

/** A kind whose directive is one mystmd defines too. */
export const MERMAID_LIKE_KIND: DiagramKindDescriptor = {
  id: "mmd",
  label: "Mmd",
  fences: [],
  directives: ["mermaid"],
  extensions: [".mmd"],
  plainImageSuffixes: [],
  sourceLanguage: "text",
  options: [],
  ownPageModule: false,
};

export interface FakeWorkspace {
  readonly docs: string;
  readonly workspaceRoot: string;
}

/** `workspace/docs/page.md` and the given files (relative to `docs`) in a new temporary folder. */
export function workspaceWith(files: Readonly<Record<string, string>>): FakeWorkspace {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "diagram-kinds-")));
  const workspaceRoot = path.join(root, "workspace");
  const docs = path.join(workspaceRoot, "docs");
  fs.mkdirSync(docs, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    const target = path.join(docs, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  return { docs, workspaceRoot };
}

function previewDocument(filePath: string, text: string): PreviewDocument {
  return { uri: { scheme: "file", fsPath: filePath }, languageId: "markdown", version: 1, getText: () => text };
}

export interface RenderOptions {
  readonly kinds?: readonly DiagramKindDescriptor[];
  readonly files?: Readonly<Record<string, string>>;
  readonly trusted?: boolean;
  /** Restricted Mode: the resource root is the document's folder. */
  readonly documentFolderOnly?: boolean;
  readonly workspace?: FakeWorkspace;
}

/** Renders `text` as `docs/page.md` with the fake kinds registered. */
export async function renderWithKinds(text: string, options: RenderOptions = {}) {
  const workspace = options.workspace ?? workspaceWith(options.files ?? {});
  const restore = useDiagramKindsForTest(options.kinds ?? [SKETCH_KIND]);
  try {
    const result = await renderPreviewDocument({
      files: createNodeFileSystem(),
      document: previewDocument(path.join(workspace.docs, "page.md"), text),
      workspaceRoot: options.documentFolderOnly ? workspace.docs : workspace.workspaceRoot,
      requestId: 1,
      isWorkspaceTrusted: () => options.trusted !== false,
      allowUntrusted: true,
      plantUmlEngine: "builtin",
    });
    return { result, html: parseHtml(result.html), workspace };
  } finally {
    restore();
  }
}
