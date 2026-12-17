import { test } from "node:test";

import { assertCopy, at } from "./rawCopyBalanceSupport";

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("a single-tilde pair cut at its start gets its missing tilde, like a double one", async () => {
  await assertCopy("~old~ and *new*", at("old", 1), at("new", 1), "ld~ and *n", "~ld~ and *n*");
  await assertCopy("~~old~~ and *new*", at("old", 1), at("new", 1), "ld~~ and *n", "~~ld~~ and *n*");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("tilde runs of different lengths are not a pair: nothing is added", async () => {
  await assertCopy("~old~~ and *new*", at("old", 1), at("new", 1), "ld~~ and *n", "ld~~ and *n*");
});
