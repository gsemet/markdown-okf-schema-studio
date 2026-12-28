import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  aboveOf, belowOf, holderOf, locateRun, nearestMapped, prepareRunBlocks, type RunLines,
} from "../../src/page/features/blankRunHosts";
import { createMappedBlocks } from "../../src/page/features/mappedBlocks";
import type { PageRuntime } from "../../src/page/features/pageRuntime";

/**
 * The search of the top-level blocks around a run of blank lines (features/blankRunHosts.ts), which
 * bisects blocks prepared once, against a plain copy of the search that went through every block for
 * each run, on generated lists. No test here reads a clock.
 */

interface FakeElement {
  tagName: string;
  className: string;
  parentElement: FakeElement | null;
  getAttribute(name: string): string | null;
}

function element(tagName: string, attributes: Record<string, string> = {}, parent: FakeElement | null = null): FakeElement {
  return { tagName, className: "", parentElement: parent, getAttribute: (name) => attributes[name] ?? null };
}

const blocksOfPage = createMappedBlocks({} as Document, {} as never);
const rt = { blocks: blocksOfPage } as unknown as PageRuntime;
const lineAt = (block: HTMLElement): number => blocksOfPage.blockRange(block).line;

// The plain copy of the former search: it reads every block for each run.
const isProperties = (block: HTMLElement): boolean => block.getAttribute("data-okf-properties") !== null;

function inFootnote(block: HTMLElement): boolean {
  for (let parent = block.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === "LI" && parent.getAttribute("data-okf-footnote-line") !== null) return true;
  }
  return false;
}

const isBody = (block: HTMLElement): boolean => !isProperties(block) && !inFootnote(block);

const isQuoteLike = (block: HTMLElement): boolean => block.tagName === "BLOCKQUOTE"
  || (block.tagName === "ASIDE" && block.getAttribute("data-okf-github-alert") !== null);

function holds(block: HTMLElement, run: RunLines): boolean {
  const range = blocksOfPage.blockRange(block);
  return isQuoteLike(block)
    ? range.line <= run.line && run.endLine <= range.endLine
    : range.line < run.line && run.endLine < range.endLine;
}

const formerHolder = (run: RunLines, blocks: readonly HTMLElement[]): HTMLElement | undefined =>
  blocks.find((block) => isBody(block) && holds(block, run));

function formerAbove(run: RunLines, blocks: readonly HTMLElement[]): HTMLElement | undefined {
  let above: HTMLElement | undefined;
  let aboveLine = 0;
  for (const block of blocks) {
    const line = lineAt(block);
    if (isBody(block) && line < run.line && line >= aboveLine) {
      above = block;
      aboveLine = line;
    }
  }
  return above ?? blocks.find(isProperties);
}

function formerBelow(run: RunLines, blocks: readonly HTMLElement[]): HTMLElement | undefined {
  let below: HTMLElement | undefined;
  let belowLine = Number.POSITIVE_INFINITY;
  for (const block of blocks) {
    const line = lineAt(block);
    if (isBody(block) && line > run.endLine && line < belowLine) {
      below = block;
      belowLine = line;
    }
  }
  return below;
}

function formerNearest(run: RunLines, blocks: readonly HTMLElement[], direction: -1 | 1): HTMLElement | undefined {
  let found: HTMLElement | undefined;
  let foundLine = direction < 0 ? 0 : Number.POSITIVE_INFINITY;
  for (const block of blocks) {
    if (isProperties(block)) continue;
    const line = lineAt(block);
    if (direction < 0 ? line < run.line && line >= foundLine : line > run.endLine && line < foundLine) {
      found = block;
      foundLine = line;
    }
  }
  return found;
}

/** A generator of numbers from 0 to `below - 1`, the same for the same seed (mulberry32). */
function seeded(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * below);
  };
}

/** A top-level block on one of the first 30 lines, reaching up to 8 lines further. */
function generateBlock(next: (below: number) => number): HTMLElement {
  const line = 1 + next(30);
  const attributes: Record<string, string> = {
    "data-sphinx-source-line": String(line),
    "data-sphinx-source-end-line": String(line + next(9)),
  };
  if (next(10) === 0) attributes["data-okf-properties"] = "";
  if (next(10) === 0) attributes["data-okf-folded"] = "";
  const tag = ["P", "BLOCKQUOTE", "ASIDE", "DIV", "UL"][next(5)]!;
  if (tag === "ASIDE") attributes["data-okf-github-alert"] = "true";
  const footnote = next(7) === 0 ? element("LI", { "data-okf-footnote-line": String(line) }) : null;
  return element(tag, attributes, footnote) as unknown as HTMLElement;
}

const CASES = [
  "blocks on one line above a run", "blocks on one line below a run", "a holder before a later block that does not hold",
  "a quote that holds on its first or last line", "a footnote block nearest to a run", "the properties section above a run",
  "a folded block next to a run", "a run before the first block", "a run after the last block",
] as const;

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S9
test("the bisecting search finds the blocks the former search found", () => {
  const next = seeded(730);
  const seen = new Set<(typeof CASES)[number]>();
  const meet = (name: (typeof CASES)[number], met: boolean): void => {
    if (met) seen.add(name);
  };
  for (let list = 0; list < 3000; list += 1) {
    // Line order, blocks of one line in the order they were made, as the read of the page gives them.
    const blocks = Array.from({ length: next(13) }, () => generateBlock(next)).sort((left, right) => lineAt(left) - lineAt(right));
    const prepared = prepareRunBlocks(rt, blocks);
    for (let count = 0; count < 12; count += 1) {
      const line = 1 + next(42);
      const run = { line, endLine: line + next(3) };
      const where = () => `list ${list}, run ${run.line}-${run.endLine} of ${blocks.map((block) => {
        const range = blocksOfPage.blockRange(block);
        return `${block.tagName}${isProperties(block) ? "(properties)" : ""}${inFootnote(block) ? "(footnote)" : ""}`
          + ` ${range.line}-${range.endLine}`;
      }).join(", ")}`;
      const holder = formerHolder(run, blocks);
      const above = formerAbove(run, blocks);
      const below = formerBelow(run, blocks);
      const nearestAbove = formerNearest(run, blocks, -1);
      const nearestBelow = formerNearest(run, blocks, 1);
      assert.equal(holderOf(run, prepared), holder, `holder, ${where()}`);
      assert.equal(aboveOf(run, prepared), above, `above, ${where()}`);
      assert.equal(belowOf(run, prepared), below, `below, ${where()}`);
      assert.equal(nearestMapped(run, prepared, -1), nearestAbove, `nearest above, ${where()}`);
      assert.equal(nearestMapped(run, prepared, 1), nearestBelow, `nearest below, ${where()}`);

      const folded = [above, below].some((block) => block?.getAttribute("data-okf-folded") != null);
      const footnoteNear = [nearestAbove, nearestBelow].some((block) => block !== undefined && inFootnote(block));
      // With no holder and no footnote near, the run goes after the block above, unless a block is folded.
      if (!holder && !footnoteNear) {
        assert.deepEqual(locateRun(rt, run, prepared, undefined as never), folded ? undefined : { above }, where());
      }

      const sharesLine = (found: HTMLElement | undefined): boolean => found !== undefined && !isProperties(found)
        && blocks.some((block) => block !== found && isBody(block) && lineAt(block) === lineAt(found));
      meet("blocks on one line above a run", sharesLine(above));
      meet("blocks on one line below a run", sharesLine(below));
      meet("a holder before a later block that does not hold", holder !== undefined
        && blocks.slice(blocks.indexOf(holder) + 1).some((block) => isBody(block) && lineAt(block) < run.line && !holds(block, run)));
      meet("a quote that holds on its first or last line", holder !== undefined && isQuoteLike(holder)
        && (lineAt(holder) === run.line || blocksOfPage.blockRange(holder).endLine === run.endLine));
      meet("a footnote block nearest to a run", footnoteNear);
      meet("the properties section above a run", above !== undefined && isProperties(above));
      meet("a folded block next to a run", folded);
      meet("a run before the first block", blocks.length > 0 && run.endLine < lineAt(blocks[0]!));
      meet("a run after the last block", blocks.length > 0 && run.line > lineAt(blocks.at(-1)!));
    }
  }
  assert.deepEqual(CASES.filter((name) => !seen.has(name)), [], "every case was generated");
});
