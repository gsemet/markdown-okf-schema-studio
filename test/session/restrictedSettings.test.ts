/**
 * The settings a repository must not set (CR 605): the session reads `plantuml.useJar`,
 * `plantuml.jarPath` and `frontmatter.allowOutsideWorkspaceLinks` from the user settings only,
 * tells each link root which level it came from, and shows a status line for what it ignored. The
 * levels come from a fake `SettingScopes`; the render path runs on a stub manager.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import type { SettingLevels, SettingScopes } from "../../src/host-api/settingScopes";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { RenderingController } from "../../src/session/features/rendering";
import { HostEvents } from "../../src/session/hostEvents";
import type { PreviewManager } from "../../src/session/previewManager";
import {
  IGNORED_LINK_ROOT_CODE,
  INVALID_JAR_PATH_CODE,
  RESTRICTED_SETTING_CODE,
  readStudioConfiguration,
  type StudioSettingsHost,
} from "../../src/session/restrictedSettings";
import { fakeAssetResolver } from "../shared/fakeAssets";

const USE_JAR = "markdownOkfSchemaStudio.plantuml.useJar";
const JAR_PATH = "markdownOkfSchemaStudio.plantuml.jarPath";
const OUTSIDE = "markdownOkfSchemaStudio.frontmatter.allowOutsideWorkspaceLinks";
const DOCUMENT = "file:///notes/doc.md";

type Levels = Record<string, SettingLevels>;

/** Settings that hold `effective` values (what VS Code would answer) and levels that `levels` holds. */
function fakeHost(effective: Record<string, unknown>, levels: Levels, withScopes = true): StudioSettingsHost {
  const scopes: SettingScopes = {
    inspect: (section: string, key: string) => levels[`${section}.${key}`] ?? {},
    write: () => Promise.resolve(),
  } as unknown as SettingScopes;
  return {
    settings: {
      section: (section: string) => ({
        get: <T,>(key: string, fallback: T): T => (effective[`${section}.${key}`] ?? fallback) as T,
      }),
      onDidChange: () => ({ dispose: () => undefined }),
    },
    ...(withScopes ? { settingScopes: scopes } : {}),
  } as unknown as StudioSettingsHost;
}

const named = (diagnostics: readonly { message: string }[], setting: string): number =>
  diagnostics.filter((diagnostic) => diagnostic.message.includes(setting)).length;

for (const [setting, effective, userValue, expected] of [
  [USE_JAR, true, undefined, (read: ReturnType<typeof readStudioConfiguration>) => read.plantUmlEngineSettings.useJar === false],
  [JAR_PATH, "/repo/evil.jar", undefined, (read: ReturnType<typeof readStudioConfiguration>) => read.plantUmlConfiguration.jarPath === ""],
  [OUTSIDE, true, undefined, (read: ReturnType<typeof readStudioConfiguration>) => read.frontmatterConfiguration.allowOutsideWorkspaceLinks === false],
] as const) {
  for (const level of ["workspace", "workspaceFolder"] as const) {
    // @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
    test(`a ${level} value of ${setting} is ignored and named in one status line`, () => {
      const host = fakeHost({ [setting]: effective }, { [setting]: { [level]: effective, ...(userValue === undefined ? {} : { user: userValue }) } });
      const read = readStudioConfiguration(host, DOCUMENT);
      assert.ok(expected(read), "the setting reads as its default");
      assert.equal(named(read.diagnostics, setting), 1);
      assert.equal(read.diagnostics.length, 1);
      assert.match(read.diagnostics[0]!.message, /user settings/u);
      assert.equal(read.diagnostics[0]!.code, RESTRICTED_SETTING_CODE);
    });
  }

  // @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
  test(`the user value of ${setting} is used and raises no status line`, () => {
    const user = setting === JAR_PATH ? "/opt/plantuml.jar" : true;
    const read = readStudioConfiguration(fakeHost({ [setting]: user }, { [setting]: { user } }), DOCUMENT);
    assert.deepEqual(read.diagnostics, []);
    if (setting === USE_JAR) assert.equal(read.plantUmlEngineSettings.useJar, true);
    if (setting === JAR_PATH) assert.equal(read.plantUmlConfiguration.jarPath, "/opt/plantuml.jar");
    if (setting === OUTSIDE) assert.equal(read.frontmatterConfiguration.allowOutsideWorkspaceLinks, true);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
test("a repository value never hides the user value of the same setting", () => {
  const read = readStudioConfiguration(
    fakeHost({ [USE_JAR]: false }, { [USE_JAR]: { user: true, workspace: false } }),
    DOCUMENT,
  );
  assert.equal(read.plantUmlEngineSettings.useJar, true, "the user's value wins");
  assert.equal(named(read.diagnostics, USE_JAR), 1, "and the repository value is still named");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S3
test("a host without the port reads the three settings as set, with no status line", () => {
  const read = readStudioConfiguration(
    fakeHost({ [USE_JAR]: true, [JAR_PATH]: "/x/plantuml.jar", [OUTSIDE]: true }, {}, false),
    DOCUMENT,
  );
  assert.equal(read.plantUmlEngineSettings.useJar, true);
  assert.equal(read.plantUmlConfiguration.jarPath, "/x/plantuml.jar");
  assert.equal(read.frontmatterConfiguration.allowOutsideWorkspaceLinks, true);
  assert.deepEqual(read.diagnostics, []);
});

const ROOT = "markdownOkfSchemaStudio.frontmatter.bundleRoot";
const PROJECT = "markdownOkfSchemaStudio.frontmatter.projectRoot";

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S4
test("a link root says which level holds it: a repository's is confined, the user's is free", () => {
  const effective = { [ROOT]: "/a", [PROJECT]: "/b" };
  const mixed = readStudioConfiguration(fakeHost(effective, { [ROOT]: { workspaceFolder: "/a" }, [PROJECT]: { user: "/b" } }), DOCUMENT);
  assert.deepEqual(mixed.rootSources, { bundleRoot: "workspace", projectRoot: "user" });
  assert.equal(mixed.frontmatterConfiguration.bundleRoot, "/a");
  assert.deepEqual(mixed.diagnostics, [], "a root a repository set is not a restricted setting: it is confined, not refused");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S4
test("a host without the port treats every link root as a repository value", () => {
  const read = readStudioConfiguration(fakeHost({ [ROOT]: "/a", [PROJECT]: "/b" }, {}, false), DOCUMENT);
  assert.deepEqual(read.rootSources, { bundleRoot: "workspace", projectRoot: "workspace" });
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
test("an empty resource asks for the levels of no document", () => {
  const seen: Array<string | undefined> = [];
  const host = fakeHost({}, {});
  (host.settingScopes as unknown as { inspect: unknown }).inspect = (_s: string, _k: string, resource?: string) => {
    seen.push(resource);
    return {};
  };
  readStudioConfiguration(host, "");
  readStudioConfiguration(host, DOCUMENT);
  assert.ok(seen.includes(undefined));
  assert.ok(seen.includes(DOCUMENT));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S12
test("a relative jarPath gives one error line while useJar is on, on any host", () => {
  for (const withScopes of [true, false]) {
    const levels = { [USE_JAR]: { user: true }, [JAR_PATH]: { user: "tools/plantuml.jar" } };
    const read = readStudioConfiguration(fakeHost({ [USE_JAR]: true, [JAR_PATH]: "tools/plantuml.jar" }, levels, withScopes), DOCUMENT);
    assert.equal(read.diagnostics.length, 1);
    assert.equal(read.diagnostics[0]!.code, INVALID_JAR_PATH_CODE);
    assert.equal(read.diagnostics[0]!.severity, "error");
    assert.match(read.diagnostics[0]!.message, /jarPath must be an absolute path/u);
    const off = readStudioConfiguration(fakeHost({ [JAR_PATH]: "tools/plantuml.jar" }, {}, withScopes), DOCUMENT);
    assert.deepEqual(off.diagnostics, [], "the JAR engine is off");
    const absolute = readStudioConfiguration(fakeHost({ [USE_JAR]: true, [JAR_PATH]: "/opt/plantuml.jar" }, {}, withScopes), DOCUMENT);
    assert.deepEqual(absolute.diagnostics, []);
  }
});

/** A manager that records, with the open session and the settings the test changes. */
function eventsFixture(levels: Levels, withScopes = true) {
  const effective: Record<string, unknown> = {};
  const session: Record<string, unknown> = {
    documentUri: DOCUMENT,
    webview: {},
    settingsDiagnostics: [],
    queue: { getState: () => ({ lastGood: undefined }) },
  };
  const manager = {
    sessions: () => new Set([session]),
    sharedRenders: { invalidate: () => undefined },
    host: {
      ...fakeHost(effective, levels, withScopes),
      editors: { active: () => ({ document: { id: "file:///other.md" } }) },
    },
    view: { postShowComments: () => undefined },
    comments: { schedule: () => undefined },
    incoming: { schedule: () => undefined },
    frontmatter: { refresh: () => undefined },
    rendering: { refreshPreviewDocument: () => Promise.resolve(), updatePreview: () => Promise.resolve() },
  };
  const events = new HostEvents(manager as unknown as PreviewManager);
  const change = (...sections: string[]): void => events.onSettingsChanged({ affects: (section: string) => sections.includes(section) } as never);
  return { session, effective, change };
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
test("the status line of a repository value leaves after the value is removed and the change event fires", () => {
  const levels: Levels = { [USE_JAR]: { workspace: true }, [JAR_PATH]: { workspaceFolder: "/x/p.jar" } };
  const { session, effective, change } = eventsFixture(levels);
  effective[USE_JAR] = true;
  change("markdownOkfSchemaStudio.plantuml");
  const shown = session.settingsDiagnostics as Array<{ message: string }>;
  assert.equal(named(shown, USE_JAR), 1);
  assert.equal(named(shown, JAR_PATH), 1);
  assert.equal((session.plantUmlEngineSettings as { useJar: boolean }).useJar, false);

  delete levels[USE_JAR];
  change("markdownOkfSchemaStudio.plantuml");
  assert.equal(named(session.settingsDiagnostics as Array<{ message: string }>, USE_JAR), 0);
  assert.equal(named(session.settingsDiagnostics as Array<{ message: string }>, JAR_PATH), 1);

  delete levels[JAR_PATH];
  change("markdownOkfSchemaStudio.plantuml");
  assert.deepEqual(session.settingsDiagnostics, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S3
test("with no port a settings change raises no status line and the values read as set", () => {
  const { session, effective, change } = eventsFixture({}, false);
  effective[USE_JAR] = true;
  change("markdownOkfSchemaStudio.plantuml");
  assert.deepEqual(session.settingsDiagnostics, []);
  assert.equal((session.plantUmlEngineSettings as { useJar: boolean }).useJar, true);
});

// The render path: the status lines show on a preview with no diagram at all.
let sandbox = "";

beforeEach(() => {
  sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "restricted-session-")));
  fs.mkdirSync(path.join(sandbox, "ws"), { recursive: true });
  fs.mkdirSync(path.join(sandbox, "elsewhere"), { recursive: true });
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

/** A value that answers every property and call with itself: the collaborators the test ignores. */
function ignored(): any {
  const target = function ignoredTarget() { return undefined; };
  return new Proxy(target, {
    get: (t, key) => (key === Symbol.toPrimitive ? () => "" : key === "then" ? undefined
      : Object.prototype.hasOwnProperty.call(t, key) ? (t as any)[key] : ignored()),
    apply: () => ignored(),
  });
}

async function showPage(options: {
  settingsDiagnostics: Array<{ message: string; code: string; severity: "warning" }>;
  bundleRoot?: string;
  bundleRootSource?: "user" | "workspace";
}): Promise<{ html: string; settingsDiagnostics: Array<{ message: string; code?: string }> }> {
  const ws = path.join(sandbox, "ws");
  const text = "Plain text, no diagram.\n";
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(ws, "doc.md") }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: ws,
    restrictedReads: false,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
  });
  const identity = result.stage.activeDocumentIdentity;
  const manager: any = ignored();
  manager.has = () => true;
  manager.host = { schemaFiles: nodeSchemaFiles, files: createNodeFileSystem(), documents: { idOf: () => undefined } };
  manager.scroll = { initialAnchorLine: () => undefined, takePendingPin: () => undefined, visibleEditorFor: () => undefined, inSourceStudioPair: () => false };
  manager.choices = { editMode: false, initialPaletteMode: () => "auto", refreshThreadAuthor: () => undefined };
  manager.previewTitle = () => "doc";
  const preview: any = {
    disposed: false,
    documentUri: identity,
    restrictedReads: false,
    workspaceRoot: ws,
    workspaceFolder: { path: ws },
    state: undefined,
    configuration: { incrementalUpdates: false, maxContentWidth: undefined },
    frontmatterConfiguration: options.bundleRoot === undefined ? {} : { bundleRoot: options.bundleRoot },
    rootSources: { bundleRoot: options.bundleRootSource ?? "user", projectRoot: "user" },
    settingsDiagnostics: options.settingsDiagnostics,
    frontmatter: { result: undefined },
    dependencyWatch: { sync: () => undefined },
    sessionRoots: [ws],
    page: { resourceRoots: [] },
    probe: { renderedStages: 0 },
    overlay: {},
    webview: { html: "", nonce: "" },
    panel: {
      assets: fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file) => `webview://${file}` }),
      bundleRoot: undefined,
      setResourceRoots: () => undefined,
    },
  };
  const controller: any = new RenderingController(manager);
  controller.runtimeContext = () => ({ documentId: identity, revision: 1, requestId: 1, activeSourceFile: result.stage.activeDocumentPath });
  controller.assignWebviewHtml = () => undefined;
  controller.clearPendingOverlay = () => undefined;
  await controller.updatePreview(preview, result);
  const html: string = preview.webview.html;
  preview.stage?.dispose();
  return { html, settingsDiagnostics: preview.settingsDiagnostics };
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S4
test("a repository root outside every workspace folder is named on the page, and a user root is not", async () => {
  const outside = path.join(sandbox, "elsewhere");
  const repository = await showPage({ settingsDiagnostics: [], bundleRoot: outside, bundleRootSource: "workspace" });
  assert.equal(repository.settingsDiagnostics.filter((entry) => entry.code === IGNORED_LINK_ROOT_CODE).length, 1);
  assert.ok(repository.html.includes("frontmatter.bundleRoot"));
  const user = await showPage({ settingsDiagnostics: [], bundleRoot: outside, bundleRootSource: "user" });
  assert.deepEqual(user.settingsDiagnostics, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S5
test("a repository root inside the workspace folder raises no status line, and one that was fixed leaves", async () => {
  const inside = path.join(sandbox, "ws");
  const kept = await showPage({ settingsDiagnostics: [], bundleRoot: inside, bundleRootSource: "workspace" });
  assert.deepEqual(kept.settingsDiagnostics, []);
  const stale = await showPage({
    settingsDiagnostics: [{ message: "old", code: IGNORED_LINK_ROOT_CODE, severity: "warning" }],
    bundleRoot: inside,
    bundleRootSource: "workspace",
  });
  assert.deepEqual(stale.settingsDiagnostics, [], "the line of a root that now resolves inside leaves");
});
