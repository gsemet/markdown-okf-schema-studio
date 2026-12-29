/**
 * The VS Code file system port (`src/host-vscode/vscodeFileSystem.ts`) gives the home folder and the case
 * rule of the local disk, which the broad-root refusal of restricted reads asks the port for.
 */

import * as assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { createFakeVscode } from "../host/fakeVscode";

const fake = createFakeVscode({ workspaceRoot: os.tmpdir() });
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nodeModule = require("node:module") as { _load: (request: string, ...rest: unknown[]) => unknown };
const originalLoad = nodeModule._load;
nodeModule._load = function load(request: string, ...rest: unknown[]): unknown {
  return request === "vscode" ? fake.vscode : originalLoad.call(this, request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createVscodeHost } = require("../../src/host-vscode/vscodeHost") as typeof import("../../src/host-vscode/vscodeHost");

test("the VS Code host's files give the home folder and the case rule of the machine", (t) => {
  const home = path.join(os.tmpdir(), "a-reader");
  const before = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  t.after(() => {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const { files } = createVscodeHost();
  process.env.HOME = home;
  process.env.USERPROFILE = home;

  assert.equal(files.homeFolder, home);
  assert.equal(files.caseInsensitivePaths, process.platform === "win32" || process.platform === "darwin");
});
