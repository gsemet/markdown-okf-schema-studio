import assert from "node:assert/strict";
import { test } from "node:test";

import { compileSchema } from "../../../src/core/frontmatter/jsonSchema";
import { allCases, POOL } from "./schemaParityCorpus";
import { fuzzCases } from "./schemaParityFuzz";

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-084#S2
test("the interpreter builds and runs the whole corpus with eval and the Function constructor stubbed to throw", () => {
  const realFunction = globalThis.Function;
  const realEval = globalThis.eval;
  const stub = function stub(): never {
    throw new Error("code generation is forbidden");
  };
  let built = 0;
  let accepted = 0;
  let rejected = 0;
  const forbidden: string[] = [];
  const cases = [...allCases(), ...fuzzCases(400, 4242)];
  // Resolve everything the loop needs before the stubs go in.
  const values = POOL;
  globalThis.Function = stub as unknown as FunctionConstructor;
  globalThis.eval = stub as typeof eval;
  try {
    // The stubs are live: code generation fails here, as it would under a strict CSP.
    assert.throws(() => Reflect.construct(globalThis.Function, ["return 1"]), /forbidden/);
    assert.throws(() => (globalThis.eval as (code: string) => unknown).call(globalThis, "1"), /forbidden/);
    for (const entry of cases) {
      let validate: ReturnType<typeof compileSchema>;
      try {
        validate = compileSchema(structuredClone(entry.schema));
      } catch (error) {
        if (error instanceof Error && error.message === "code generation is forbidden") forbidden.push(entry.name);
        continue;
      }
      built += 1;
      for (const value of entry.values ?? values) {
        try {
          const result: unknown = validate(value);
          if (result && typeof (result as PromiseLike<unknown>).then === "function") {
            // An asynchronous schema answers with a promise: a refusal must not stay unhandled.
            (result as PromiseLike<unknown>).then(undefined, () => undefined);
            accepted += 1;
          } else if (result) accepted += 1;
          else rejected += 1;
        } catch (error) {
          if (error instanceof Error && error.message === "code generation is forbidden") forbidden.push(entry.name);
        }
      }
    }
  } finally {
    globalThis.Function = realFunction;
    globalThis.eval = realEval;
  }
  assert.deepEqual(forbidden, []);
  assert.ok(built > 300, `schemas built: ${built}`);
  assert.ok(accepted > 1000 && rejected > 1000, `accepted ${accepted}, rejected ${rejected}`);
});
