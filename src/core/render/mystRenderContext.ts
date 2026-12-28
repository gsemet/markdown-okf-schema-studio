import * as path from "../path/hostPath";

import { listGlobDocuments } from "./documentGlob";
import type { MystRenderContext } from "./mystRenderer";
import type { RenderFiles, SourceRenderInput } from "./renderPipeline";
import { createPreviewResourcePolicy, readBoundedText, type ResourcePolicy } from "../security/resource-policy";

/** What a render context holds besides the options of the source: the policy that gave its reads. */
export interface MystRenderContextWithPolicy {
  context: MystRenderContext;
  /** The resource policy of the context: its diagnostics are the render's security diagnostics. */
  policy: ResourcePolicy;
}

/**
 * The context the shown page was rendered with: the source path, the MyST extensions of the `conf.py`,
 * the list of hidden comments and the reads of includes, diagram files and toctree globs under the preview's resource policy. The
 * source render and the placement check of a new comment build it the same way, so that both give the
 * page the preview shows.
 */
export function createMystRenderContextWithPolicy(
  input: Omit<SourceRenderInput, "text">,
  files: RenderFiles,
): MystRenderContextWithPolicy {
  const documentDirectory = path.dirname(input.documentPath);
  const policy = createPreviewResourcePolicy(files, documentDirectory, input.workspaceRoot, input.restrictedReads);
  const context: MystRenderContext = {
    sourcePath: input.documentPath,
    ...(input.enabledMystExtensions ? { enabledMystExtensions: new Set(input.enabledMystExtensions) } : {}),
    ...(input.hiddenComments?.length ? { hiddenComments: input.hiddenComments } : {}),
    resolveInclude: async (request, sourcePath) => {
      const read = await readBoundedText(policy, request, path.dirname(sourcePath));
      return read.ok ? { path: read.path, source: read.source } : undefined;
    },
    // `{uml} file.puml`: the same read as `{include}`, with the reason of a refusal.
    readDiagramFile: (request, sourcePath) => readBoundedText(policy, request, path.dirname(sourcePath)),
    listDocuments: (pattern, sourcePath) => listGlobDocuments(
      files,
      pattern,
      path.dirname(sourcePath),
      async (candidate) => (await policy.resolveResource(candidate, path.dirname(sourcePath))) !== undefined,
      sourcePath,
    ),
  };
  return { context, policy };
}

/** The context of {@link createMystRenderContextWithPolicy}, for a caller that needs no diagnostics. */
export function createMystRenderContext(input: Omit<SourceRenderInput, "text">, files: RenderFiles): MystRenderContext {
  return createMystRenderContextWithPolicy(input, files).context;
}
