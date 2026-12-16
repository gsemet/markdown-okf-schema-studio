// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * lib/vocabularies/applicator (prefixItems, items, contains) and lib/vocabularies/unevaluated/unevaluatedItems.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { markAllItems, markItems, mergeKind } from "./evaluated";
import { run } from "./kwApplicator";
import { error } from "./types";
import type { Check, Compiled, KCtx, KeywordDef } from "./types";

/**
 * The keywords that apply schemas to the items of an array: `prefixItems`, `items`, `contains` and
 * `unevaluatedItems`, with the bookkeeping of the items each one evaluated.
 */

const prefixItems: KeywordDef = {
  schemaType: ["array"],
  build(c: KCtx): Check | undefined {
    const { it } = c;
    const list = c.schema as unknown[];
    if (list.length && it.items !== true) {
      it.items = mergeKind("static", it.items, false);
      c.mark((_data, ev) => markItems(ev, list.length));
    }
    const subs: Array<{ index: number; sub: Compiled }> = [];
    list.forEach((schema, index) => {
      if (it.alwaysValid(schema)) return;
      subs.push({ index, sub: it.sub(schema) });
    });
    if (subs.length === 0) return undefined;
    return (data, path, rt) => {
      const items = data as unknown[];
      let assigned = false;
      for (const { index, sub } of subs) {
        if (!(items.length > index)) {
          // In a quick schema the rest waits on a flag no item has set yet.
          if (rt.quick && !assigned) return "stop";
          continue;
        }
        assigned = true;
        const before = rt.errors.length;
        run(sub, items[index], `${path}/${index}`, rt, undefined);
        if (rt.quick && rt.errors.length > before) return;
      }
    };
  },
};

const items: KeywordDef = {
  schemaType: ["object", "boolean"],
  build(c: KCtx): Check | undefined {
    const { it, parent } = c;
    const schema = c.schema as unknown;
    it.items = true;
    c.mark((_data, ev) => markAllItems(ev));
    if (it.alwaysValid(schema)) return undefined;
    const prefix = parent.prefixItems as unknown[] | undefined;
    if (prefix) {
      const count = prefix.length;
      if (schema === false) {
        return (data, path, rt) => {
          if (!((data as unknown[]).length <= count)) {
            rt.errors.push(error(path, "items", `must NOT have more than ${count} items`, { limit: count }));
          }
        };
      }
      if (typeof schema === "object") {
        const sub = it.sub(schema);
        return (data, path, rt) => {
          const list = data as unknown[];
          for (let i = count; i < list.length; i++) {
            const before = rt.errors.length;
            run(sub, list[i], `${path}/${i}`, rt, undefined);
            if (rt.quick && rt.errors.length > before) return;
          }
        };
      }
      return undefined;
    }
    const sub = it.sub(schema);
    return (data, path, rt) => {
      const list = data as unknown[];
      for (let i = 0; i < list.length; i++) {
        const before = rt.errors.length;
        run(sub, list[i], `${path}/${i}`, rt, undefined);
        if (rt.quick && rt.errors.length > before) return;
      }
    };
  },
};

const contains: KeywordDef = {
  schemaType: ["object", "boolean"],
  build(c: KCtx): Check | undefined {
    const { it, parent } = c;
    const min = (parent.minContains === undefined ? 1 : parent.minContains) as number;
    const max = parent.maxContains as number | undefined;
    const fail: Check = (_data, path, rt) => {
      const message =
        max === undefined
          ? `must contain at least ${min} valid item(s)`
          : `must contain at least ${min} and no more than ${max} valid item(s)`;
      rt.errors.push(
        error(path, "contains", message, max === undefined ? { minContains: min } : { minContains: min, maxContains: max }),
      );
    };
    if (max === undefined && min === 0) return undefined;
    if (max !== undefined && min > max) return fail;
    if (it.alwaysValid(c.schema)) {
      return (data, path, rt, ev) => {
        const len = (data as unknown[]).length;
        if (!(len >= min && (max === undefined || len <= max))) fail(data, path, rt, ev);
      };
    }
    it.items = true;
    c.mark((_data, ev) => markAllItems(ev));
    const sub = it.sub(c.schema);
    return (data, path, rt, ev) => {
      const list = data as unknown[];
      const start = rt.errors.length;
      let valid: boolean;
      const countLoop = (): void => {
        let count = 0;
        for (let i = 0; i < list.length; i++) {
          const ok = run(sub, list[i], `${path}/${i}`, rt, undefined);
          if (!ok) continue;
          count++;
          if (max === undefined) {
            if (count >= min) {
              valid = true;
              break;
            }
          } else {
            if (count > max) {
              valid = false;
              break;
            }
            if (min === 1) valid = true;
            else if (count >= min) valid = true;
          }
        }
      };
      if (max === undefined && min === 1) {
        valid = false;
        for (let i = 0; i < list.length; i++) {
          valid = run(sub, list[i], `${path}/${i}`, rt, undefined);
          if (valid) break;
        }
      } else if (min === 0) {
        valid = true;
        if (max !== undefined && list.length > 0) countLoop();
      } else {
        valid = false;
        countLoop();
      }
      if (valid) rt.errors.length = start;
      else fail(data, path, rt, ev);
    };
  },
};

const unevaluatedItems: KeywordDef = {
  schemaType: ["boolean", "object"],
  build(c: KCtx): Check | undefined {
    const { it } = c;
    const schema = c.schema as unknown;
    const kind = it.items;
    if (kind === true) return undefined;
    const raw = it.itemsRaw;
    let check: Check | undefined;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const evaluatedItems = (ev: any): any => (kind === "dynamic" && raw ? ev?.items : (ev?.items ?? 0));
    if (schema === false) {
      check = (data, path, rt, ev) => {
        const evaluated = evaluatedItems(ev);
        if ((data as unknown[]).length > evaluated) {
          rt.errors.push(
            error(path, "unevaluatedItems", `must NOT have more than ${evaluated} items`, { limit: evaluated }),
          );
        }
      };
    } else if (typeof schema === "object" && !it.alwaysValid(schema)) {
      const sub = it.sub(schema);
      check = (data, path, rt, ev) => {
        const list = data as unknown[];
        const from = evaluatedItems(ev);
        if (list.length <= from) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (let i: any = from; i < list.length; i++) {
          const before = rt.errors.length;
          run(sub, list[i], `${path}/${i}`, rt, undefined);
          if (rt.quick && rt.errors.length > before) return;
        }
      };
    }
    it.items = true;
    return check;
  },
};

export const itemsKeywords: Record<string, KeywordDef> = {
  prefixItems,
  items,
  contains,
  unevaluatedItems,
};
