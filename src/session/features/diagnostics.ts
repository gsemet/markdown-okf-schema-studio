/**
 * The diagnostics controller: a document's MyST extension warnings in the host's problems list
 * (trusted workspaces only), kept while a preview shows the document.
 */

import type { DiagnosticEntry, DiagnosticsSink } from "../../host-api/diagnostics";
import type { PreviewDiagnostic, RenderResult, RenderStage } from "../../core/render/renderPipeline";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";

const MYST_DIAGNOSTIC_SOURCE = "Markdown OKF-Schema Studio";

/** The MyST warnings of the shown documents in the problems list. */
export class DiagnosticsController {
  private sink: DiagnosticsSink | undefined;

  public constructor(private readonly manager: PreviewManager) {}

  /** Creates the host's diagnostics collection; disposing the result removes it. */
  public start(): DiagnosticsSink {
    this.sink = this.manager.host.diagnostics.create("markdownOkfSchemaStudio.myst");
    return this.sink;
  }

  /** Removes the collection. */
  public stop(): void {
    this.sink?.dispose();
    this.sink = undefined;
  }

  // @implements_req SwRS-MDOKFSTUDIO-MYST-018
  // @implements_req SwRS-MDOKFSTUDIO-MYST-019
  /** Shows a document's MyST extension warnings in the Problems panel; trusted workspaces only. */
  public publish(preview: PreviewSession, result: RenderResult): void {
    this.set(preview, result.stage, result.diagnostics);
  }

  // @implements_req SwRS-MDOKFSTUDIO-MYST-018
  /**
   * Shows the warnings of the stage again, on the lines the text now gives them: a comment action
   * applied in place moved them with the text (CR 617), and no render follows to publish them.
   */
  public republish(preview: PreviewSession, stage: RenderStage): void {
    this.set(preview, stage, stage.diagnostics);
  }

  private set(preview: PreviewSession, stage: RenderStage, diagnostics: readonly PreviewDiagnostic[]): void {
    const sink = this.sink;
    const document = preview.document;
    if (!sink || !document || !this.manager.host.workspace.trusted
      || document.id !== stage.activeDocumentIdentity) {
      return;
    }
    const entries = diagnostics
      .filter((diagnostic) => diagnostic.code === "myst-extension" && diagnostic.line !== undefined)
      .map((diagnostic) => {
        const line = Math.min(Math.max(diagnostic.line! - 1, 0), Math.max(document.lineCount - 1, 0));
        const entry: DiagnosticEntry = {
          range: { start: { line, character: 0 }, end: { line, character: document.lineText(line).length } },
          message: diagnostic.message,
          severity: "warning",
          source: MYST_DIAGNOSTIC_SOURCE,
          code: "myst-extension",
        };
        return entry;
      });
    if (entries.length > 0 || sink.has(document.id)) {
      sink.set(document.id, entries);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-023
  /** Drops the entries of a document that no live preview shows any more. */
  public clear(documentUri: string): void {
    if (!this.sink) {
      return;
    }
    for (const preview of this.manager.sessions()) {
      if (!preview.disposed && preview.documentUri === documentUri) {
        return;
      }
    }
    this.sink.delete(documentUri);
  }
}
