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

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("a single tilde glued between two letters or digits is no strike: the copy is the text as written", async () => {
  await assertCopy("5~10 and 20~30 and *new*", at("10", 1), at("new", 1), "0 and 20~30 and *n", "0 and 20~30 and *n*");
  await assertCopy("a~b~c and *new*", at("b", 0), at("new", 1), "b~c and *n", "b~c and *n*");
});
