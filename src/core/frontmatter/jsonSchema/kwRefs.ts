// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * lib/vocabularies/core/ref.ts and lib/vocabularies/dynamic (the dynamic references and anchors).
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { mergeIntoIt, mergeItems, mergeKind, mergeProps } from "./evaluated";
import { run } from "./kwApplicator";
import { resolveRef } from "./resolve";
import { Env } from "./types";
import type { Check, Evaluated, It, KCtx, KeywordDef, Kind, Runtime, ValidateNode } from "./types";

/**
 * `$ref` and the dynamic references (`$dynamicRef`, `$dynamicAnchor`, `$recursiveRef`,
 * `$recursiveAnchor`). A referenced schema without references of its own is built in place; any
 * other one is its own compile unit and is called, so that a recursive schema ends.
 */

type Mode = "none" | "uncond" | "cond";

/** Builds the call of a compile unit and merges what it evaluated into the caller. */
function callUnit(it: It, sch: Env, target: (rt: Runtime) => ValidateNode, unawaited = false): Check {
  if (sch.isAsync && !it.env.isAsync) throw new Error("async schema referenced by sync schema");
  const known = sch.evaluated;
  const decide = (kind: Kind, current: Kind): { mode: Mode; next: Kind; raw: boolean } => {
    if (current === true) return { mode: "none", next: current, raw: false };
    if (known && kind !== "dynamic") {
      if (kind === undefined) return { mode: "none", next: current, raw: false };
      return { mode: "uncond", next: mergeKind(kind, current, false), raw: false };
    }
    return { mode: "cond", next: mergeKind("dynamic", current, true), raw: current === undefined };
  };
  const props = decide(known?.props, it.props);
  const items = decide(known?.items, it.items);
  it.props = props.next;
  it.items = items.next;
  if (props.raw) it.propsRaw = true;
  if (items.raw) it.itemsRaw = true;
  const track = props.mode !== "none" || items.mode !== "none";
  return (data, path, rt, ev) => {
    const saved = rt.quick;
    rt.quick = false;
    const scratch: Evaluated | undefined = track && ev ? {} : undefined;
    const start = rt.errors.length;
    let ok: boolean;
    try {
      ok = target(rt)(data, path, rt, scratch);
    } catch (error) {
      if (!unawaited) throw error;
      ok = true;
    } finally {
      rt.quick = saved;
    }
    if (unawaited) {
      // The previous validator tested the promise of an asynchronous schema it did not await: always valid.
      rt.errors.length = start;
      ok = true;
    }
    if (scratch && ev) {
      if (props.mode === "uncond" || (props.mode === "cond" && ok)) mergeProps(ev, scratch);
      if (items.mode === "uncond" || (items.mode === "cond" && ok)) mergeItems(ev, scratch);
    }
  };
}

const lazyValidate = (env: Env) => (): ValidateNode => env.validate as ValidateNode;

const ref: KeywordDef = {
  schemaType: "string",
  build(c: KCtx): Check {
    const { it } = c;
    const text = c.schema as string;
    const { env } = it;
    const { root } = env;
    if ((text === "#" || text === "#/") && it.baseId === root.baseId) {
      const sch = env === root ? env : root;
      return callUnit(it, sch, lazyValidate(sch));
    }
    const target = resolveRef(it.reg, root, it.baseId, text);
    if (target === undefined) throw new MissingRefError(`can't resolve reference ${text} from id ${it.baseId}`);
    if (target instanceof Env) return callUnit(it, target, lazyValidate(target));
    const sub = it.sub(target);
    mergeIntoIt(it, sub, false);
    return (data, path, rt, ev) => {
      run(sub, data, path, rt, ev);
    };
  },
};

/** Thrown when a `$ref` leads nowhere; named as the previous validator named it. */
class MissingRefError extends Error {}

function dynamicAnchor(c: KCtx, anchor: string): Check {
  const { it } = c;
  it.env.root.dynamicAnchors[anchor] = true;
  let validate: () => ValidateNode;
  if (it.isUnitRoot) validate = lazyValidate(it.env);
  else {
    const { root } = it.env.root;
    const unit = new Env({
      schema: it.schema,
      root,
      baseId: root.baseId,
      localRefs: root.localRefs,
      meta: root.meta,
    });
    const compiled = it.reg.compileEnv(unit);
    validate = lazyValidate(compiled);
  }
  return (_data, _path, rt) => {
    if (!rt.dynamicAnchors[anchor]) rt.dynamicAnchors[anchor] = validate();
  };
}

function dynamicRef(c: KCtx, text: string): Check {
  const { it } = c;
  if (text[0] !== "#") throw new Error(`"${c.keyword}" only supports hash fragment reference`);
  const anchor = text.slice(1);
  const registered = Boolean(it.env.root.dynamicAnchors[anchor]);
  const own = lazyValidate(it.env);
  const call = callUnit(it, it.env, (rt) => (registered ? (rt.dynamicAnchors[anchor] ?? own()) : own()), it.env.isAsync);
  return (data, path, rt, ev) => {
    const quick = rt.quick;
    call(data, path, rt, ev);
    // The previous validator opened a block it never closed there: nothing after runs in a quick schema.
    if (quick) return "stop";
  };
}

export const refKeywords: Record<string, KeywordDef> = {
  $ref: ref,
  $comment: {},
  id: {
    build() {
      throw new Error('NOT SUPPORTED: keyword "id", use "$id" for schema ID');
    },
  },
  $dynamicAnchor: { schemaType: "string", build: (c) => dynamicAnchor(c, c.schema as string) },
  $dynamicRef: { schemaType: "string", build: (c) => dynamicRef(c, c.schema as string) },
  $recursiveAnchor: {
    schemaType: "boolean",
    build: (c) => (c.schema ? dynamicAnchor(c, "") : undefined),
  },
  $recursiveRef: { schemaType: "string", build: (c) => dynamicRef(c, c.schema as string) },
  type: { schemaType: ["string", "array"] },
  nullable: { schemaType: "boolean" },
  maxContains: { schemaType: "number" },
  minContains: { schemaType: "number" },
  "x-okf-link": {},
};
