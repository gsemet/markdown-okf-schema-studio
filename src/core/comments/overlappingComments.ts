/**
 * Comments that overlap: several openings before one `-->` make one comment each, and each holds all
 * the later ones. These helpers let a reader of the comment list do the shared work once, with the
 * same result. Pure module.
 */

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/**
 * The comments that no earlier one of the list holds. The list is in the order of the starts, and a
 * comment that starts inside an earlier one ends with it (at the same `-->`), so what is kept covers
 * all the text of the list.
 */
export function outermostComments<Comment extends { end: number }>(comments: readonly Comment[]): Comment[] {
  let reach = 0;
  return comments.filter((comment) => {
    if (comment.end <= reach) return false;
    reach = comment.end;
    return true;
  });
}

/** How many numbers of `sorted`, in rising order, are lower than `limit`. */
export function countBelow(sorted: readonly number[], limit: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle]! < limit) low = middle + 1;
    else high = middle;
  }
  return low;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** The lines of ranges given in the order of their first line, both ends included, each added once. */
export function linesOfRanges(ranges: Iterable<readonly [first: number, last: number]>): Set<number> {
  const lines = new Set<number>();
  let next = 0;
  for (const [first, last] of ranges) {
    // The lines from `first` to `next` (excluded) are those of an earlier range.
    for (let line = Math.max(first, next); line <= last; line += 1) lines.add(line);
    next = Math.max(next, last + 1);
  }
  return lines;
}
