import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import {
  injectPlantUmlDiagrams,
  resetPlantUmlTimeoutForTests,
  setPlantUmlTimeoutForTests,
  PLANTUML_TIMEOUT_MS,
  PLANTUML_LIMIT_SIZE,
  PLANTUML_SECURITY_PROFILE,
  resolveCommandOnPath,
  resolveJavaCommand,
  renderPlantUmlDiagrams,
} from "../../../src/core/render/plantUmlRenderer";
import {
  FAKE_BIN,
  FAKE_JAVA,
  FAKE_PLANTUML,
  exited,
  fakeRunner,
  hostOf,
  missingProgram,
  nodeFiles,
  type FakeProcessRunner,
} from "./plantUmlFakes";

function createWorkspace(): { root: string; jarPath: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-okf-plantuml-test-"));
  const jarPath = path.join(root, "plantuml.jar");
  fs.writeFileSync(jarPath, "fake JAR");
  return { root, jarPath };
}

function diagramHtml(source = "@startuml\nAlice -> Bob: hello\n@enduml"): string {
  return `<figure class="myst-plantuml-figure" data-line="7"><div class="myst-plantuml-diagram">${source}</div></figure>`;
}

async function withWorkspace<T>(run: (workspace: { root: string; jarPath: string }) => Promise<T>): Promise<T> {
  const workspace = createWorkspace();
  try {
    return await run(workspace);
  } finally {
    resetPlantUmlTimeoutForTests();
    fs.rmSync(workspace.root, { recursive: true, force: true });
  }
}

const render = (
  workspace: { root: string; jarPath: string },
  runner: FakeProcessRunner,
  extra: { signal?: AbortSignal; source?: string } = {},
) =>
  renderPlantUmlDiagrams(diagramHtml(extra.source), {
    workspaceRoot: workspace.root,
    trusted: true,
    jarPath: workspace.jarPath,
    ...hostOf(runner),
    ...(extra.signal ? { signal: extra.signal } : {}),
  });

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S5
// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S6
// @tests_req SwRS-MDOKFSTUDIO-DIAG-017#S1
test("renders PlantUML through the configured external JAR and injects an image", async () => {
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner(() => exited(`PlantUML log\n<svg xmlns="http://www.w3.org/2000/svg"><rect /></svg>\nPlantUML done\n`));
    const source = "@startuml\nAlice -> Bob: hello\n@enduml";

    const result = await renderPlantUmlDiagrams(diagramHtml(source), {
      jarPath: workspace.jarPath,
      workspaceRoot: workspace.root,
      trusted: true,
      ...hostOf(runner),
    });

    assert.equal(runner.calls.length, 1);
    const [call] = runner.calls;
    assert.deepEqual(
      { command: call?.command, args: call?.args.filter((arg) => !arg.startsWith("-D")), cwd: call?.options.cwd },
      {
        command: FAKE_JAVA,
        args: ["-jar", workspace.jarPath, "-pipe", "-tsvg"],
        cwd: workspace.root,
      },
    );
    assert.equal(call?.options.input, source);
    assert.equal(call?.options.timeoutMs, PLANTUML_TIMEOUT_MS);
    assert.equal(result.diagnostics.length, 0);
    assert.deepEqual(result.diagrams[0], {
      status: "rendered",
      line: 7,
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect /></svg>',
    });

    const injected = injectPlantUmlDiagrams(diagramHtml(source), result.diagrams);
    assert.match(injected, /data-render-state="rendered"/u);
    assert.match(injected, /class="myst-plantuml-image"/u);
    assert.match(injected, /data:image\/svg\+xml;charset=utf-8,/u);
    assert.doesNotMatch(injected, /@startuml/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-017#S2
test("uses the PATH executable when no JAR is configured and reports missing commands", async () => {
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner(({ command }) => {
      throw missingProgram(command);
    });

    const untrusted = await renderPlantUmlDiagrams(diagramHtml(), {
      workspaceRoot: workspace.root,
      trusted: false,
      jarPath: workspace.jarPath,
      ...hostOf(runner),
    });
    assert.equal(untrusted.diagrams[0]?.status, "unavailable");
    assert.match(untrusted.diagrams[0]?.message ?? "", /untrusted workspace/u);

    const unconfigured = await renderPlantUmlDiagrams(diagramHtml(), {
      workspaceRoot: workspace.root,
      trusted: true,
      ...hostOf(runner),
    });
    assert.equal(unconfigured.diagrams[0]?.status, "unavailable");
    assert.equal(runner.calls[0]?.command, FAKE_PLANTUML, "the bare name is resolved on the PATH");
    assert.deepEqual(runner.calls[0]?.args, ["-pipe", "-tsvg"]);
    assert.match(unconfigured.diagrams[0]?.message ?? "", /not found on PATH/u);

    const missingJar = path.join(workspace.root, "missing.jar");
    const invalid = await renderPlantUmlDiagrams(diagramHtml() + diagramHtml("@startuml\nBob -> Alice\n@enduml"), {
      workspaceRoot: workspace.root,
      trusted: true,
      jarPath: missingJar,
      ...hostOf(runner),
    });
    const notFound = `The PlantUML JAR could not be found: ${missingJar}`;
    assert.deepEqual(invalid.diagrams.map((diagram) => diagram.status), ["error", "error"]);
    for (const diagram of invalid.diagrams) {
      assert.ok(diagram.message?.includes("could not be found") && diagram.message.includes(missingJar), diagram.message ?? notFound);
    }
    assert.equal(runner.calls.length, 1, "a missing JAR is refused before any process starts");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-017#S3
test("a JAR path that is a folder is refused before any process starts", async () => {
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner();
    const result = await renderPlantUmlDiagrams(diagramHtml() + diagramHtml("@startuml\nBob -> Alice\n@enduml"), {
      workspaceRoot: workspace.root,
      trusted: true,
      jarPath: workspace.root,
      ...hostOf(runner),
    });
    assert.deepEqual(result.diagrams.map((diagram) => diagram.status), ["error", "error"]);
    for (const diagram of result.diagrams) {
      assert.match(diagram.message ?? "", /is not a file/u);
      assert.ok(diagram.message?.includes(workspace.root), diagram.message);
    }
    assert.equal(runner.calls.length, 0);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-017#S8
test("a host without a process runner reports the diagrams unavailable and starts nothing", async () => {
  await withWorkspace(async (workspace) => {
    const unconfigured = await renderPlantUmlDiagrams(diagramHtml(), {
      workspaceRoot: workspace.root,
      trusted: true,
      files: nodeFiles,
    });
    assert.equal(unconfigured.diagrams[0]?.status, "unavailable");
    assert.equal(unconfigured.diagrams[0]?.line, 7);
    assert.match(unconfigured.diagrams[0]?.message ?? "", /host that can run programs/u);
    assert.match(unconfigured.diagnostics[0]?.message ?? "", /built-in engine/u);

    const configured = await renderPlantUmlDiagrams(diagramHtml(), {
      files: nodeFiles,
      workspaceRoot: workspace.root,
      trusted: true,
      jarPath: workspace.jarPath,
    });
    assert.equal(configured.diagrams[0]?.status, "unavailable");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-017#S6
test("returns diagnostics for PlantUML process failures and malformed output", async () => {
  await withWorkspace(async (workspace) => {
    const answers = [exited("", 1, "syntax error"), exited("not SVG"), { exitCode: null, stopped: false, stdout: "", stderr: "killed", signal: "SIGKILL" }];
    const runner = fakeRunner(() => answers.shift() ?? exited());

    const processFailure = await render(workspace, runner);
    assert.equal(processFailure.diagrams[0]?.status, "error");
    assert.match(processFailure.diagrams[0]?.message ?? "", /exited with code 1: syntax error/u);
    assert.equal(processFailure.diagnostics[0]?.severity, "warning");

    const malformed = await render(workspace, runner);
    assert.equal(malformed.diagrams[0]?.status, "error");
    assert.match(malformed.diagrams[0]?.message ?? "", /did not return SVG/u);

    const signalled = await render(workspace, runner);
    assert.match(signalled.diagrams[0]?.message ?? "", /exited with signal SIGKILL: killed/u);

    answers.push(exited("", 2, ""), exited('<svg xmlns="http://www.w3.org/2000/svg"><rect />'));
    const silent = await render(workspace, runner, { source: "silent" });
    assert.equal(silent.diagrams[0]?.message, "PlantUML exited with code 2: PlantUML returned no diagnostic.");
    const unclosed = await render(workspace, runner, { source: "unclosed" });
    assert.equal(unclosed.diagrams[0]?.status, "error");
    assert.match(unclosed.diagrams[0]?.message ?? "", /did not return SVG output\./u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-018#S5
test("cancels an active PlantUML process", async () => {
  await withWorkspace(async (workspace) => {
    const controller = new AbortController();
    const runner = fakeRunner(({ options }) => {
      assert.equal(options.signal, controller.signal, "the runner receives the abort signal");
      controller.abort();
      return { exitCode: null, stopped: true, stdout: "", stderr: "" };
    });
    const result = await render(workspace, runner, { signal: controller.signal });
    assert.equal(result.diagrams[0]?.status, "error");
    assert.match(result.diagrams[0]?.message ?? "", /canceled/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-018#S6
test("a render canceled before it starts runs no process", async () => {
  await withWorkspace(async (workspace) => {
    const controller = new AbortController();
    controller.abort();
    const runner = fakeRunner();
    const result = await render(workspace, runner, { signal: controller.signal });
    assert.match(result.diagrams[0]?.message ?? "", /canceled/u);
    assert.equal(runner.calls.length, 0);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-018#S1
test("asks the runner to cap stderr at 64 KiB and notes the truncation it reports", async () => {
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner(() => ({
      exitCode: 1,
      stopped: false,
      stdout: "",
      stderr: "E".repeat(64 * 1024),
      stderrTruncated: true,
    }));
    const message = (await render(workspace, runner)).diagnostics[0]?.message ?? "";
    assert.equal(runner.calls[0]?.options.maxStderrChars, 64 * 1024);
    assert.match(message, /\[stderr truncated at 64 KiB\]/u);
    assert.ok(message.includes("E".repeat(1000)));
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-018#S1
test("a stderr within the cap carries no truncation note", async () => {
  await withWorkspace(async (workspace) => {
    const message = (await render(workspace, fakeRunner(() => exited("", 1, "boom")))).diagnostics[0]?.message ?? "";
    assert.match(message, /code 1: boom$/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-018#S3
test("asks the runner to stop a program past 8 MiB of SVG and reports the limit", async () => {
  await withWorkspace(async (workspace) => {
    // A host that enforces the cap stops the program and says so; the renderer reports the limit
    // even though the program also counts as stopped.
    const runner = fakeRunner(() => ({ exitCode: null, stopped: true, outputExceeded: true, stdout: "", stderr: "" }));
    const result = await render(workspace, runner);
    assert.equal(runner.calls[0]?.options.maxStdoutBytes, 8 * 1024 * 1024);
    assert.equal(result.diagrams[0]?.status, "error");
    assert.match(result.diagnostics[0]?.message ?? "", /exceeds the 8 MiB preview limit/u);
    assert.doesNotMatch(result.diagnostics[0]?.message ?? "", /did not finish/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-018#S4
test("a program stopped at the timeout gives a clear diagnostic", async () => {
  assert.equal(PLANTUML_TIMEOUT_MS, 30_000);
  setPlantUmlTimeoutForTests(30);
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner(() => ({ exitCode: null, stopped: true, stdout: "", stderr: "" }));
    const result = await render(workspace, runner);
    assert.equal(runner.calls[0]?.options.timeoutMs, 30);
    assert.equal(result.diagrams[0]?.status, "error");
    assert.match(result.diagnostics[0]?.message ?? "", /did not finish within 0\.03 s/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-044#S5
test("an inherited PLANTUML_ALLOWLIST_URL or PLANTUML_SECURITY_PROFILE is not in what the renderer hands the runner", async () => {
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner();
    const environment = {
      PATH: FAKE_BIN,
      PLANTUML_ALLOWLIST_URL: "https://example.invalid",
      PLANTUML_SECURITY_PROFILE: "UNSECURE",
    };
    const common = { workspaceRoot: workspace.root, trusted: true, environment, ...hostOf(runner) };
    await renderPlantUmlDiagrams(diagramHtml(), { ...common, jarPath: workspace.jarPath });
    await renderPlantUmlDiagrams(diagramHtml(), common);
    assert.equal(runner.calls.length, 2);
    for (const call of runner.calls) {
      assert.equal(call.options.inheritEnvironment, false);
      assert.equal(call.options.env?.PLANTUML_SECURITY_PROFILE, "ALLOWLIST");
      assert.equal(call.options.env?.PLANTUML_ALLOWLIST_PATH, workspace.root);
      assert.equal(call.options.env?.PLANTUML_LIMIT_SIZE, String(PLANTUML_LIMIT_SIZE));
      assert.equal("PLANTUML_ALLOWLIST_URL" in (call.options.env ?? {}), false);
    }
    assert.deepEqual(runner.calls[0]?.args, [
      `-Dplantuml.allowlist.path=${workspace.root}`,
      `-DPLANTUML_LIMIT_SIZE=${PLANTUML_LIMIT_SIZE}`,
      "-Djava.awt.headless=true",
      "-jar", workspace.jarPath, "-pipe", "-tsvg",
    ]);
    assert.deepEqual(runner.calls[1]?.args, ["-pipe", "-tsvg"]);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S2
test("the JAR and the PATH command run under the allowlist security profile with a size limit", async () => {
  await withWorkspace(async (workspace) => {
    const runner = fakeRunner();
    await renderPlantUmlDiagrams(diagramHtml(), { jarPath: workspace.jarPath, workspaceRoot: workspace.root, trusted: true, ...hostOf(runner) });
    await renderPlantUmlDiagrams(diagramHtml(), { workspaceRoot: workspace.root, trusted: true, ...hostOf(runner) });
    assert.equal(runner.calls.length, 2);
    for (const call of runner.calls) {
      assert.equal(call.options.env?.PLANTUML_SECURITY_PROFILE, "ALLOWLIST");
      assert.equal(PLANTUML_SECURITY_PROFILE, "ALLOWLIST");
      assert.equal(call.options.env?.PLANTUML_LIMIT_SIZE, String(PLANTUML_LIMIT_SIZE));
      assert.equal(call.options.env?.PLANTUML_ALLOWLIST_PATH, workspace.root);
    }
    assert.deepEqual(runner.calls[0]?.args, [
      `-Dplantuml.allowlist.path=${workspace.root}`,
      `-DPLANTUML_LIMIT_SIZE=${PLANTUML_LIMIT_SIZE}`,
      "-Djava.awt.headless=true",
      "-jar", workspace.jarPath, "-pipe", "-tsvg",
    ]);
    assert.equal(runner.calls[0]?.command, FAKE_JAVA);
    assert.equal(runner.calls[1]?.command, FAKE_PLANTUML);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S1
test("java is taken from JAVA_HOME when it holds a binary, else from the PATH", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-okf-java-home-"));
  // Below the working directory: a temporary folder on another Windows drive has no relative path.
  const relativeHome = fs.mkdtempSync(path.join("out", "markdown-okf-java-home-"));
  try {
    assert.equal(await resolveJavaCommand(nodeFiles, { JAVA_HOME: home }, "linux"), "java");
    for (const directory of [home, relativeHome]) {
      fs.mkdirSync(path.join(directory, "bin"));
      fs.writeFileSync(path.join(directory, "bin", "java"), "");
    }
    assert.equal(await resolveJavaCommand(nodeFiles, { JAVA_HOME: home }, "linux"), path.join(home, "bin", "java"));
    assert.equal(await resolveJavaCommand(nodeFiles, {}, "linux"), "java");
    assert.equal(await resolveJavaCommand(nodeFiles, { JAVA_HOME: relativeHome }, "linux"), "java");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(relativeHome, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S4
test("an injected picture takes its element's alternative and width, and a message has the shared error class", () => {
  const asked = '<div class="myst-diagram myst-plantuml-diagram" data-diagram-alt="Alice greets Bob" data-okf-width="55%">@startuml</div>';
  const plain = '<div class="myst-diagram myst-plantuml-diagram">@startuml</div>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect /></svg>';
  const injected = injectPlantUmlDiagrams(`${asked}${plain}${plain}`, [
    { status: "rendered", line: 1, svg },
    { status: "rendered", line: 2, svg },
    { status: "error", line: 3, message: "Syntax Error" },
  ]);
  const images = [...injected.matchAll(/<img [^>]*>/gu)].map((match) => match[0]);
  assert.equal(images.length, 2);
  assert.match(images[0]!, /alt="Alice greets Bob"/u);
  assert.match(images[0]!, /data-okf-width="55%"/u);
  assert.match(images[1]!, /alt="PlantUML diagram"/u);
  assert.doesNotMatch(images[1]!, /data-okf-width/u);
  assert.match(injected, /<p class="myst-plantuml-error myst-diagram-error">Syntax Error<\/p>/u);
  assert.deepEqual([...injected.matchAll(/data-render-state="([a-z]+)"/gu)].map((match) => match[1]), ["rendered", "rendered", "error"]);
  const unavailable = injectPlantUmlDiagrams(plain, [{ status: "unavailable", message: "No host." }]);
  assert.match(unavailable, /data-render-state="unavailable"[^>]*><p class="myst-plantuml-error myst-diagram-error">No host\.<\/p>/u);
});

let uniqueCount = 0;
/** A diagram no other test drew: a finished render of the same source and invocation is reused. */
const unique = (): string => diagramHtml(`@startuml\nAlice -> Bob: restricted ${uniqueCount += 1}\n@enduml`);

/** A file system that holds exactly `paths` (as files), for a program lookup on a path style the host may not have. */
function filesHolding(...paths: string[]): { stat: (target: string) => Promise<{ kind: "file"; size: number }> } {
  return {
    stat: (target) => paths.includes(target) ? Promise.resolve({ kind: "file", size: 1 }) : Promise.reject(new Error("ENOENT")),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("a bare program name is looked up on the PATH only, in order, as the spawn does", async () => {
  const win = (...names: string[]): ReturnType<typeof filesHolding> => filesHolding(...names);
  const environment = { Path: 'C:\\Tools;"C:\\Quoted Tools";;relative\\bin;.;C:\\Last' };
  assert.equal(await resolveCommandOnPath(win("C:\\Tools\\java.exe"), "java", environment, "win32"), "C:\\Tools\\java.exe");
  assert.equal(await resolveCommandOnPath(win("C:\\Quoted Tools\\java.exe"), "java", environment, "win32"), "C:\\Quoted Tools\\java.exe", "quotes removed");
  assert.equal(await resolveCommandOnPath(win("C:\\Last\\java.com", "C:\\Last\\java.exe"), "java", environment, "win32"), "C:\\Last\\java.com", ".com before .exe");
  assert.equal(await resolveCommandOnPath(win("C:\\Tools\\java.exe", "C:\\Last\\java.exe"), "java", environment, "win32"), "C:\\Tools\\java.exe", "first entry first");
  assert.equal(await resolveCommandOnPath(win("C:\\Tools\\plantuml.exe"), "plantuml.exe", environment, "win32"), "C:\\Tools\\plantuml.exe", "the name as written");
  // Nothing from a relative or empty entry (the document's folder), nothing the spawn cannot start.
  assert.equal(await resolveCommandOnPath(win("relative\\bin\\java.exe", "java.exe", "\\java.exe"), "java", environment, "win32"), undefined);
  assert.equal(await resolveCommandOnPath(win("C:\\Tools\\java.cmd", "C:\\Tools\\java.bat", "C:\\Tools\\java"), "java", environment, "win32"), undefined, ".cmd, .bat and a bare file");
  assert.equal(await resolveCommandOnPath(win(), "java", {}, "win32"), undefined, "no PATH");
  // Off Windows the name is the file as written, never with an extension, found in the first absolute entry that holds it.
  assert.equal(await resolveCommandOnPath(filesHolding("/opt/bin/java"), "java", { PATH: "/opt/bin:rel" }, "linux"), "/opt/bin/java");
  assert.equal(await resolveCommandOnPath(filesHolding("/opt/bin/java", "/usr/bin/java"), "java", { PATH: "rel:/usr/bin::/opt/bin" }, "linux"), "/usr/bin/java");
  assert.equal(await resolveCommandOnPath(filesHolding("/opt/bin/java.exe", "rel/java"), "java", { PATH: "/opt/bin:rel:." }, "linux"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("a bare java or plantuml is the one found on the PATH, or none is started, on every platform and read", async () => {
  await withWorkspace(async (workspace) => {
    const windows = { Path: "C:\\Tools" };
    const windowsFiles = { ...nodeFiles, stat: (target: string) => /^C:\\Tools\\(?:java|plantuml)\.exe$/u.test(target)
      ? Promise.resolve({ kind: "file" as const, size: 1 })
      : nodeFiles.stat(target) };
    const posix = { PATH: "/opt/tools:/usr/bin" };
    const posixFiles = { ...nodeFiles, stat: (target: string) => /^\/opt\/tools\/(?:java|plantuml)$/u.test(target)
      ? Promise.resolve({ kind: "file" as const, size: 1 })
      : nodeFiles.stat(target) };
    const machines = [
      { environment: windows, platform: "win32" as const, files: windowsFiles, java: "C:\\Tools\\java.exe", plantuml: "C:\\Tools\\plantuml.exe" },
      { environment: posix, platform: "linux" as const, files: posixFiles, java: "/opt/tools/java", plantuml: "/opt/tools/plantuml" },
    ];
    for (const restrictedReads of [true, false]) {
      for (const machine of machines) {
        const common = { workspaceRoot: workspace.root, trusted: true, restrictedReads, environment: machine.environment, platform: machine.platform, files: machine.files };
        const label = `${machine.platform}, restricted reads ${restrictedReads}`;

        const jar = fakeRunner();
        await renderPlantUmlDiagrams(unique(), { ...common, jarPath: workspace.jarPath, processes: jar });
        assert.equal(jar.calls[0]?.command, machine.java, label);

        const program = fakeRunner();
        await renderPlantUmlDiagrams(unique(), { ...common, processes: program });
        assert.equal(program.calls[0]?.command, machine.plantuml, label);

        // Not on the PATH: unavailable, and no process is started (a spawn could find one in the cwd).
        const none = fakeRunner();
        const result = await renderPlantUmlDiagrams(unique(), { ...common, environment: {}, jarPath: workspace.jarPath, processes: none });
        assert.equal(none.calls.length, 0, label);
        assert.equal(result.diagrams[0]?.status, "unavailable", label);
        assert.match(result.diagrams[0]?.message ?? "", /PlantUML executable "java" was not found on PATH\./u);
        assert.match(result.diagnostics[0]?.message ?? "", /was not found on PATH/u);

        const noProgram = fakeRunner();
        const missing = await renderPlantUmlDiagrams(unique(), { ...common, environment: {}, processes: noProgram });
        assert.equal(noProgram.calls.length, 0, label);
        assert.match(missing.diagrams[0]?.message ?? "", /PlantUML executable "plantuml" was not found on PATH\./u);
      }
    }
    // An absolute program, or one from JAVA_HOME, is run as given.
    const home = fakeRunner();
    await renderPlantUmlDiagrams(unique(), { workspaceRoot: workspace.root, trusted: true, environment: {}, platform: "win32", executablePath: "C:\\Elsewhere\\plantuml.exe", processes: home, files: windowsFiles });
    assert.equal(home.calls[0]?.command, "C:\\Elsewhere\\plantuml.exe");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("the program is looked up in the environment and platform of the machine that runs it", async () => {
  await withWorkspace(async (workspace) => {
    // A machine unlike the one this code runs on: its PATH and platform come with its processes.
    const runner = { ...fakeRunner(), environment: { Path: "C:\\Remote" }, platform: "win32" };
    const files = { ...nodeFiles, stat: (target: string) => target === "C:\\Remote\\java.exe"
      ? Promise.resolve({ kind: "file" as const, size: 1 })
      : nodeFiles.stat(target) };

    await renderPlantUmlDiagrams(unique(), {
      workspaceRoot: workspace.root, trusted: true, restrictedReads: true, jarPath: workspace.jarPath, processes: runner, files,
    });

    assert.equal(runner.calls[0]?.command, "C:\\Remote\\java.exe");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S12
test("a relative JAR path is always refused and no process is started", async () => {
  await withWorkspace(async (workspace) => {
    fs.mkdirSync(path.join(workspace.root, "tools"));
    fs.copyFileSync(workspace.jarPath, path.join(workspace.root, "tools", "plantuml.jar"));
    for (const restrictedReads of [true, false]) {
      for (const jarPath of ["tools/plantuml.jar", "plantuml.jar", "./plantuml.jar", "..\\plantuml.jar", "tools\\plantuml.jar"]) {
        const runner = fakeRunner();
        const result = await renderPlantUmlDiagrams(unique(), {
          workspaceRoot: workspace.root, trusted: true, restrictedReads, jarPath, platform: "win32", ...hostOf(runner),
        });
        assert.equal(runner.calls.length, 0, jarPath);
        assert.equal(result.diagrams[0]?.status, "error", jarPath);
        const expected = new RegExp(`The PlantUML JAR path "${jarPath.replace(/[\\.\/]/gu, "\\$&")}" is relative; markdownOkfSchemaStudio\\.plantuml\\.jarPath must be an absolute path\\.`, "u");
        assert.match(result.diagrams[0]?.message ?? "", expected);
        assert.match(result.diagnostics[0]?.message ?? "", expected);
      }
    }
    const absolute = fakeRunner();
    await renderPlantUmlDiagrams(unique(), { workspaceRoot: workspace.root, trusted: true, jarPath: path.join(workspace.root, "tools", "plantuml.jar"), ...hostOf(absolute) });
    assert.equal(absolute.calls.length, 1, "an absolute path inside the workspace is accepted");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("with restricted reads a relative executable path is refused and no process is started", async () => {
  await withWorkspace(async (workspace) => {
    for (const [options, expected] of [
      [{ executablePath: "./bin/plantuml" }, /The PlantUML executable path ".\/bin\/plantuml" is relative; a file outside a workspace folder needs an absolute path\./u],
      [{ executablePath: "bin\\plantuml.exe" }, /executable path "bin\\plantuml\.exe" is relative/u],
    ] as const) {
      const runner = fakeRunner();
      const result = await renderPlantUmlDiagrams(unique(), {
        workspaceRoot: workspace.root, trusted: true, restrictedReads: true, ...options, ...hostOf(runner),
      });
      assert.equal(runner.calls.length, 0, JSON.stringify(options));
      assert.equal(result.diagrams[0]?.status, "error");
      assert.match(result.diagrams[0]?.message ?? "", expected);
      assert.match(result.diagnostics[0]?.message ?? "", expected);
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("with restricted reads the JAR is given the include rules of the built-in engine", async () => {
  await withWorkspace(async (workspace) => {
    fs.mkdirSync(path.join(workspace.root, ".private"));
    fs.writeFileSync(path.join(workspace.root, ".private", "x.puml"), "A -> B\n");
    const source = "@startuml\n!include .private/x.puml\n@enduml";
    for (const [restrictedReads, started] of [[true, 0], [false, 1]] as const) {
      const runner = fakeRunner();
      const result = await renderPlantUmlDiagrams(diagramHtml(source), {
        workspaceRoot: workspace.root, trusted: true, restrictedReads, jarPath: workspace.jarPath,
        ...hostOf(runner),
      });
      assert.equal(runner.calls.length, started, String(restrictedReads));
      if (!started) {
        assert.match(result.diagrams[0]?.message ?? "", /PlantUML file \.private\/x\.puml could not be read\./u);
      }
    }
  });
});
