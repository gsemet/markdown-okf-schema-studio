import * as assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { decodeBase64, encodeBase64 } from "../../../src/core/files/base64";

// The chunked codec against Node's own, around its chunk size and up to the 10 MB image limit.

const CHUNK = 0x6000;

test("random bytes up to 10 MB encode and decode as Buffer does", () => {
  const sizes = [0, 1, 2, 3, 4, 5, 255, CHUNK - 1, CHUNK, CHUNK + 1, 2 * CHUNK + 2, 1_000_003, 10 * 1024 * 1024];
  for (const size of sizes) {
    const bytes = new Uint8Array(randomBytes(size));
    const expected = Buffer.from(bytes).toString("base64");
    // `ok`, not `equal`: a failed comparison of megabytes must not print them.
    assert.ok(encodeBase64(bytes) === expected, `${size} bytes encode`);
    assert.ok(Buffer.from(decodeBase64(expected)).equals(bytes), `${size} bytes decode`);
  }
});

test("unused bits before the padding are ignored, as Buffer ignores them", () => {
  assert.deepEqual([...decodeBase64("QR==")], [...Buffer.from("QR==", "base64")]);
  assert.deepEqual([...decodeBase64("QUF=")], [...Buffer.from("QUF=", "base64")]);
});
