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
  /** The first line of `java -jar plantuml.jar -version`. */
  readonly version: string;
}

const UBUNTU_JAR = "/usr/share/plantuml/plantuml.jar";

/** The JAR and the Java of this machine, or why the walk cannot run. */
export function findPlantUmlJar(environment: NodeJS.ProcessEnv = process.env): PlantUmlJar | { missing: string } {
  const jar = path.resolve(environment.STUDIO_PLANTUML_JAR || UBUNTU_JAR);
  if (!fs.existsSync(jar)) {
    return { missing: `No PlantUML JAR at ${jar}: set STUDIO_PLANTUML_JAR to the path of plantuml.jar.` };
  }
  const java = environment.JAVA_HOME
    ? path.join(environment.JAVA_HOME, "bin", process.platform === "win32" ? "java.exe" : "java")
    : "java";
  const answer = spawnSync(java, ["-Djava.awt.headless=true", "-jar", jar, "-version"], { encoding: "utf8", timeout: 60_000 });
  if (answer.status !== 0) {
    return { missing: `${java} does not run ${jar}: ${answer.error?.message ?? answer.stderr}` };
  }
  return { jar, java, version: answer.stdout.split(/\r?\n/u)[0]!.trim() };
}
