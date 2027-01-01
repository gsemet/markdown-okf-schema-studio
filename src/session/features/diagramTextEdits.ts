/**
 * The edit of the text of a box or of an arrow of a Mermaid diagram from the preview: the page names
 * the element, the planner (`core/comments/diagramTextEdit.ts`) writes the label and keeps the threads
 * on the element, and the document store applies the edits. A diagram of the document is written in
 * it, label and threads as one undo step; a diagram kept in a `.mmd` file is written in that file,
 * saved at once, and the threads of the document follow as an undo step of their own.
 */

import { type DiagramFile, type DiagramTextPlan, planDiagramText } from "../../core/comments/diagramTextEdit";
import type { EditRefusal } from "../../core/edits/textEdit";
import * as path from "../../core/path/hostPath";
import { STALE_REQUEST } from "../../core/protocol/staleRequest";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import { createMystRenderContext } from "../../core/render/mystRenderContext";
import type { HostDocument } from "../../host-api/documentStore";
import { fireAndForget } from "../../host-api/logger";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { applyWrittenEdits, currentPreviewDocument } from "../sessionDocuments";
import { placementInputOf } from "./placementContext";

const EDIT_OPEN = "Save or cancel the open Markdown edit before editing a diagram text.";
const NOT_APPLIED = "VS Code could not apply the diagram edit.";
const BLOCK_EDIT_OPENED = "a Markdown edit of a block is open.";
const unsavedChanges = (file: string): string => `Save or revert the changes of ${file} before editing its text here.`;
const notSaved = (file: string): string => `VS Code could not save ${file}: the new text is in its unsaved changes.`;
const threadsNotUpdated = (file: string, document: string, reason: string): string =>
  `The text of ${file} was changed, but the comments of ${document} could not be updated: ${reason}`;

/** A diagram file opened to be written, with its text when the edit was planned. */
interface OpenedFile {
  document: HostDocument;
  text: string;
}

export class DiagramTextEditController {
  public constructor(private readonly manager: PreviewManager) {}

  public register(router: PageMessageRouter): void {
    router.on("previewDiagramTextEdit", (message, preview) =>
      this.manager.edits.trackPendingSave(preview, this.handle(preview, message)));
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-142
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-009
  private async handle(preview: PreviewSession, message: PageMessageOf<"previewDiagramTextEdit">): Promise<void> {
    const answer = (result: { ok: true; unchanged?: boolean } | { ok: false; reason: string }): void =>
      this.manager.requests.postHostResult(preview, message, result);
    if (preview.edits.active) {
      answer({ ok: false, reason: EDIT_OPEN });
      return;
    }
    try {
      const document = currentPreviewDocument(preview, message);
      const source = document?.getText() ?? "";
      let opened: OpenedFile | undefined;
      const plan = document && await planDiagramText(source, message, async (written) => {
        const read = await this.openDiagramFile(preview, written);
        if ("refused" in read) return read;
        opened = { document: read.document, text: read.file.text };
        return read.file;
      });
      // The plan takes time: the document it was made on must still be the one the page shows.
      if (!document || !plan || currentPreviewDocument(preview, message) !== document) {
        answer({ ok: false, reason: STALE_REQUEST });
        return;
      }
      // A block editor can have opened while the edit was planned: its lines must not move under it.
      if (preview.edits.active) {
        answer({ ok: false, reason: EDIT_OPEN });
        return;
      }
      if ("refused" in plan) {
        answer({ ok: false, reason: plan.refused });
        return;
      }
      if (plan.file) {
        answer(await this.writeFile(preview, opened!, plan.file.edits, { document, source, edits: plan.edits }));
        return;
      }
      if (plan.edits.length === 0) {
        // No render follows: the page must not wait for one.
        answer({ ok: true, unchanged: true });
        return;
      }
      const applied = await applyWrittenEdits(this.manager.host.documents, document, plan.edits, { ownUndoStep: true });
      answer(applied ? { ok: true } : { ok: false, reason: NOT_APPLIED });
    } catch (error) {
      // A read-only file rejects with its reason (see `applyWrittenEdits`).
      answer({ ok: false, reason: error instanceof Error ? error.message : String(error) });
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-143
  /**
   * The diagram file the shown page drew for the path `written`, opened to be written: read under the
   * rules of the render, which a file that is refused to it is never written past.
   */
  private async openDiagramFile(
    preview: PreviewSession,
    written: string,
  ): Promise<{ document: HostDocument; file: DiagramFile } | EditRefusal> {
    const { capabilities, documents, files, paths } = this.manager.host;
    const input = placementInputOf(preview);
    const drawn = preview.stage?.diagramFiles?.[written];
    // A host that saves no file, such as a web page, writes none.
    if (!capabilities.save || !input || drawn === undefined) return { refused: STALE_REQUEST };
    const context = createMystRenderContext(input, files);
    const read = await context.readDiagramFile!(written, input.documentPath);
    // The file on disk, not only its open document, must still hold what the page drew.
    if (!read.ok || path.extname(read.path).toLowerCase() !== ".mmd") return { refused: STALE_REQUEST };
    // The document of the path as written is the one an editor shows, when the path holds a link.
    const lexical = path.resolve(path.dirname(input.documentPath), written);
    const filePath = paths.canonicalPath(lexical) === paths.canonicalPath(read.path) ? lexical : read.path;
    const document = await documents.open(documents.idOf(filePath));
    if (document.isDirty) return { refused: unsavedChanges(path.basename(filePath)) };
    // A byte that is not UTF-8 reads as U+FFFD: saving the document would change it.
    if (read.source !== drawn || drawn.includes("\uFFFD")) return { refused: STALE_REQUEST };
    // The threads on the file follow under whichever path their diagram names it by.
    const sameAs: string[] = [];
    for (const other of Object.keys(preview.stage!.diagramFiles!)) {
      const named = other === written ? undefined : await context.readDiagramFile!(other, input.documentPath);
      if (named?.ok && paths.canonicalPath(named.path) === paths.canonicalPath(read.path)) sameAs.push(other);
    }
    return { document, file: { text: document.getText(), drawn, sameAs } };
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-143
  /**
   * Writes the label in the diagram file and saves it, then the targets of the threads in the
   * document. The second write failing leaves the file written: a message says so.
   */
  private async writeFile(
    preview: PreviewSession,
    { document: file, text }: OpenedFile,
    edits: DiagramTextPlan["edits"],
    threads: { document: HostDocument; source: string; edits: DiagramTextPlan["edits"] },
  ): Promise<{ ok: true; unchanged?: boolean } | { ok: false; reason: string }> {
    const { documents, ui, logger } = this.manager.host;
    const name = path.basename(documents.pathOf(file.id));
    if (file.isDirty) return { ok: false, reason: unsavedChanges(name) };
    if (file.getText() !== text) return { ok: false, reason: STALE_REQUEST };
    // No render follows: the page must not wait for one.
    if (edits.length === 0) return { ok: true, unchanged: true };
    if (!await applyWrittenEdits(documents, file, edits, { ownUndoStep: true })) return { ok: false, reason: NOT_APPLIED };
    if (!await documents.save(file)) return { ok: false, reason: notSaved(name) };
    if (threads.edits.length === 0) return { ok: true };
    let failure: string | undefined;
    try {
      // Both can have happened while the file was saved: no line moves under a block editor.
      if (preview.edits.active) failure = BLOCK_EDIT_OPENED;
      else if (threads.document.getText() !== threads.source) failure = "the document changed meanwhile.";
      else if (!await applyWrittenEdits(documents, threads.document, threads.edits, { ownUndoStep: true })) failure = NOT_APPLIED;
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    if (failure !== undefined) {
      const owner = path.basename(documents.pathOf(threads.document.id));
      fireAndForget(logger, ui.showWarning(threadsNotUpdated(name, owner, failure)), "showWarning");
    }
    return { ok: true };
  }
}
