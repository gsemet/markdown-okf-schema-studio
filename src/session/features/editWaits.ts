/**
 * The waits around the page's editors: the page work that waits for an open inline editor (STAB-03)
 * and the waits for the page's edits to reach the document before a save or a document switch
 * (CR 025, CR 312).
 */

import { FLUSH_WAIT_MS, waitForAnswer, waitForSettled } from "../../core/preview/flushWait";
import { fireAndForget } from "../../host-api/logger";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";

export class EditWaits {
  public constructor(private readonly manager: PreviewManager) {}

  /** Runs `work` now, or after the open inline block edit ends: the work would replace its page. */
  public deferWhileEditing(preview: PreviewSession, key: string, work: () => void): void {
    if (preview.edits.lock.shouldDeferReload()) {
      this.deferPageWork(preview, key, work);
      return;
    }
    work();
  }

  /**
   * Queues page work behind the open edit. When the page has an inline editor open, it is asked once
   * per editor to report the close (`previewEditorWatch`): an editor closed without a change sends
   * nothing otherwise, and the work would wait forever (STAB-03).
   */
  public deferPageWork(preview: PreviewSession, key: string, work: () => void, discard?: () => void): void {
    preview.edits.lock.defer(key, work, discard);
    this.watchPageEditor(preview);
  }

  /** Asks the page, once per editor, to report when its open inline editor closes (STAB-03). */
  public watchPageEditor(preview: PreviewSession): void {
    const editId = preview.edits.lock.pageEditor;
    if (editId === undefined || preview.edits.watchedPageEditorId === editId || preview.disposed) {
      return;
    }
    preview.edits.watchedPageEditorId = editId;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewEditorWatch",
      documentId: preview.documentUri,
      editId,
    }), "postToPage");
  }

  /** Remembers a save until its edit is applied, so a navigation can wait for it (CR 025). */
  public trackPendingSave(preview: PreviewSession, save: PromiseLike<void> | undefined): PromiseLike<void> | undefined {
    if (!save) return save;
    const tracked = Promise.resolve(save).finally(() => preview.edits.pendingSaves.delete(tracked));
    preview.edits.pendingSaves.add(tracked);
    return tracked;
  }

  /** Waits, bounded, until the block edit and the frontmatter saves of the preview reached the document. */
  public async settleHostEdits(preview: PreviewSession): Promise<void> {
    await waitForSettled(() => preview.disposed || (!preview.edits.active && preview.edits.pendingSaves.size === 0));
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-173
  /**
   * Saves the document the preview shows, once the texts the page sent before its request reached
   * it (CR 312). Unlike {@link settleHostEdits} it does not wait for the block edit to end: the
   * editor stays open, so the wait is for its pending text to be applied. Bounded by `FLUSH_WAIT_MS`;
   * a refused or cancelled save is silent.
   */
  public async saveDocument(preview: PreviewSession): Promise<void> {
    await waitForSettled(() => this.hostEditsSettled(preview));
    const document = preview.document;
    if (preview.disposed || !document) return;
    await this.manager.host.documents.save(document).then(() => undefined, (error: unknown) => {
      this.manager.host.logger.warn(`save from the preview failed: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  /** True when the open block edit has nothing pending or applying and no other save is in flight. */
  public hostEditsSettled(preview: PreviewSession): boolean {
    const edit = preview.edits.active;
    return preview.disposed || ((edit === undefined || (edit.pendingText === undefined && !edit.applying))
      && preview.edits.pendingSaves.size === 0);
  }

  /** The page's save request was handled: tells every session flush that waits for it. */
  public settleSaveWaiters(preview: PreviewSession): void {
    const waiters = preview.edits.saveWaiters.splice(0);
    const settled = this.hostEditsSettled(preview);
    for (const resolve of waiters) resolve(settled);
  }

  // @implements_req SwRS-MDOKFSTUDIO-BLOCK-288
  /**
   * Flushes the typed text of this session's page, and only this session's (unlike the save key,
   * which acts on the focused panel): the page writes the open block, keeps the editor open, and
   * asks the host to save; the answer is the host's handling of that request. True when the page's
   * text reached the document within {@link FLUSH_WAIT_MS}, or when there is nothing to flush (a
   * page that is not ready, gone or unreachable has no typed text the host could still receive).
   */
  public async flushSession(preview: PreviewSession): Promise<boolean> {
    const stage = preview.stage;
    if (preview.disposed || !stage || preview.page.readyRequestId === undefined) return true;
    let settled = false;
    let waiter: ((value: boolean) => void) | undefined;
    const answered = new Promise<void>((done) => {
      waiter = (value) => { settled = value; done(); };
      preview.edits.saveWaiters.push(waiter);
    });
    const forget = (): void => {
      const index = waiter ? preview.edits.saveWaiters.indexOf(waiter) : -1;
      if (index >= 0) preview.edits.saveWaiters.splice(index, 1);
    };
    const posted = await preview.postToPage({
      type: "previewSaveCommand",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    });
    if (!posted) {
      forget();
      return true;
    }
    const inTime = await waitForAnswer(answered);
    if (!inTime) forget();
    return inTime && settled;
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-005
  /**
   * Asks the page to save and close what its open editors hold, then waits for the saves to reach the
   * document (CR 025). Used before the host switches document on its own (tab follow, Back / Next):
   * the page posts the final saves first and the answer after them, and messages arrive in order, so
   * the host knows every save when the answer comes. A dead page or a refused save ends after
   * `FLUSH_WAIT_MS`; the navigation is never blocked.
   */
  public async flushPageEdits(preview: PreviewSession): Promise<void> {
    const stage = preview.stage;
    if (!preview.disposed && stage && preview.page.readyRequestId !== undefined) {
      const flushId = `flush-${++preview.edits.flushSequence}`;
      const answered = new Promise<void>((resolve) => preview.edits.flushWaiters.set(flushId, resolve));
      const posted = await preview.postToPage({
        type: "previewFlushEdit",
        flushId,
        documentId: stage.activeDocumentIdentity,
        revision: revisionOfStage(stage),
        requestId: stage.requestId,
      }).then((ok) => ok, () => false);
      if (posted) {
        await waitForAnswer(answered, FLUSH_WAIT_MS);
      }
      preview.edits.flushWaiters.delete(flushId);
    }
    await this.settleHostEdits(preview);
  }
}
