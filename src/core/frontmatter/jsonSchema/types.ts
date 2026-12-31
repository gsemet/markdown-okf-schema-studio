/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the compile environment of lib/compile/index.ts (SchemaEnv) and the error shape of lib/compile/errors.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
/** Shared types of the schema interpreter. */

export type Json = unknown;
export type SchemaObject = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** One validation error, shaped like an Ajv error. */
export interface ValidationError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  params: Record<string, unknown>;
  message: string;
}

/** What a schema evaluated on the current value, for `unevaluatedProperties` and `unevaluatedItems`. */
export interface Evaluated {
  // The set has no prototype (see `propSet`): a name of a built-in member is in it only once evaluated.
  props?: Record<string, true> | true;
  items?: number | true;
}

/** The state of one top-level validation. */
export interface Runtime {
  errors: ValidationError[];
  /** True inside `not` and the condition of `if`, where the first failure ends the schema. */
  quick: boolean;
  dynamicAnchors: Record<string, ValidateNode | undefined>;
}

export type ValidateNode = (
  data: unknown,
  path: string,
  rt: Runtime,
  ev: Evaluated | undefined,
) => boolean;

/**
 * A check pushes its errors. It returns `go` to continue after a failure inside a quick schema, and
 * `stop` to skip the rest of the schema (what a dynamic reference does in a quick schema).
 */
export type Check = (data: unknown, path: string, rt: Runtime, ev: Evaluated | undefined) => void | "go" | "stop";

/** How much of the value a schema evaluates at build time: nothing, a fixed set, all, or only known at run time. */
export type Kind = undefined | "static" | true | "dynamic";

export interface Compiled {
  /** Undefined when the schema accepts everything and reports nothing. */
  fn: ValidateNode | undefined;
  props: Kind;
  items: Kind;
  /** The run-time set may still be undefined where the schema ran (it was bound from a call). */
  propsRaw?: boolean;
  itemsRaw?: boolean;
}

export interface Registry {
  schemas: Map<string, Env>;
  refs: Map<string, string | Env>;
  compileEnv(env: Env): Env;
  compiling: Env[];
}

/** A schema compiled as one unit: the root, a referenced schema or a dynamic anchor. */
export class Env {
  // Looked up by a name a schema writes: no prototype, so `constructor` is in one only once set.
  refs: Record<string, SchemaObject | boolean | Env> = Object.create(null);
  dynamicAnchors: Record<string, true> = Object.create(null);
  validate: ValidateNode | undefined;
  evaluated: { props: Kind; items: Kind } | undefined;
  root: Env;
  baseId: string;
  localRefs: Record<string, SchemaObject> | undefined;
  meta: boolean | undefined;
  readonly schema: SchemaObject | boolean;
  readonly isRootUnit: boolean;
  /** The schema of this unit is asynchronous (a truthy `$async`): its validator returns a promise. */
  readonly isAsync: boolean;

  constructor(init: {
    schema: SchemaObject | boolean;
    root?: Env;
    baseId?: string;
    localRefs?: Record<string, SchemaObject>;
    meta?: boolean;
    isRootUnit?: boolean;
  }) {
    this.schema = init.schema;
    this.root = init.root ?? this;
    const id = typeof init.schema === "object" ? init.schema.$id : undefined;
    this.baseId = init.baseId ?? normalizeId(id);
    this.localRefs = init.localRefs;
    this.meta = init.meta;
    this.isRootUnit = init.isRootUnit ?? false;
    this.isAsync = typeof init.schema === "object" && init.schema !== null && Boolean(init.schema.$async);
  }
}

const TRAILING_SLASH_HASH = /#\/?$/;
export function normalizeId(id: string | undefined): string {
  return id ? id.replace(TRAILING_SLASH_HASH, "") : "";
}

/** The build context of one schema object. */
export interface It {
  schema: SchemaObject;
  env: Env;
  baseId: string;
  rootId: string;
  /** True for the schema a compile unit starts from. */
  isUnitRoot: boolean;
  props: Kind;
  items: Kind;
  /** The run-time set was taken as is from a called schema, so it can be missing. */
  propsRaw: boolean;
  /** The node keeps its own evaluated set, as a write to a set that may be undefined needs one. */
  ownTracking: boolean;
  itemsRaw: boolean;
  reg: Registry;
  /** Compiles a sub-schema (an object or a boolean) found in this schema. */
  sub(schema: unknown): Compiled;
  /** True when the sub-schema produces no code. */
  alwaysValid(schema: unknown): boolean;
}

export interface KCtx {
  it: It;
  keyword: string;
  /** The value of the keyword. */
  schema: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  parent: SchemaObject;
  /** The type group the rule is built for: `number` or `string` for `format`. */
  ruleType?: string;
  /** Registers what the schema evaluates whatever its value is, done before any check. */
  mark(fn: (data: unknown, ev: Evaluated | undefined) => void): void;
}

export interface KeywordDef {
  schemaType?: string | string[];
  allowUndefined?: boolean;
  dependencies?: string[];
  build?(c: KCtx): Check | undefined;
}

export function error(
  path: string,
  keyword: string,
  message: string,
  params: Record<string, unknown> = {},
): ValidationError {
  return { instancePath: path, schemaPath: "", keyword, params, message };
}
