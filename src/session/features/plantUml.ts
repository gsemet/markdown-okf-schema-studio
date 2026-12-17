/**
 * The PlantUML controller: the engine a render uses (the bundled one that draws in the page, or the
 * JAR the host runs), the diagrams the host draws after a render (injected in place when the page
 * is ready), and the `!include` files the bundled engine reads through the host.
 */

import { resolvePlantUmlEngine } from "../../core/configuration/plantUmlConfiguration";
import { formatStatusDiagnostic } from "../webview";
import { pageForPlan } from "../../core/preview/pageDescription";
import { describedPageOf, withPageText } from "../../core/preview/pageParts";
import { setPageStatus } from "../../core/preview/previewStatus";
import { diagnosticsFitPatch, planContentPatch } from "../../core/preview/contentPatch";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import { PlantUmlIncludeWatch, resolvePlantUmlInclude } from "../../core/render/plantUmlIncludes";
import { injectPlantUmlDiagrams } from "../../core/render/plantUmlRenderer";
import type { RenderResult, RenderStage } from "../../core/render/renderPipeline";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { fireAndForget } from "../../host-api/logger";

/** PlantUML state of one page (owned by the PlantUML controller). */
export interface PlantUmlState {
  /** Files the built-in engine was served for `!include` (canonical paths): a change draws again. */
  includeWatch: PlantUmlIncludeWatch;
  /**
   * The ids the host gave to included files and the include bases of the renders of this document
   * the preview applied (canonical paths): the only valid `from` values besides null.
   */
  issuedIds: PlantUmlIncludeWatch;
}

/** A fresh {@link PlantUmlState}. */
export function createPlantUmlState(): PlantUmlState {
  return { includeWatch: new PlantUmlIncludeWatch(), issuedIds: new PlantUmlIncludeWatch() };
}

/** PlantUML diagrams of the page. */
export class PlantUmlController {
  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handler of the bundled engine's include requests. */
  public register(router: PageMessageRouter): void {
    router.on("previewPlantUmlInclude", (message, preview) => this.handleInclude(preview, message));
  }

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-007
  /**
   * The engine for this preview's next render: the bundled one unless `useJar` is on. With `useJar`
   * in an untrusted workspace the JAR pipeline is still asked, and it refuses without a process.
   * A host that cannot start programs (`capabilities.processes` false) always gets the bundled one.
   */
  public engineFor(preview: PreviewSession): "builtin" | "jar" {
    return !this.manager.host.capabilities.processes
      || resolvePlantUmlEngine(preview.plantUmlEngineSettings, this.manager.host.workspace.trusted) === "builtin"
      ? "builtin"
      : "jar";
  }

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-012
  /**
   * Accepts the include bases of a render the preview applies (a `{uml}` file, an included
   * document) as the `from` of an include request, with the bound and the clear of the issued ids.
   */
  public rememberRenderBases(preview: PreviewSession, stage: RenderStage): void {
    for (const base of stage.plantUmlBases) {
      preview.plantUml.issuedIds.remember(base);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-019
  /** Starts the work that follows a render: link enrichment, then the host's diagrams. */
  public scheduleDeferredWork(preview: PreviewSession, result: RenderResult): void {
    const { manager } = this;
    const generation = ++preview.page.enrichmentGeneration;
    manager.frontmatter.scheduleLinkEnrichment(
      preview,
      result.stage.activeDocumentIdentity,
      result.stage.activeDocumentRevision,
      result,
      generation,
    );
    setTimeout(() => {
      if (!manager.rendering.isCurrentRender(preview, result, generation)) {
        return;
      }
      fireAndForget(this.manager.host.logger, result.resolvePlantUml().then((plantUml) => {
        manager.edits.deferWhileEditing(preview, "plantuml", () => this.apply(preview, result, generation, plantUml));
      }), "resolvePlantUml");
    }, 0);
  }

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-017
  private apply(
    preview: PreviewSession,
    result: RenderResult,
    generation: number,
    plantUml: Awaited<ReturnType<RenderResult["resolvePlantUml"]>>,
  ): void {
    const { rendering } = this.manager;
    if (!rendering.isCurrentRender(preview, result, generation)) {
      return;
    }
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
    // The record predates a thread-only change of the page: diagrams injected into it would patch the
    // page back. The render of the current text brings them.
    if (preview.webview.outdated) {
      rendering.renderOutdatedRecord(preview);
      return;
    }
    const diagnostics = plantUml.diagnostics.map((diagnostic) => ({
      ...diagnostic,
      code: "plantuml-render",
      file: result.stage.activeDocumentPath,
    }));
    // Nothing to inject and nothing to say: the page text is not read.
    if (plantUml.diagrams.length === 0 && diagnostics.length === 0) {
      return;
    }
    // A page the host injects diagrams into is read whole: its text is put together here, once.
    const current = describedPageOf(preview.webview);
    const injected = injectPlantUmlDiagrams(current.html, plantUml.diagrams);
    if (injected === current.html && diagnostics.length === 0) {
      return;
    }
    // While a render is pending over this page, the page still shows the status it had.
    const shownStatus = preview.shownStatus ?? preview.status;
    // The diagrams' own error says what the settings line says: it shows once.
    const settingsDiagnostics = preview.settingsDiagnostics.filter(
      (setting) => !diagnostics.some((diagnostic) => diagnostic.message === setting.message),
    );
    const statusDiagnostics = [...result.diagnostics, ...settingsDiagnostics, ...diagnostics];
    // Diagrams injected by the host make a page the builder did not describe.
    const page = setPageStatus(injected === current.html ? current : { html: injected }, shownStatus, undefined, statusDiagnostics);
    const nextDiagnostics = [...preview.webview.diagnostics, ...diagnostics];
    // A page that is ready for this stage takes the diagrams in place; the stage does not change.
    const statusLines = statusDiagnostics.map(formatStatusDiagnostic);
    const contentPatch = preview.configuration.incrementalUpdates
      && preview.page.readyRequestId === result.stage.requestId
      && diagnosticsFitPatch(statusLines)
      ? planContentPatch(pageForPlan(current), pageForPlan(page))
      : undefined;
    if (contentPatch) {
      preview.webview = { ...withPageText(preview.webview, page), diagnostics: nextDiagnostics };
      // The page removes its pending overlay when it applies a patch, as a reload would; the next
      // ready report shows it again while a render is still pending.
      rendering.clearPendingOverlay(preview);
      rendering.postContentPatch(preview, result.stage, result.stage, {
        contentHtml: contentPatch.contentHtml,
        status: shownStatus,
        diagnostics: statusLines,
      });
      return;
    }
    rendering.setPanelHtml(preview, page.html, nextDiagnostics, page.description);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-016
  // @implements_req SwRS-MDOKFSTUDIO-DIAG-012
  /**
   * A local `!include` file for the built-in PlantUML engine: read under the rules of `{include}`
   * (only the document's folder and below in Restricted Mode) and watched, so a change draws the
   * diagrams again. It reads only; the answer repeats `editId`.
   */
  private async handleInclude(preview: PreviewSession, message: PageMessageOf<"previewPlantUmlInclude">): Promise<void> {
    const { manager } = this;
    // Only the built-in engine reads includes through the host, and only next to the document, to
    // a file the host itself named in an earlier answer, or to a base a render of it wrote.
    if (this.engineFor(preview) !== "builtin") {
      manager.requests.postHostResult(preview, message, { ok: false, reason: "The built-in PlantUML engine is not in use." });
      return;
    }
    if (message.from !== null && !preview.plantUml.issuedIds.has(message.from)) {
      manager.requests.postHostResult(preview, message, { ok: false, reason: `PlantUML file ${message.path} could not be read.` });
      return;
    }
    const answer = await resolvePlantUmlInclude(
      manager.host.files,
      { path: message.path, from: message.from },
      { documentPath: manager.activePathOf(preview), workspaceRoot: preview.workspaceRoot, trusted: manager.host.workspace.trusted, restrictedReads: preview.restrictedReads },
    );
    if (answer.watch) {
      preview.plantUml.includeWatch.remember(manager.canonicalPath(answer.watch));
      // The folder of the include is watched from now on.
      preview.dependencyWatch.sync();
    }
    if (answer.ok) {
      preview.plantUml.issuedIds.remember(answer.id);
    }
    manager.requests.postHostResult(preview, message, answer.ok
      ? { ok: true, id: answer.id, text: answer.text }
      : { ok: false, reason: answer.reason });
  }

  /** An included file changed: the page draws its built-in diagrams again (after an open editor). */
  public notifyIncludesChanged(preview: PreviewSession): void {
    this.manager.edits.deferWhileEditing(preview, "plantuml-includes", () => {
      if (!preview.disposed) {
        fireAndForget(this.manager.host.logger, preview.postToPage({
          type: "previewPlantUmlIncludesChanged",
          documentId: preview.documentUri,
        }), "postToPage");
      }
    });
  }
}
