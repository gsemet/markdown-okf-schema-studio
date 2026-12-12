import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { plantUmlProcessEnvironment } from "../../../src/core/render/plantUmlEnvironment";
import { renderPlantUmlDiagrams } from "../../../src/core/render/plantUmlRenderer";
import { FAKE_BIN, fakeRunner, hostOf } from "./plantUmlFakes";

const diagram = '<figure class="myst-plantuml-figure" data-line="3"><div class="myst-plantuml-diagram">@startuml\nA -> B\n@enduml</div></figure>';

const secrets = {
  // Built at run time so that no scanner reads a literal as a credential.
  STUDIO_CANARY_TOKEN: ["canary", "secret"].join("-"),
  GITHUB_TOKEN: ["ghp", "fake"].join("_"),
  AWS_SECRET_ACCESS_KEY: ["aws", "fake"].join("-"),
  HTTPS_PROXY: ["http://", ["user", "pass"].join(":"), "@proxy"].join(""),
};

// @tests_req SwRS-MDOKFSTUDIO-DIAG-145#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-145#S2
test("the allowlist keeps the variables a JVM needs and drops the rest", () => {
  const posix = plantUmlProcessEnvironment({
    PATH: "/usr/bin", JAVA_HOME: "/jdk", HOME: "/home/u", TMPDIR: "/tmp", LANG: "C", LC_ALL: "C", TZ: "UTC", DISPLAY: ":0",
    SystemRoot: "not a Windows variable here", ...secrets,
    JAVA_TOOL_OPTIONS: "-javaagent:/x.jar", _JAVA_OPTIONS: "-Dx=1", JDK_JAVA_OPTIONS: "-Dy=2",
  }, "linux");
  assert.deepEqual(posix, {
    PATH: "/usr/bin", JAVA_HOME: "/jdk", HOME: "/home/u", TMPDIR: "/tmp", LANG: "C", LC_ALL: "C", TZ: "UTC", DISPLAY: ":0",
  });

  const windows = plantUmlProcessEnvironment({
    Path: "C:\\Windows", SYSTEMROOT: "C:\\Windows", ComSpec: "cmd.exe", PATHEXT: ".EXE", USERPROFILE: "C:\\Users\\u",
    "ProgramFiles(x86)": "C:\\x86", ...secrets, java_tool_options: "-javaagent:/x.jar", Plantuml_Security_Profile: "UNSECURE",
  }, "win32");
  assert.deepEqual(windows, {
    Path: "C:\\Windows", SYSTEMROOT: "C:\\Windows", ComSpec: "cmd.exe", PATHEXT: ".EXE", USERPROFILE: "C:\\Users\\u",
    "ProgramFiles(x86)": "C:\\x86",
  }, "names are matched without regard to case on Windows, the Java options and PLANTUML variables refused in any case");

  assert.deepEqual(plantUmlProcessEnvironment({ path: "/lower", Path: "/mixed" }, "linux"), {}, "names are exact elsewhere");
  assert.deepEqual(plantUmlProcessEnvironment({ PATH: undefined }, "linux"), {});
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-145#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-145#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-145#S3
test("the PlantUML process is started with the allowlist and the variables the extension sets", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-okf-plantuml-env-"));
  try {
    const jarPath = path.join(root, "plantuml.jar");
    fs.writeFileSync(jarPath, "fake JAR");
    const runner = fakeRunner();
    const hostEnvironment = {
      PATH: FAKE_BIN, HOME: "/home/u", LANG: "C", ...secrets,
      JAVA_TOOL_OPTIONS: "-javaagent:/x.jar", _JAVA_OPTIONS: "-Dx=1",
      PLANTUML_SECURITY_PROFILE: "UNSECURE", PLANTUML_LIMIT_SIZE: "99999999", PLANTUML_INCLUDE_PATH: "/etc",
    };
    const machine = { ...runner, environment: hostEnvironment }; // its calls are those of `runner`
    for (const jar of [jarPath, undefined]) {
      await renderPlantUmlDiagrams(diagram, {
        workspaceRoot: root, trusted: true, ...(jar ? { jarPath: jar } : {}), ...hostOf(machine),
      });
    }
    assert.equal(runner.calls.length, 2);
    for (const call of runner.calls) {
      assert.equal(call.options.inheritEnvironment, false, "the runner adds nothing of the host's environment");
      const env = call.options.env ?? {};
      assert.deepEqual(Object.keys(env).sort(), [
        "HOME", "LANG", "PATH", "PLANTUML_ALLOWLIST_PATH", "PLANTUML_LIMIT_SIZE", "PLANTUML_SECURITY_PROFILE",
      ]);
      assert.equal(env.PLANTUML_SECURITY_PROFILE, "ALLOWLIST");
      assert.notEqual(env.PLANTUML_LIMIT_SIZE, "99999999");
      assert.equal(env.PLANTUML_ALLOWLIST_PATH, root);
      for (const name of [...Object.keys(secrets), "JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "PLANTUML_INCLUDE_PATH"]) {
        assert.equal(name in env, false, name);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
