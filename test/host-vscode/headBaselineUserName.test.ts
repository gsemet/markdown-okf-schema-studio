import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createHeadBaseline, type GitExtensionLike } from "../../src/host-vscode/headBaseline";

interface FakeUri { scheme: string; fsPath: string }

function extensionWith(getConfig: ((key: string) => Promise<string>) | undefined, active = true) {
  const repository = {
    show: async () => "",
    state: { HEAD: { commit: "c" }, onDidChange: () => ({ dispose() {} }) },
    ...(getConfig ? { getConfig } : {}),
  };
  const extension: GitExtensionLike<FakeUri> = {
    isActive: active,
    activate: async () => { extension.isActive = true; },
    exports: { getAPI: () => ({ getRepository: () => repository }) },
  };
  return extension;
}
const uri = { scheme: "file", fsPath: "/w/a.md" };

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S5
test("T43: userName reads user.name through the Git API and trims it", async () => {
  const keys: string[] = [];
  const baseline = createHeadBaseline(() => extensionWith(async (key) => { keys.push(key); return " Ada Lovelace \n"; }));
  assert.equal(await baseline.userName(uri), "Ada Lovelace");
  assert.deepEqual(keys, ["user.name"]);
});

test("T43: userName is undefined without Git, a repository, getConfig or a value", async () => {
  assert.equal(await createHeadBaseline<FakeUri>(() => undefined).userName(uri), undefined);
  assert.equal(await createHeadBaseline(() => extensionWith(undefined)).userName(uri), undefined);
  assert.equal(await createHeadBaseline(() => extensionWith(async () => "")).userName(uri), undefined);
  assert.equal(await createHeadBaseline(() => extensionWith(async () => { throw new Error("x"); })).userName(uri), undefined);
  assert.equal(await createHeadBaseline(() => extensionWith(async () => "n", false)).userName({ scheme: "untitled", fsPath: "x" }), undefined);
});

/** A Git extension whose API gives a new object for the one repository at each call, as VS Code does. */
function countingExtension() {
  const listeners = new Set<() => void>();
  const counts = { reads: 0, listeners: () => listeners.size, fail: false };
  const getAPI = () => ({
    getRepository: () => ({
      rootUri: { fsPath: "/w" },
      show: async () => "",
      getConfig: async () => {
        counts.reads += 1;
        if (counts.fail) throw new Error("git");
        return `Ada ${counts.reads}`;
      },
      state: {
        HEAD: { commit: "c" },
        onDidChange: (listener: () => void) => {
          listeners.add(listener);
          return { dispose: () => { listeners.delete(listener); } };
        },
      },
    }),
  });
  const extension: GitExtensionLike<FakeUri> = { isActive: true, activate: async () => {}, exports: { getAPI } };
  return { extension, counts, changeState: () => { for (const listener of [...listeners]) listener(); } };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S7
test("userName reads Git once for several renders, then again after each event", async () => {
  const { extension, counts, changeState } = countingExtension();
  const baseline = createHeadBaseline(() => extension);
  const renders = () => Promise.all([baseline.userName(uri), baseline.userName({ scheme: "file", fsPath: "/w/b.md" })]);
  await renders();
  assert.deepEqual(await renders(), ["Ada 1", "Ada 1"]);
  assert.equal(counts.reads, 1);
  changeState();
  assert.deepEqual(await renders(), ["Ada 2", "Ada 2"], "a state change of the repository");
  // The settings changed, or a preview opens: the host forgets the names.
  baseline.forgetUserNames();
  assert.equal(counts.listeners(), 0, "no listener is left behind");
  assert.deepEqual(await renders(), ["Ada 3", "Ada 3"]);
  assert.equal(counts.reads, 3);
  assert.equal(counts.listeners(), 1);
});

test("userName does not keep a failed read", async () => {
  const { extension, counts } = countingExtension();
  const baseline = createHeadBaseline(() => extension);
  counts.fail = true;
  assert.equal(await baseline.userName(uri), undefined);
  counts.fail = false;
  assert.equal(await baseline.userName(uri), "Ada 2");
});

/** A repository with a name of its own and a global one; an `Error` is a read that fails. */
function twoConfigs(values: { local: string | Error; global?: string | Error }) {
  const reads: string[] = [];
  const read = async (scope: "local" | "global"): Promise<string> => {
    reads.push(scope);
    const value = values[scope]!;
    if (value instanceof Error) throw value;
    return value;
  };
  const repository = {
    rootUri: { fsPath: "/w" },
    show: async () => "",
    getConfig: () => read("local"),
    ...(values.global === undefined ? {} : { getGlobalConfig: () => read("global") }),
    state: { HEAD: { commit: "c" }, onDidChange: () => ({ dispose() {} }) },
  };
  const extension: GitExtensionLike<FakeUri> = {
    isActive: true,
    activate: async () => {},
    exports: { getAPI: () => ({ getRepository: () => repository }) },
  };
  return { baseline: createHeadBaseline(() => extension), values, reads };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S8
test("userName takes the repository's name first, then the global one", async () => {
  const own = twoConfigs({ local: "Ada", global: "Bob" });
  assert.equal(await own.baseline.userName(uri), "Ada");
  assert.deepEqual(own.reads, ["local"], "the global configuration is not read");
  assert.equal(await twoConfigs({ local: " \n", global: " Bob \n" }).baseline.userName(uri), "Bob");
  assert.equal(await twoConfigs({ local: "", global: "" }).baseline.userName(uri), undefined);
  assert.equal(await twoConfigs({ local: "" }).baseline.userName(uri), undefined, "no getGlobalConfig");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S7
test("userName keeps the global name, and reads it again after an event", async () => {
  const { baseline, values, reads } = twoConfigs({ local: "", global: "Bob" });
  assert.equal(await baseline.userName(uri), "Bob");
  values.global = "Cleo";
  assert.equal(await baseline.userName(uri), "Bob");
  assert.deepEqual(reads, ["local", "global"]);
  baseline.forgetUserNames();
  assert.equal(await baseline.userName(uri), "Cleo");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S7
test("userName keeps nothing when one of the two reads fails", async () => {
  const local = twoConfigs({ local: new Error("git"), global: "Bob" });
  assert.equal(await local.baseline.userName(uri), "Bob", "an unset key makes an older Git extension fail");
  local.values.local = "Ada";
  assert.equal(await local.baseline.userName(uri), "Ada");

  const global = twoConfigs({ local: "", global: new Error("git") });
  assert.equal(await global.baseline.userName(uri), undefined);
  global.values.global = "Bob";
  assert.equal(await global.baseline.userName(uri), "Bob");
});
