import * as assert from "node:assert/strict";
import { test } from "node:test";

import { comparablePath, isSameFilePath } from "../shared/pathIdentity";

test("on Windows the drive letter compares without case", () => {
  assert.equal(isSameFilePath("c:\\Users\\a\\note.md", "C:\\Users\\a\\note.md", "win32"), true);
  assert.equal(isSameFilePath("C:\\Users\\a\\note.md", "c:\\Users\\a\\note.md", "win32"), true);
  assert.equal(comparablePath("c:\\Users\\a", "win32"), comparablePath("C:\\Users\\a", "win32"));
  assert.equal(isSameFilePath("d:\\note.md", "C:\\note.md", "win32"), false);
});

test("on Windows both separators compare equal", () => {
  assert.equal(isSameFilePath("c:/Users/a/note.md", "C:\\Users\\a\\note.md", "win32"), true);
});

test("on Windows the case after the drive letter still counts", () => {
  assert.equal(isSameFilePath("C:\\Users\\a\\Note.md", "C:\\Users\\a\\note.md", "win32"), false);
});

test("elsewhere paths compare as they are", () => {
  assert.equal(isSameFilePath("/tmp/a/note.md", "/tmp/a/note.md", "linux"), true);
  assert.equal(isSameFilePath("/tmp/a/Note.md", "/tmp/a/note.md", "linux"), false);
  assert.equal(isSameFilePath("c:/note.md", "C:/note.md", "linux"), false);
  assert.equal(isSameFilePath("/tmp/a\\note.md", "/tmp/a/note.md", "darwin"), false);
});

test("no path names no file", () => {
  assert.equal(isSameFilePath(undefined, "C:\\note.md", "win32"), false);
  assert.equal(comparablePath(undefined, "win32"), undefined);
});
