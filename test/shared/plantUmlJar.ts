/**
 * The PlantUML JAR and the Java the walks of "PlantUML with the JAR" run: the JAR of
 * `STUDIO_PLANTUML_JAR`, else the one Ubuntu's `plantuml` package installs. No walk downloads one.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

export interface PlantUmlJar {
  /** Absolute path of `plantuml.jar`. */
  readonly jar: string;
  /** The Java command: the one of `JAVA_HOME`, else `java` of the PATH. */
  readonly java: string;
  /** The first line `java -jar plantuml.jar -version` writes, or how it ended when it writes none. */
  readonly version: string;
}

/** One run of a program, as a walk reports it. */
export interface ProgramOutcome {
  readonly command: string;
  readonly args: readonly string[];
  /** The exit code; null without one. */
  readonly status: number | null;
  readonly signal?: string | null;
  /** Why the program could not be run. */
  readonly error?: string;
  readonly stdout?: string;
  readonly stderr?: string;
}

/** The command, how it ended and the start of what it wrote: a failure in CI says all of it. */
export const describeRun = (run: ProgramOutcome): string =>
  `${run.command} ${run.args.join(" ")}\n`
  + `  status ${run.status}, signal ${run.signal ?? "none"}, error ${run.error ?? "none"}\n`
  + `  stderr: ${(run.stderr ?? "").slice(0, 2_000)}\n`
  + `  stdout: ${(run.stdout ?? "").slice(0, 500)}`;

/** Java opens no display: it starts where it cannot reach the one `DISPLAY` names. */
const HEADLESS = "-Djava.awt.headless=true";

/** Whether `args` start `jar` with a headless Java: the option before `-jar`, the JAR after it. */
export function startsJarHeadless(args: readonly string[], jar: string): boolean {
  const at = args.indexOf("-jar");
  return at >= 0 && args[at + 1] === jar && args.slice(0, at).includes(HEADLESS);
}

const UBUNTU_JAR = "/usr/share/plantuml/plantuml.jar";
const PROBE = "@startuml\nAlice -> Bob\n@enduml\n";

/** The JAR and the Java of this machine, or why the walk cannot run. */
export function findPlantUmlJar(environment: NodeJS.ProcessEnv = process.env): PlantUmlJar | { missing: string } {
  const jar = path.resolve(environment.STUDIO_PLANTUML_JAR || UBUNTU_JAR);
  if (!fs.existsSync(jar)) {
    return { missing: `No PlantUML JAR at ${jar}: set STUDIO_PLANTUML_JAR to the path of plantuml.jar.` };
  }
  const java = environment.JAVA_HOME
    ? path.join(environment.JAVA_HOME, "bin", process.platform === "win32" ? "java.exe" : "java")
    : "java";
  const start = (args: string[], input?: string) =>
    spawnSync(java, args, { encoding: "utf8", input, timeout: 60_000 });
  // The probe is the product's run of the JAR: one diagram on the input, its SVG on the output.
  const args = [HEADLESS, "-jar", jar, "-pipe", "-tsvg"];
  const probe = start(args, PROBE);
  if (probe.status !== 0 || !probe.stdout.includes("<svg")) {
    return {
      missing: `The PlantUML JAR draws no diagram:\n${describeRun({
        command: java, args, status: probe.status, signal: probe.signal, error: probe.error?.message,
        stdout: probe.stdout ?? "", stderr: probe.stderr ?? "",
      })}`,
    };
  }
  // PlantUML 1.2020.2 can end `-version` with an error on a Graphviz it does not know, so its status
  // is not read.
  const answer = start([HEADLESS, "-jar", jar, "-version"]);
  const version = (answer.stdout ?? "").split(/\r?\n/u)[0]!.trim() || `unknown, -version ended with status ${answer.status}`;
  return { jar, java, version };
}
