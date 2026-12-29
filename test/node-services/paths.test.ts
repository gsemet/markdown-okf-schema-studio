import * as assert from "node:assert/strict";
import * as os from "node:os";
import { test } from "node:test";

import { osUserName } from "../../src/node-services/paths";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S2
test("the operating system user name is read once, and stays the same name", (t) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const read = t.mock.method(require("node:os") as typeof os, "userInfo");
  const first = osUserName();
  assert.equal(osUserName(), first);
  assert.equal(read.mock.callCount(), 1);
  assert.equal(first, os.userInfo().username);
});
