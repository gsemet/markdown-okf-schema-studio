/**
 * A left-to-right reader of the tags in a piece of raw HTML: comments, closing tags and opening tags
 * with their attributes (quoted values may hold `>`). It reads the same tags as the regular
 * expression it replaces, in linear time: that expression, tried at every `<` of a text such as
 * 100 000 times `<script `, read to the end of the text each time.
 */

export interface TagMatch {
  /** Where the tag starts. */
  index: number;
  /** The tag as written, from `<` to `>`. */
  text: string;
  /** The name of a closing tag, as written. */
  closing?: string;
  /** The name of an opening tag, as written. */
  opening?: string;
}

const CLOSING = /<\/([A-Za-z][\w-]*)\s*>/uy;
const OPENING = /<([A-Za-z][\w-]*)/uy;
const DELIMITER = /[>"']/gu;

/**
 * Finds where a tag ends: after its first `>` outside a quoted value. It remembers the answers, so
 * no stretch of the text is read twice.
 */
export class TagEnds {
  /** From a position outside a quoted value: the end of the tag, or -1 when it has none. */
  private readonly ends = new Map<number, number>();
  /** The first position from which each quote character has no closing one. */
  private readonly noClose = new Map<string, number>();
  private gapFrom = -1;
  private gapTo = -1;
  private noDelimiterFrom = Number.MAX_SAFE_INTEGER;

  constructor(private readonly value: string) {}

  /** The end (after the `>`) of the tag whose attributes are read from `start`, or -1. */
  endFrom(start: number): number {
    const { value } = this;
    const path: number[] = [];
    let result = -1;
    for (let position = start; ;) {
      const known = this.ends.get(position);
      if (known !== undefined) {
        result = known;
        break;
      }
      path.push(position);
      const delimiter = this.delimiterFrom(position);
      if (delimiter < 0) break;
      const character = value[delimiter]!;
      if (character === ">") {
        result = delimiter + 1;
        break;
      }
      // Every tag that reads up to this quote ends where the first one did: its closing quote is
      // searched once.
      if (delimiter > position) {
        const shared = this.ends.get(delimiter);
        if (shared !== undefined) {
          result = shared;
          break;
        }
        path.push(delimiter);
      }
      const failed = this.noClose.get(character);
      if (failed !== undefined && delimiter >= failed) break;
      const close = value.indexOf(character, delimiter + 1);
      if (close < 0) {
        this.noClose.set(character, delimiter);
        break;
      }
      position = close + 1;
    }
    for (const position of path) this.ends.set(position, result);
    return result;
  }

  /** The next `>` or quote at or after `position`, or -1; positions in one stretch share one search. */
  private delimiterFrom(position: number): number {
    if (position >= this.noDelimiterFrom) return -1;
    if (position >= this.gapFrom && position <= this.gapTo) return this.gapTo;
    DELIMITER.lastIndex = position;
    const found = DELIMITER.exec(this.value);
    const at = found ? found.index : -1;
    if (at < 0) {
      this.noDelimiterFrom = position;
      return -1;
    }
    this.gapFrom = position;
    this.gapTo = at;
    return at;
  }
}

export class TagScanner {
  private readonly ends: TagEnds;
  private commentsEnd = true;

  constructor(private readonly value: string) {
    this.ends = new TagEnds(value);
  }

  /** The next tag that starts at or after `from`, or undefined. */
  next(from: number): TagMatch | undefined {
    const { value } = this;
    for (let at = value.indexOf("<", from); at >= 0; at = value.indexOf("<", at + 1)) {
      const found = this.tagAt(at);
      if (found) return found;
    }
    return undefined;
  }

  private tagAt(at: number): TagMatch | undefined {
    const { value } = this;
    if (value.startsWith("<!--", at)) {
      if (!this.commentsEnd) return undefined;
      const close = value.indexOf("-->", at + 4);
      if (close < 0) {
        this.commentsEnd = false;
        return undefined;
      }
      return { index: at, text: value.slice(at, close + 3) };
    }
    if (value.charCodeAt(at + 1) === 47) {
      CLOSING.lastIndex = at;
      const closing = CLOSING.exec(value);
      return closing ? { index: at, text: closing[0], closing: closing[1] } : undefined;
    }
    OPENING.lastIndex = at;
    const opening = OPENING.exec(value);
    if (!opening) return undefined;
    const end = this.ends.endFrom(OPENING.lastIndex);
    return end < 0 ? undefined : { index: at, text: value.slice(at, end), opening: opening[1] };
  }
}
