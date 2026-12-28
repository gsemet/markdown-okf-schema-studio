/**
 * What a planner of a comment action gives: the edits of the document and what tells the session how
 * the page can show them, or why the action is refused. Plain data.
 */

import type { TextEdit } from "../edits/textEdit";
import type { PlacedRender } from "./inFilePlacement";
import type { DocumentThread } from "./inFileThreads";
import type { ThreadChangeUpdate } from "./threadChangeUpdate";
import type { ThreadActionKind } from "./threadOnlyChange";

export const DOCUMENT_CHANGED = "The document changed meanwhile. Try again.";

/** The thread an action changes and how: what the classifier of a thread-only change needs. */
export interface ThreadChange {
  thread: DocumentThread;
  kind: ThreadActionKind;
}

/**
 * The edits of one action, or why it cannot run. An action on a thread of the document names its
 * `change`, and one that writes a new thread the pages its placement check rendered (`rendered`), so
 * the session can take it for a change the page applies in place. A comment job has compared them
 * already and names the `update` itself.
 */
export type PlannedComment =
  | {
    edits: readonly TextEdit[];
    change?: ThreadChange;
    rendered?: PlacedRender;
    /** The markers of a text thread move: `rendered` holds the page before (of the text as it is) and after. */
    moved?: true;
    update?: ThreadChangeUpdate;
  }
  | { refused: string; conflict?: true };
