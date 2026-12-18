import type { CommentSelection } from "./inFileFormat";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
/**
 * What the page sends to move the two edges of a thread written on text (CR 629): the new passage, as
 * a selection of the page shown (its two edges), like the selection of a new comment.
 */
export interface TextRetarget {
  kind: "text";
  selection: Extract<CommentSelection, { kind: "range" }>;
}
