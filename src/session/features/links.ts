/**
 * The links controller: the links the reader follows from the page (Markdown links, wiki links,
 * MyST references, frontmatter links). It resolves them under the navigation rules (inside the
 * workspace, or the document's folder in a preview with restricted reads), answers the page's link discovery,
 * and opens the target: an anchor of the page, another document, or an external URL.
 */

import * as path from "../../core/path/hostPath";

import {
  findSchemaDirectory,
  frontmatterLinkIdentity,
  type FrontmatterResult,
} from "../../core/frontmatter/okfFrontmatter";
import { MAX_LINKED_FILE_BYTES, resolveFrontmatterLinkRoots, workspaceRelativePath } from "../../core/frontmatter/fileLinks";
import type { FrontmatterLinkResult, FrontmatterLinkRoots } from "../../core/frontmatter/fileLinkTypes";
import { resourcePathPart } from "../../core/security/resource-policy";
import type { TextRange } from "../../host-api/documentStore";
import { decodePath, markdownFragmentRange, markdownMarkerLine } from "../../core/navigation/previewNavigation";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { globLiteral, revisionOfStage } from "../sessionDocuments";
import { lineSelection } from "./history";
import { fireAndForget } from "../../host-api/logger";

// @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-079
/** Folders a link-target search skips: dependencies, VCS data and build output never hold a link target. */
export const DISCOVERY_EXCLUDE = "{**/node_modules/**,**/.git/**,**/_build/**,**/.venv/**,**/venv/**}";
/** A link name matching more files than this is ambiguous long before; the search stops there. */
export const MAX_DISCOVERED_FILES = 50;

/** Links state of one page (owned by the links controller). */
export interface LinkState {
  /** File searches of the wiki links being resolved, by name: one search per name at a time. */
  discoveries?: Map<string, Promise<readonly string[]>>;
}

/** A fresh {@link LinkState}. */
export function createLinkState(): LinkState {
  return {};
}

function cachedFrontmatterLinkCandidate(
  link: NonNullable<FrontmatterResult["linkResults"]>[number],
  filePath: string,
  roots: FrontmatterLinkRoots,
): string | undefined {
  if (!link.normalizedTarget || !link.resolution || link.resolution === "filename-stem") {
    return undefined;
  }
  const root = link.resolution === "document-relative"
    ? path.dirname(path.resolve(filePath))
    : link.resolution.startsWith("bundle-relative")
      ? roots.bundleRoot
      : roots.projectRoot;
  return root ? path.resolve(root, link.normalizedTarget) : undefined;
}

/** The links the reader follows from the page. */
export class LinkController {
  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handlers of link requests and link discovery. */
  public register(router: PageMessageRouter): void {
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-005
    router.on("previewLinkDiscover", (message, preview) => {
      fireAndForget(this.manager.host.logger, this.handleDiscovery(preview, message), "handleDiscovery");
    });
    // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-077
    router.on("previewLink", (message, preview) => {
      this.manager.view.recordPreviewState(preview, message);
      if (message.request) {
        return this.handleLink(preview, message.request);
      }
      return undefined;
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-007
  // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-098
  /** Resolves a link request of the page (a URL, a path, a wiki link or an `okf-link:` identity). */
  public async resolve(preview: PreviewSession, request: string) {
    const { manager } = this;
    const { host, navigator } = manager;
    const stage = preview.stage!;
    const navigationRoots = preview.navigationRoots;
    const analysisRoots = preview.restrictedReads ? navigationRoots : preview.sessionRoots;
    if (request.startsWith("okf-link:")) {
      try {
        const identity = JSON.parse(decodeURIComponent(request.slice("okf-link:".length))) as {
          fieldPath?: unknown;
          arrayIndex?: unknown;
        };
        // What the click started from: a change of either during the resolution drops the result.
        const startUri = preview.documentUri;
        const currentDocument = preview.document && preview.document.id === preview.documentUri
          ? preview.document
          : await host.documents.open(host.documents.idOf(stage.activeDocumentPath));
        const revision = currentDocument.revision;
        const stale = (): boolean => preview.disposed
          || preview.documentUri !== startUri
          || currentDocument.revision !== revision;
        const currentPath = manager.pathOf(currentDocument);
        // Read the text before any await: the link analysis and the marker identity below come from
        // the same snapshot, as they did when the analysis was synchronous.
        const currentText = currentDocument.getText();
        const frontmatterState = preview.frontmatter;
        const arrayIndex = typeof identity.arrayIndex === "number" ? identity.arrayIndex : undefined;
        const canReuseResolvedLinks = frontmatterState.result !== undefined
          && frontmatterState.documentUri === currentDocument.id
          && frontmatterState.revision === currentDocument.revision
          && frontmatterState.linkResultsRevision === currentDocument.revision;
        const cachedFrontmatter = canReuseResolvedLinks ? frontmatterState.result : undefined;
        const cachedLink = cachedFrontmatter?.linkResults?.find((candidate) =>
          candidate.fieldPath === identity.fieldPath && candidate.arrayIndex === arrayIndex);
        let link: FrontmatterLinkResult | undefined;
        if (cachedFrontmatter && cachedLink?.resolution !== "filename-stem") {
          link = cachedLink;
        } else {
          // @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-073
          // Only the clicked link is resolved; the rest of the table catches up through the enrichment.
          // What the table shows is not trusted any more: the next analysis resolves the links again.
          manager.frontmatter.invalidateLinks(preview);
          if (frontmatterState.linkResultsRevision !== currentDocument.revision
            && preview.documentUri === currentDocument.id) {
            manager.frontmatter.scheduleLinkEnrichment(preview, currentDocument.id, currentDocument.revision);
          }
          link = typeof identity.fieldPath === "string"
            ? await manager.frontmatter.analyzeLink(
              preview,
              currentPath,
              currentText,
              { fieldPath: identity.fieldPath, arrayIndex },
              analysisRoots,
            )
            : undefined;
        }
        // @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-073
        if (stale()) return { kind: "dropped" as const };
        if (!link || link.status !== "valid" || !link.resolvedPath) {
          return {
            kind: "blocked" as const,
            reason: link?.message || "The frontmatter link is unavailable.",
          };
        }
        const suffix = `${link.query ? `?${link.query}` : ""}${link.fragment !== undefined ? `#${link.fragment}` : ""}`;
        if (manager.schemaPreload) await manager.schemaPreload.prepare(currentPath, preview.workspaceRoot);
        const resolvedRoots = await resolveFrontmatterLinkRoots({
          files: host.files,
          filePath: currentPath,
          bundleRoot: preview.frontmatterConfiguration.bundleRoot,
          projectRoot: preview.frontmatterConfiguration.projectRoot,
          bundleRootSource: preview.rootSources.bundleRoot,
          projectRootSource: preview.rootSources.projectRoot,
          workspaceRoots: analysisRoots,
          schemaDirectory: findSchemaDirectory(manager.schemaPreload?.schemaFiles ?? host.schemaFiles!, currentPath, preview.workspaceRoot),
        });
        if (stale()) return { kind: "dropped" as const };
        const candidatePath = cachedFrontmatterLinkCandidate(link, currentPath, resolvedRoots);
        const navigation = await navigator.validateResolvedPreviewNavigation(
          candidatePath ?? link.resolvedPath,
          suffix,
          [
            path.dirname(stage.activeDocumentPath),
            ...navigationRoots,
            resolvedRoots.bundleRoot,
            resolvedRoots.projectRoot,
            ...resolvedRoots.filenameRoots,
          ].filter((root): root is string => root !== undefined),
          preview.restrictedReads ? "the standalone document directory" : "the workspace",
          preview.frontmatterConfiguration.allowOutsideWorkspaceLinks
            && link.resolution === "document-relative",
        );
        if (stale()) return { kind: "dropped" as const };
        if (navigation.kind !== "local" || !link.basenameMarker) return navigation;
        const markerIdentity = frontmatterLinkIdentity(
          currentText,
          currentPath,
          link.idMarker,
        );
        if (!markerIdentity) return navigation;
        let targetSource: string;
        try {
          // A leading byte order mark is kept, so the text is that of the file.
          targetSource = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
            // Only the start is read (SwRS-MDOKFSTUDIO-FMSCHEMA-067): a marker beyond it is not found.
            await host.files.readFilePrefix(navigation.path, MAX_LINKED_FILE_BYTES),
          );
        } catch {
          return navigation;
        }
        if (stale()) return { kind: "dropped" as const };
        const markerLine = markdownMarkerLine(targetSource, link.basenameMarker, markerIdentity);
        return markerLine === undefined ? navigation : { ...navigation, markerLine };
      } catch {
        return { kind: "blocked" as const, reason: "The frontmatter link request is invalid." };
      }
    }
    return navigator.resolvePreviewNavigation(request, stage.activeDocumentPath, preview.workspaceRoot, async (name) => {
      preview.links.discoveries ??= new Map();
      const existing = preview.links.discoveries.get(name);
      if (existing) return existing;
      const literal = globLiteral(name);
      const discovery = Promise.all(navigationRoots.map((root) =>
        host.workspace.findFiles({
          base: root, pattern: `**/${literal}`, exclude: DISCOVERY_EXCLUDE, maxResults: MAX_DISCOVERED_FILES,
        }),
      )).then((pathGroups) => [...new Set(pathGroups.flat())]);
      preview.links.discoveries.set(name, discovery);
      try {
        return await discovery;
      } finally {
        preview.links.discoveries.delete(name);
      }
    }, preview.restrictedReads ? "the standalone document directory" : "the workspace", navigationRoots);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-079
  private async handleDiscovery(preview: PreviewSession, message: PageMessageOf<"previewLinkDiscover">): Promise<void> {
    const { manager } = this;
    try {
      const targets = await Promise.all((message.requests ?? []).map(async (request) => {
        const navigation = await this.resolve(preview, request);
        // Only a frontmatter-link click resolves to `dropped`; discovery never asks for one.
        if (navigation.kind === "dropped") return { request, kind: "blocked" as const, reason: "The document changed." };
        // The page shows the reason as a tooltip: a missing file names the path of the link.
        return navigation.kind === "blocked" && navigation.reason === "The navigation target is unavailable."
          ? { request, ...navigation, reason: `File not found: ${decodePath(resourcePathPart(request)) ?? request}` }
          : {
              request,
              ...navigation,
              // The page shows the path as a tooltip: it is the one the author wrote, never an absolute one.
              ...("path" in navigation && typeof navigation.path === "string"
                ? { path: workspaceRelativePath(navigation.path, preview.navigationRoots, preview.stage?.activeDocumentPath ?? navigation.path) }
                : {}),
            };
      }));
      if (!manager.matchesCurrent(preview, message)) return;
      await preview.postToPage({ type: "previewLinkTargets", ...manager.rendering.runtimeContext(preview.stage!), targets });
    } catch (error) {
      if (!preview.disposed) fireAndForget(manager.host.logger, manager.host.ui.showWarning(`Preview link discovery failed: ${String(error)}`), "showWarning");
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-077
  private async handleLink(preview: PreviewSession, request: string): Promise<void> {
    const { manager } = this;
    const { host } = manager;
    // The page posted the save of its open editor before this link: apply it before anything else.
    // @implements_req SwRS-MDOKFSTUDIO-BLOCK-205
    await manager.edits.settleHostEdits(preview);
    const stage = preview.stage;
    if (!stage || !manager.matchesCurrent(preview, {
      type: "previewLink",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    })) {
      return;
    }
    let navigation;
    try {
      navigation = await this.resolve(preview, request);
    } catch (error) {
      fireAndForget(host.logger, host.ui.showWarning(`Preview link resolution failed: ${String(error)}`), "showWarning");
      return;
    }
    if (preview.disposed || preview.stage?.activeDocumentIdentity !== stage.activeDocumentIdentity) return;
    // The document or its revision changed during the resolution: silent, as for a changed stage.
    if (navigation.kind === "dropped") return;
    if (navigation.kind === "blocked") {
      // @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-073
      fireAndForget(host.logger, host.ui.showWarning(`Markdown OKF-Schema Studio could not follow the link: ${navigation.reason}`), "showWarning");
      return;
    }
    if (navigation.kind === "anchor") {
      // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-117
      // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-059
      const activeDocument = preview.document && preview.document.id === preview.documentUri
        ? preview.document
        : undefined;
      const fragmentRange = activeDocument
        ? markdownFragmentRange(activeDocument.getText(), navigation.value)
        : undefined;
      if (fragmentRange) {
        manager.history.recordNavigation(preview, { uri: preview.documentUri, line: fragmentRange.startLine });
      }
      fireAndForget(this.manager.host.logger, preview.postToPage({
        type: "navigateAnchor",
        value: navigation.value,
        ...(fragmentRange ? {
          sourceLine: fragmentRange.startLine,
          sourceEndLine: fragmentRange.endLine,
        } : {}),
        documentId: stage.activeDocumentIdentity,
        revision: revisionOfStage(stage),
        requestId: stage.requestId,
      }), "postToPage");
      return;
    }
    if (navigation.kind === "external") {
      await host.navigation.openExternal(navigation.value);
      return;
    }
    try {
      const targetId = host.documents.idOf(navigation.path);
      let selection: TextRange | undefined;
      if (navigation.markerLine !== undefined) {
        const document = await host.documents.open(targetId);
        const lineIndex = navigation.markerLine - 1;
        if (lineIndex >= 0 && lineIndex < document.lineCount) {
          selection = lineSelection(document, lineIndex, lineIndex);
        }
      } else if (navigation.suffix.includes("#") && /\.md$/iu.test(navigation.path)) {
        const document = await host.documents.open(targetId);
        const range = markdownFragmentRange(document.getText(), navigation.suffix);
        if (range !== undefined) {
          selection = lineSelection(document, range.startLine - 1, range.endLine - 1);
        }
      }
      if (preview.disposed || preview.stage?.activeDocumentIdentity !== stage.activeDocumentIdentity) return;
      // A side preview that follows the editor records a link to another Markdown file. A Studio tab
      // records it only when the target opens in a Studio tab (below); any other fixed preview records
      // anchor jumps only, because it does not follow the opened file.
      const opened = preview.followsActiveEditor || preview.inStudioTab
        ? await host.documents.open(targetId).then((document) => document, () => undefined)
        : undefined;
      if (preview.disposed || preview.stage?.activeDocumentIdentity !== stage.activeDocumentIdentity) return;
      const markdownTarget = opened?.path !== undefined && path.extname(opened.path).toLowerCase() === ".md";
      if (preview.followsActiveEditor && markdownTarget) {
        manager.history.recordNavigation(preview, { uri: opened!.id, line: (selection?.start.line ?? 0) + 1 });
      }
      // @implements_req SwRS-MDOKFSTUDIO-LIFE-191
      // The side preview that follows the editor marks the target line itself; the host records the
      // selection as Studio's own, so the jump signal does not mark it a second time.
      if (preview.followsActiveEditor && selection !== undefined) {
        manager.scroll.requestJumpMarker(preview, targetId, selection.start.line + 1);
      }
      if (preview.inStudioTab && !preview.followsActiveEditor && markdownTarget) {
        // @implements_req SwRS-MDOKFSTUDIO-LIFE-196
        // @implements_req SwRS-MDOKFSTUDIO-LIFE-197
        // A Studio tab hands the target's line (line 1 for a link with neither) and learns what opened.
        const line = (selection?.start.line ?? 0) + 1;
        const outcome = await host.navigation.showDocument(targetId, selection, { fromStudioTab: true, line });
        manager.history.recordStudioLink(preview, outcome ?? "other", { uri: targetId, line });
      } else {
        await host.navigation.showDocument(targetId, selection);
      }
    } catch (error) {
      fireAndForget(host.logger, host.ui.showWarning(
        `Markdown OKF-Schema Studio could not open ${navigation.path}: ${error instanceof Error ? error.message : String(error)}`,
      ), "showWarning");
    }
  }
}
