/*
 * Derived from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * lib/runtime/validation_error.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import type { ValidationError as ErrorItem } from "./types";

/**
 * What the promise of an asynchronous schema (`$async`) rejects with when the value is invalid, as
 * the previous validator did: the message `validation failed`, the list of errors and two flags.
 */
export class ValidationError extends Error {
  readonly errors: ErrorItem[];
  readonly validation = true;
  readonly ajv = true;

  constructor(errors: ErrorItem[]) {
    super("validation failed");
    this.errors = errors;
  }
}
