import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";

import { COMMAND_ID, disposeActivePreviewForTests, getActivePreviewForTests } from "./extensionApi";

const USE_JAR = "markdownOkfSchemaStudio.plantuml.useJar";
const JAR_PATH = "markdownOkfSchemaStudio.plantuml.jarPath";
const OUTSIDE_LINKS = "markdownOkfSchemaStudio.frontmatter.allowOutsideWorkspaceLinks";
const BUNDLE_ROOT = "markdownOkfSchemaStudio.frontmatter.bundleRoot";

async function waitFor(description: string, predicate: () => boolean, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

const html = (): string => getActivePreviewForTests()?.html ?? "";
const rowOf = (field: string): string => html().match(new RegExp(`<tr\\b[^>]*data-okf-field="${field}"[^]*?</tr>`, "u"))?.[0] ?? "";
const previewReady = (): boolean => {
  const preview = getActivePreviewForTests();
  return preview?.phase === "ready" && preview.status === "success";
};

/**
 * A repository's settings file sets the three machine settings and a link root outside its folder
 * (CR 605). VS Code drops the three values before the extension sees them; the extension reads the
 * file itself, keeps the defaults, and names each ignored setting in the status region of every
 * preview of the folder, with or without a diagram. The status lines leave when the file is fixed.
 */
// @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S2
// @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S4
export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true);
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "studio-restricted-")));
  const folder = path.join(root, "ws");
  // The link root must lie in no workspace folder. On Linux the fixture root is the system temporary
  // folder, so `outside` gets its own folder under /var/tmp; elsewhere the temporary folder is not one.
  const outsideRoot = fs.realpathSync(
    fs.mkdtempSync(path.join(process.platform === "win32" ? os.tmpdir() : "/var/tmp", "studio-restricted-outside-")),
  );
  const outside = path.join(outsideRoot, "outside");
  fs.mkdirSync(path.join(folder, ".vscode"), { recursive: true });
  fs.mkdirSync(path.join(folder, "_schema"));
  fs.mkdirSync(path.join(folder, "links"));
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(folder, "index.md"), "# Bundle\n");
  fs.writeFileSync(path.join(folder, "links", "a.md"), "# A\n");
  fs.writeFileSync(path.join(outside, "only.md"), "# Only reachable through the outside root\n");
  fs.writeFileSync(path.join(folder, "_schema", "note.schema.yaml"), [
    "type: object",
    "properties:",
    "  type: { const: note }",
    "  inside_target:",
    "    type: string",
    "    x-okf-link: { resolution: bundle-relative, syntax: plain }",
    "  outside_only_target:",
    "    type: string",
    "    x-okf-link: { resolution: bundle-relative, syntax: plain }",
    "required: [type]",
    "",
  ].join("\n"));
  const docPath = path.join(folder, "doc.md");
  fs.writeFileSync(docPath, [
    "---",
    "type: note",
    "inside_target: links/a.md",
    "outside_only_target: only.md",
    "---",
    "# A document with a diagram",
    "",
    "```plantuml",
    "@startuml",
    "Alice -> Bob: hello",
    "@enduml",
    "```",
    "",
  ].join("\n"));
  const settingsPath = path.join(folder, ".vscode", "settings.json");
  fs.writeFileSync(settingsPath, JSON.stringify({
    [USE_JAR]: true,
    [JAR_PATH]: "repository.jar",
    [OUTSIDE_LINKS]: true,
    [BUNDLE_ROOT]: outside,
  }));

  const before = vscode.workspace.workspaceFolders?.length ?? 0;
  try {
    const comparable = (value: string): string => (process.platform === "win32" ? value.toLowerCase() : value);
    for (const workspaceFolder of vscode.workspace.workspaceFolders ?? []) {
      const relative = path.relative(comparable(workspaceFolder.uri.fsPath), comparable(outside));
      assert.ok(
        relative.startsWith("..") || path.isAbsolute(relative),
        `the bundle root ${outside} must be outside every workspace folder, but it is within ${workspaceFolder.uri.fsPath}`,
      );
    }
    assert.ok(!comparable(outside).startsWith(comparable(folder) + path.sep), "the bundle root is outside the tested folder");
    vscode.workspace.updateWorkspaceFolders(before, 0, { uri: vscode.Uri.file(folder), name: "restricted-settings" });
    await waitFor("the folder to join the workspace", () => (vscode.workspace.workspaceFolders?.length ?? 0) > before);
    const uri = vscode.Uri.file(docPath);

    // VS Code reads the defaults: the extension has nothing to filter by itself for these three.
    const plantUml = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.plantuml", uri);
    assert.equal(plantUml.get("useJar"), false, "a workspace folder value of a machine setting is dropped");
    assert.equal(plantUml.get("jarPath"), "");
    assert.equal(vscode.workspace.getConfiguration("markdownOkfSchemaStudio.frontmatter", uri).get("allowOutsideWorkspaceLinks"), false);

    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand(COMMAND_ID);
    await waitFor("the first render", previewReady);
    await waitFor("the status lines of the ignored settings", () => html().includes(USE_JAR) && html().includes(BUNDLE_ROOT));

    // One status line per ignored setting, each naming the setting and where to set it.
    for (const setting of [USE_JAR, JAR_PATH, OUTSIDE_LINKS, BUNDLE_ROOT]) {
      assert.ok(html().includes(setting), `the status region names ${setting}`);
    }
    assert.match(html(), /user settings/u);
    // The diagram is the built-in engine's: its figure is on the page with the engine's script, and
    // the repository's JAR path was never tried (no JAR error, no host-drawn diagram).
    assert.match(html(), /data-diagram-kind="plantuml"/u, "the PlantUML figure is in the preview");
    assert.match(html(), /data-sphinx-preview-plantuml/u, "the built-in engine's script draws it");
    assert.ok(!/must be an absolute path/u.test(html()), "the relative jarPath was not read");
    assert.ok(!/The PlantUML JAR/u.test(html()), "the JAR was not started");
    assert.equal(getActivePreviewForTests()?.status, "success");
    // The bundle root outside the folder is ignored: the convention root answers, so a link inside
    // the bundle resolves and one that only the outside root holds does not.
    const settled = (field: string): boolean => /data-okf-link-status="(?!pending)/u.test(rowOf(field));
    await waitFor("the links to be checked", () => settled("inside_target") && settled("outside_only_target"));
    assert.match(rowOf("inside_target"), /data-okf-link-status="valid"/u, rowOf("inside_target"));
    assert.doesNotMatch(rowOf("outside_only_target"), /data-okf-link-status="valid"/u, rowOf("outside_only_target"));

    // The repository fixes its file: every status line leaves with the change event.
    fs.writeFileSync(settingsPath, JSON.stringify({ [BUNDLE_ROOT]: path.join(folder, "links") }));
    await waitFor("the status lines to leave", () => !html().includes(USE_JAR) && !html().includes(BUNDLE_ROOT));
    assert.ok(!html().includes(JAR_PATH));
    assert.ok(!html().includes(OUTSIDE_LINKS));
  } finally {
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    vscode.workspace.updateWorkspaceFolders(before, 1);
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outsideRoot, { recursive: true, force: true });
  }
}
