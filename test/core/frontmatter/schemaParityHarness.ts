import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

import { compileSchema } from "../../../src/core/frontmatter/jsonSchema";
import { boundedRegExp, takeUncheckedPatterns } from "../../../src/core/frontmatter/patternGuard";

/**
 * Runs a schema and values through the previous validator (Ajv configured as `schemaValidator.ts`
 * configured it) and through the interpreter, and says where they differ.
 */

export interface RunOutcome {
  thrown?: string;
  valid?: boolean;
  errors?: unknown[][];
  /** What the promise of an asynchronous schema settled with, once it has. */
  settled?: unknown;
  unchecked: string[];
}

export interface Outcome {
  compile: RunOutcome;
  runs: RunOutcome[];
  /** The promises of asynchronous schemas, still to settle. */
  pending: Array<Promise<void>>;
}

interface ErrorLike {
  instancePath: string;
  keyword: string;
  message?: string;
  params?: Record<string, unknown>;
}

function summarize(errors: ErrorLike[] | null | undefined): unknown[][] {
  return (errors ?? []).map((e) => [e.instancePath, e.keyword, e.message, e.params?.missingProperty]);
}

function thrownText(error: unknown): string {
  return error instanceof Error ? `${error.constructor.name}: ${error.message}` : String(error);
}

type Validate = ((data: unknown) => boolean) & { errors?: ErrorLike[] | null };

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

function settle(run: RunOutcome, promise: PromiseLike<unknown>): Promise<void> {
  return Promise.resolve(promise).then(
    (value) => {
      run.settled = { resolved: value };
    },
    (error: unknown) => {
      const e = error as { errors?: ErrorLike[]; validation?: unknown; ajv?: unknown };
      run.settled = {
        rejected: thrownText(error),
        errors: e.errors ? summarize(e.errors) : undefined,
        flags: [e.validation, e.ajv],
        keys: error && typeof error === "object" ? Object.keys(error) : [],
      };
    },
  );
}

function execute(compile: () => Validate, values: unknown[]): Outcome {
  takeUncheckedPatterns();
  let validate: Validate;
  try {
    validate = compile();
  } catch (error) {
    return { compile: { thrown: thrownText(error), unchecked: takeUncheckedPatterns() }, runs: [], pending: [] };
  }
  const result: Outcome = { compile: { unchecked: takeUncheckedPatterns() }, runs: [], pending: [] };
  for (const value of values) {
    try {
      const valid = validate(value);
      const run: RunOutcome = { valid, errors: summarize(validate.errors), unchecked: takeUncheckedPatterns() };
      if (isThenable(valid)) {
        // A promise says nothing by itself: what it settles with is compared once it has.
        run.valid = "[promise]" as unknown as boolean;
        result.pending.push(settle(run, valid));
      }
      result.runs.push(run);
    } catch (error) {
      result.runs.push({ thrown: thrownText(error), unchecked: takeUncheckedPatterns() });
    }
  }
  return result;
}

function newAjv(): Ajv2020 {
  const ajv = new Ajv2020({
    allErrors: true,
    addUsedSchema: false,
    strict: false,
    // A field the document does not hold is absent, `constructor` included (Ajv's default reads it).
    ownProperties: true,
    // The warning of an unknown format is the one accepted difference: it is not printed.
    logger: false,
    code: { regExp: boundedRegExp as never },
  });
  addFormats(ajv as never);
  ajv.addKeyword({ keyword: "x-okf-link", valid: true });
  return ajv;
}

export function runPrevious(schema: unknown, values: unknown[]): Outcome {
  return execute(() => newAjv().compile(structuredClone(schema) as never) as Validate, values);
}

export function runInterpreter(schema: unknown, values: unknown[]): Outcome {
  return execute(() => compileSchema(structuredClone(schema)) as Validate, values);
}

/**
 * The previous validator calls a `$dynamicRef` target of an asynchronous schema without awaiting it,
 * so a refusal there is a rejected promise nobody handles. That is what is being compared, not a
 * failure of the test: those rejections are let through while such a schema runs.
 */
async function withoutUnhandledRejections<T>(run: () => Promise<T>): Promise<T> {
  const listeners = process.listeners("unhandledRejection");
  process.removeAllListeners("unhandledRejection");
  process.on("unhandledRejection", () => undefined);
  try {
    const result = await run();
    await new Promise((resolve) => setImmediate(resolve));
    return result;
  } finally {
    process.removeAllListeners("unhandledRejection");
    for (const listener of listeners) process.on("unhandledRejection", listener);
  }
}

/** The description of the first difference, or undefined when the two agree. */
export async function difference(schema: unknown, values: unknown[]): Promise<string | undefined> {
  const asynchronous = typeof schema === "object" && schema !== null && JSON.stringify(schema).includes('"$async"');
  return asynchronous ? withoutUnhandledRejections(() => compare(schema, values)) : compare(schema, values);
}

async function compare(schema: unknown, values: unknown[]): Promise<string | undefined> {
  const previous = runPrevious(schema, values);
  const actual = runInterpreter(schema, values);
  await Promise.all([...previous.pending, ...actual.pending]);
  const head = `schema ${JSON.stringify(schema).slice(0, 600)}`;
  if (JSON.stringify(previous.compile) !== JSON.stringify(actual.compile)) {
    return `${head}\ncompile previous: ${JSON.stringify(previous.compile)}\ncompile interpreter: ${JSON.stringify(actual.compile)}`;
  }
  if (previous.runs.length !== actual.runs.length) return `${head}\nrun counts differ`;
  const index = previous.runs.findIndex((run, i) => JSON.stringify(run) !== JSON.stringify(actual.runs[i]));
  if (index < 0) return undefined;
  return `${head}\nvalue ${String(JSON.stringify(values[index]))}\nprevious: ${JSON.stringify(previous.runs[index])}\ninterpreter: ${JSON.stringify(actual.runs[index])}`;
}
