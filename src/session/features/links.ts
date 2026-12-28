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

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-054
/** Folders a link-target search skips: dependencies, VCS data and build output never hold a link target. */
export const DISCOVERY_EXCLUDE = "{**/node_modules/**,**/.git/**,**/_build/**,**/.venv/**,**/venv/**}";
/** A link name matching more files than this is ambiguous long before; the search stops there. */
export const MAX_DISCOVERED_FILES = 50;
/** Finished wiki link searches that are kept; past this number the oldest is dropped. */
export const MAX_KEPT_SEARCHES = 500;

/** The paths one file search found, and its place in the order the searches started. */
export interface LinkSearch {
  readonly order: number;
  readonly paths: readonly string[];
}

/** Links state of one page (owned by the links controller). */
export interface LinkState {
  /** File searches of the wiki links being resolved: one search per name at a time. */
  discoveries?: Map<string, Promise<LinkSearch>>;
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
  /** Finished wiki link searches, by navigation roots and file name, for every preview. */
  private readonly keptSearches = new Map<string, LinkSearch>();
  private startedSearches = 0;
  /** Raised when the kept paths are dropped: a search that started before is not kept, nor joined. */
  private searchGeneration = 0;

  public constructor(private readonly manager: PreviewManager) {}

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-058
  /** A file appeared, disappeared or moved, or the workspace folders changed: no kept search holds any more. */
  public dropKeptSearches(): void {
    this.keptSearches.clear();
    this.searchGeneration += 1;
  }

  /** Registers the handlers of link requests and link discovery. */
  public register(router: PageMessageRouter): void {
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-003
    router.on("previewLinkDiscover", (message, preview) => {
      fireAndForget(this.manager.host.logger, this.handleDiscovery(preview, message), "handleDiscovery");
    });
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-053
    router.on("previewLink", (message, preview) => {
      this.manager.view.recordPreviewState(preview, message);
      if (message.request) {
        return this.handleLink(preview, message.request);
      }
      return undefined;
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-004
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-058
  /**
   * Resolves a link request of the page (a URL, a path, a wiki link or an `okf-link:` identity).
   * `useKept`: a wiki link may be answered from the paths of an earlier search; a click never is.
   */
  public async resolve(preview: PreviewSession, request: string, useKept = false) {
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
          // @implements_req SwRS-MDOKFSTUDIO-FM-017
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
        // @implements_req SwRS-MDOKFSTUDIO-FM-017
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
            // Only the start is read (SwRS-MDOKFSTUDIO-FM-016): a marker beyond it is not found.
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
    return navigator.resolvePreviewNavigation(request, stage.activeDocumentPath, preview.workspaceRoot,
      (name) => this.discover(preview, name, useKept),
      preview.restrictedReads ? "the standalone document directory" : "the workspace", navigationRoots);
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-058
  /** The files named `name` below the navigation roots: kept paths that all still exist, else a search. */
  private async discover(preview: PreviewSession, name: string, useKept: boolean): Promise<readonly string[]> {
    const { manager } = this;
    const roots = preview.navigationRoots;
    const key = JSON.stringify([[...roots].sort(), name]);
    // Kept only when a file event can drop it: a Markdown name, below roots that are all watched.
    const keepable = !preview.restrictedReads && name.endsWith(".md")
      && roots.every((root) => manager.events.watchesStemRoot(root));
    const kept = useKept && keepable ? this.keptSearches.get(key) : undefined;
    if (kept && await this.allExist(kept.paths)) return kept.paths;
    const generation = this.searchGeneration;
    const flight = `${generation} ${key}`;
    preview.links.discoveries ??= new Map();
    const literal = globLiteral(name);
    let discovery = preview.links.discoveries.get(flight);
    if (!discovery) {
      const order = ++this.startedSearches;
      discovery = Promise.all(roots.map((root) =>
        manager.host.workspace.findFiles({
          base: root, pattern: `**/${literal}`, exclude: DISCOVERY_EXCLUDE, maxResults: MAX_DISCOVERED_FILES,
        }),
      )).then((pathGroups) => ({ order, paths: [...new Set(pathGroups.flat())] }));
      preview.links.discoveries.set(flight, discovery);
    }
    let found: LinkSearch;
    try {
      found = await discovery;
    } finally {
      if (preview.links.discoveries.get(flight) === discovery) preview.links.discoveries.delete(flight);
    }
    // A click replaces a kept result. A search that an event overtook answers and is not kept, nor does
    // one replace the result of a search that started after it (a click in another preview).
    const known = this.keptSearches.get(key);
    if (generation === this.searchGeneration && (known ? known.order <= found.order : keepable)) {
      this.keptSearches.delete(key);
      this.keptSearches.set(key, found);
      if (this.keptSearches.size > MAX_KEPT_SEARCHES) {
        this.keptSearches.delete(this.keptSearches.keys().next().value!);
      }
    }
    return found.paths;
  }

  private async allExist(paths: readonly string[]): Promise<boolean> {
    try {
      await Promise.all(paths.map((file) => this.manager.host.files.stat(file)));
      return true;
    } catch {
      return false;
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-054
  private async handleDiscovery(preview: PreviewSession, message: PageMessageOf<"previewLinkDiscover">): Promise<void> {
    const { manager } = this;
    try {
      const targets = await Promise.all((message.requests ?? []).map(async (request) => {
        const navigation = await this.resolve(preview, request, true);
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

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-053
  private async handleLink(preview: PreviewSession, request: string): Promise<void> {
    const { manager } = this;
    const { host } = manager;
    // The page posted the save of its open editor before this link: apply it before anything else.
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-033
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
      // @implements_req SwRS-MDOKFSTUDIO-FM-017
      fireAndForget(host.logger, host.ui.showWarning(`Markdown OKF-Schema Studio could not follow the link: ${navigation.reason}`), "showWarning");
      return;
    }
    if (navigation.kind === "anchor") {
      // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-060
      // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-052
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
      // @implements_req SwRS-MDOKFSTUDIO-WORK-042
      // The side preview that follows the editor marks the target line itself; the host records the
      // selection as Studio's own, so the jump signal does not mark it a second time.
      if (preview.followsActiveEditor && selection !== undefined) {
        manager.scroll.requestJumpMarker(preview, targetId, selection.start.line + 1);
      }
      if (preview.inStudioTab && !preview.followsActiveEditor && markdownTarget) {
        // @implements_req SwRS-MDOKFSTUDIO-WORK-047
        // @implements_req SwRS-MDOKFSTUDIO-WORK-048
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
