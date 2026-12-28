/**
 * The entry of the embeddable Studio (CR 596): importing it loads nothing, and `createStudio` refuses
 * options that cannot work with a TypeError, before it creates anything.
 */

import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

import type { StudioFiles, StudioOptions } from "../../src/host-web/types";
import { createWebStudio } from "../../src/host-web/webStudio";
import { fakeApp, fakeContainer, FakeFrame } from "./harness";

const entryPath = require.resolve("../../src/host-web/index");

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S1
test("importing the entry loads no other module and exports createStudio alone", () => {
  // A fresh process: this one already holds the web host, for the other tests of the file.
  const script = `
    const entry = require(${JSON.stringify(entryPath)});
    const loaded = Object.keys(require.cache).map((file) => file.replace(/\\\\/g, "/").split("/").slice(-2).join("/"));
    process.stdout.write(JSON.stringify({ exports: Object.keys(entry), loaded, type: typeof entry.createStudio }));
  `;
  const output = JSON.parse(execFileSync(process.execPath, ["-e", script], { encoding: "utf8" })) as { exports: string[]; loaded: string[]; type: string };
  assert.deepEqual(output.exports, ["createStudio"], "no type is a value: only createStudio is exported");
  assert.equal(output.type, "function");
  assert.deepEqual(output.loaded, ["host-web/index.js"], "the entry loads nothing: the web host comes with the first createStudio");
});

function options(overrides: Record<string, unknown> = {}): StudioOptions {
  const files: StudioFiles = fakeApp().files;
  return { path: "a.md", text: "x", theme: "light", files, onChange: () => undefined, onOpen: () => undefined, ...overrides } as StudioOptions;
}

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S4
test("options that cannot work are refused with a TypeError, and nothing is created", async () => {
  const bad: Array<[string, Record<string, unknown>]> = [
    ["a path with a dot segment", { path: "./a.md" }],
    ["a path with a parent segment", { path: "../a.md" }],
    ["an absolute path", { path: "/a.md" }],
    ["a path with a backslash", { path: "docs\\a.md" }],
    ["an empty path", { path: "" }],
    ["a path that is no string", { path: 5 }],
    ["a text that is no string", { text: undefined }],
    ["an unknown mode", { mode: "admin" }],
    ["an unknown theme", { theme: "sepia" }],
    ["no theme", { theme: undefined }],
    ["no onChange", { onChange: undefined }],
    ["no onOpen", { onOpen: undefined }],
    ["no files", { files: undefined }],
    ["files without url", { files: { read: () => Promise.resolve(null), list: () => Promise.resolve([]) } }],
    ["hidden comments that are a text", { hiddenComments: "markspec:" }],
    ["hidden comments that hold a number", { hiddenComments: [1] }],
  ];
  for (const [label, overrides] of bad) {
    const { container } = fakeContainer();
    const frame = new FakeFrame();
    await assert.rejects(
      async () => createWebStudio(container, options(overrides), { assets: () => Promise.resolve(""), frame }),
      TypeError,
      label,
    );
    assert.equal(frame.loads.length, 0, `${label}: no page was loaded`);
    assert.equal(frame.listeners.size, 0, `${label}: no listener was added`);
  }
});

test("createStudio itself rejects bad options before it asks for any asset", async () => {
  const { createStudio } = await import("../../src/host-web/index.js");
  const { container } = fakeContainer();
  await assert.rejects(async () => createStudio(container, options({ mode: "admin" })), TypeError);
});
