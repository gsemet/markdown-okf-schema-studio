/**
 * The environment the PlantUML process gets: an allowlist of the host's variables, never the whole
 * environment, so the tokens and secrets of the extension host (an access token, a cloud key, a
 * proxy password) are not visible to the JAR or to a `plantuml` launcher script. Pure module: the
 * environment and the platform are arguments.
 */

/** Variables a JVM and a launcher script need on every platform (matched by exact name). */
const COMMON_NAMES: readonly string[] = [
  "PATH", "JAVA_HOME", "TMPDIR", "TMP", "TEMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
  "LANG", "LANGUAGE", "TZ", "DISPLAY",
];

/** The system variables Windows needs to start a JVM (a JVM without `SystemRoot` does not start). */
const WINDOWS_NAMES: readonly string[] = [
  "SystemRoot", "SystemDrive", "windir", "COMSPEC", "PATHEXT", "ProgramData", "ProgramFiles",
  "ProgramFiles(x86)", "ProgramW6432", "CommonProgramFiles", "CommonProgramFiles(x86)",
  "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE", "USERNAME", "USERDOMAIN", "OS",
];

/** The locale family (`LC_ALL`, `LC_CTYPE`, ...): matched by prefix. */
const LOCALE_PREFIX = "LC_";

/**
 * Variables that would change what the JVM runs or how the security profile reads: never passed,
 * even when the host sets them (`JAVA_TOOL_OPTIONS` and `_JAVA_OPTIONS` override the options the
 * renderer gives `java`; an incoming `PLANTUML_*` must not weaken the profile the renderer sets).
 */
const REFUSED_NAMES: readonly string[] = ["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"];
const REFUSED_PREFIX = "PLANTUML_";

// @implements_req SwRS-MDOKFSTUDIO-DIAG-145
/**
 * The variables of `environment` the PlantUML process may see, with the host's own spelling of each
 * name. On `win32` the names are matched without regard to case (`Path`, `SystemRoot`); elsewhere
 * exactly. The `PLANTUML_*` variables the renderer sets are added by the caller.
 */
export function plantUmlProcessEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
  platform: string,
): Record<string, string> {
  const windows = platform === "win32";
  const fold = (name: string): string => (windows ? name.toUpperCase() : name);
  const allowed = new Set((windows ? [...COMMON_NAMES, ...WINDOWS_NAMES] : COMMON_NAMES).map(fold));
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(environment)) {
    if (value === undefined) {
      continue;
    }
    const folded = fold(name);
    if (REFUSED_NAMES.some((refused) => fold(refused) === folded) || folded.startsWith(REFUSED_PREFIX)) {
      continue;
    }
    if (allowed.has(folded) || folded.startsWith(LOCALE_PREFIX)) {
      result[name] = value;
    }
  }
  return result;
}
