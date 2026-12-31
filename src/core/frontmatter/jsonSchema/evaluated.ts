/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the bookkeeping of evaluated properties and items of lib/compile/util.ts (mergeEvaluated, setEvaluated).
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import type { Evaluated, It, Kind } from "./types";

/**
 * Bookkeeping of what a schema evaluated, for `unevaluatedProperties` and `unevaluatedItems`: the
 * build-time kind of the set (nothing, fixed, all, only known at run time) decides which checks
 * exist, and a run-time set carries the names and the item count.
 */

/** The kind of a set after merging `from` into `to`; `toName` makes it a run-time set. */
export function mergeKind(from: Kind, to: Kind, toName: boolean): Kind {
  let res: Kind;
  if (to === undefined) res = from;
  else if (to === "dynamic" || from === "dynamic") res = "dynamic";
  else res = from === true ? true : "static";
  if (toName && res !== "dynamic") res = "dynamic";
  return res;
}

/** Merges the kinds a compiled sub-schema evaluated into the schema being built. */
export interface Merge {
  /** The parent shares the run-time set of the branch (the first merge of a run-time set into nothing). */
  aliasProps: boolean;
  aliasItems: boolean;
}

export function mergeIntoIt(
  it: It,
  sub: { props: Kind; items: Kind; propsRaw?: boolean; itemsRaw?: boolean },
  toName: boolean,
  unconditional = false,
): Merge {
  const merge: Merge = { aliasProps: false, aliasItems: false };
  if (it.props !== true && sub.props !== undefined) {
    const before = it.props;
    merge.aliasProps = toName && before === undefined && sub.props === "dynamic";
    it.props = mergeKind(sub.props, it.props, toName);
    // A set first made run-time by a merge that may not run is undefined on the other paths.
    if (toName && before !== "dynamic" && it.props === "dynamic") {
      if (!merge.aliasProps || sub.propsRaw || !unconditional) it.propsRaw = true;
    } else if (!toName && before === undefined && sub.props === "dynamic" && sub.propsRaw) it.propsRaw = true;
  }
  if (it.items !== true && sub.items !== undefined) {
    const before = it.items;
    merge.aliasItems = toName && before === undefined && sub.items === "dynamic";
    it.items = mergeKind(sub.items, it.items, toName);
    if (toName && before !== "dynamic" && it.items === "dynamic") {
      if (!merge.aliasItems || sub.itemsRaw || !unconditional) it.itemsRaw = true;
    } else if (!toName && before === undefined && sub.items === "dynamic" && sub.itemsRaw) it.itemsRaw = true;
  }
  return merge;
}

// @implements_req SwRS-MDOKFSTUDIO-FM-018
/** An empty set of property names: it has no prototype, so `constructor` is in it only once added. */
export function propSet(): Record<string, true> {
  return Object.create(null) as Record<string, true>;
}

export function markProp(ev: Evaluated | undefined, key: string): void {
  if (!ev || ev.props === true) return;
  ((ev.props ??= propSet()) as Record<string, true>)[key] = true;
}

export function markAllProps(ev: Evaluated | undefined): void {
  if (ev) ev.props = true;
}

export function markItems(ev: Evaluated | undefined, count: number): void {
  if (!ev || ev.items === true) return;
  if (!(ev.items !== undefined && ev.items > count)) ev.items = count;
}

export function markAllItems(ev: Evaluated | undefined): void {
  if (ev) ev.items = true;
}

export function mergeProps(to: Evaluated | undefined, from: Evaluated): void {
  if (!to || to.props === true || from.props === undefined) return;
  if (from.props === true) to.props = true;
  else Object.assign((to.props ??= propSet()) as Record<string, true>, from.props);
}

export function mergeItems(to: Evaluated | undefined, from: Evaluated): void {
  if (!to || to.items === true || from.items === undefined) return;
  if (from.items === true) to.items = true;
  else markItems(to, from.items);
}

export function mergeEvaluated(to: Evaluated | undefined, from: Evaluated): void {
  mergeProps(to, from);
  mergeItems(to, from);
}
