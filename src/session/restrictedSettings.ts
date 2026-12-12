/**
 * The settings a repository must not set, and what the preview does about them.
 *
 * A workspace or folder settings file is the repository's own. Three settings are read from the
 * user (or remote) settings only: `plantuml.useJar`, `plantuml.jarPath` and
 * `frontmatter.allowOutsideWorkspaceLinks` (scope `machine`). A repository value is ignored and the
 * status region names the setting. `frontmatter.bundleRoot` and `frontmatter.projectRoot` keep
 * their scope: a repository value counts only when the root resolution finds it inside a workspace
 * folder (see `resolveFrontmatterLinkRoots`), so this module tells it which level each came from.
 *
 * The levels come from the `SettingScopes` port. A host without one (the memory host, the web host)
 * has no repository to tell apart: the three machine settings are read as set, with no diagnostic,
 * and every root value is a workspace value, so it is confined.
 */

import {
  FRONTMATTER_CONFIGURATION_SECTION,
  readFrontmatterConfiguration,
  type FrontmatterConfiguration,
} from "../core/configuration/frontmatterConfiguration";
import {
  PLANTUML_CONFIGURATION_SECTION,
  readPlantUmlConfiguration,
  readPlantUmlEngineSettings,
  type PlantUmlConfiguration,
  type PlantUmlEngineSettings,
} from "../core/configuration/plantUmlConfiguration";
import { machineSettingNames, type SettingsSource } from "../core/configuration/settingsRegistry";
import type { IgnoredLinkRoot, LinkRootSource } from "../core/frontmatter/fileLinkTypes";
import type { PreviewStatusDiagnostic } from "../core/preview/previewStatus";
import { isRelativeJarPath, relativeJarPathMessage } from "../core/render/plantUmlRenderer";
import type { Settings } from "../host-api/settings";
import type { SettingLevels, SettingScopes } from "../host-api/settingScopes";

/** The `code` of the status lines this module produces. */
export const RESTRICTED_SETTING_CODE = "restricted-setting";
export const IGNORED_LINK_ROOT_CODE = "ignored-link-root";
export const INVALID_JAR_PATH_CODE = "invalid-jar-path";

const MACHINE_SETTINGS: ReadonlySet<string> = new Set(machineSettingNames());
const ROOT_KEYS: readonly string[] = ["bundleRoot", "projectRoot"];

/** The level each configured link root came from. */
export interface LinkRootSources {
  bundleRoot: LinkRootSource;
  projectRoot: LinkRootSource;
}

/** The settings of one preview's document, as the extension may use them. */
export interface StudioConfiguration {
  plantUmlConfiguration: PlantUmlConfiguration;
  plantUmlEngineSettings: PlantUmlEngineSettings;
  frontmatterConfiguration: FrontmatterConfiguration;
  /** Where the two link roots come from: a `workspace` one is confined to the workspace folders. */
  rootSources: LinkRootSources;
  /** One status line per restricted setting a repository set. */
  diagnostics: PreviewStatusDiagnostic[];
}

/** What the session needs of the host to read the settings. */
export interface StudioSettingsHost {
  readonly settings: Settings;
  readonly settingScopes?: SettingScopes | undefined;
  /** The machine the JAR would run on. */
  readonly processes?: { readonly platform: string } | undefined;
}

const repositoryLevel = (levels: SettingLevels): boolean =>
  levels.workspace !== undefined || levels.workspaceFolder !== undefined;

/**
 * The settings of `section` for the document `resource`: a restricted setting a repository set is
 * read as the user's value (or unset), and a link root as the level that holds it.
 */
function guardedSource(
  settings: Settings,
  section: string,
  scopes: SettingScopes | undefined,
  resource: string | undefined,
): SettingsSource {
  const base = settings.section(section);
  if (!scopes) {
    return base;
  }
  return {
    get<T>(key: string, defaultValue: T): T {
      const root = section === FRONTMATTER_CONFIGURATION_SECTION && ROOT_KEYS.includes(key);
      if (!root && !MACHINE_SETTINGS.has(`${section}.${key}`)) {
        return base.get(key, defaultValue);
      }
      const levels = scopes.inspect(section, key, resource);
      if (!repositoryLevel(levels)) {
        return base.get(key, defaultValue);
      }
      const value = root ? levels.workspaceFolder ?? levels.workspace : levels.user;
      return (value ?? defaultValue) as T;
    },
  };
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-102
/** The status line of a restricted setting a workspace or folder settings file sets. */
function restrictedSettingDiagnostic(setting: string): PreviewStatusDiagnostic {
  return {
    message: `${setting} is set in a workspace or folder settings file and is ignored: set it in your user settings.`,
    severity: "warning",
    code: RESTRICTED_SETTING_CODE,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-084
/**
 * The status line of a relative `plantuml.jarPath` while the JAR engine is on: the JAR is never
 * started from it, with or without a diagram on the page. Its text is the diagrams' error.
 */
function relativeJarPathDiagnostic(jarPath: string): PreviewStatusDiagnostic {
  return { message: relativeJarPathMessage(jarPath), severity: "error", code: INVALID_JAR_PATH_CODE };
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-102
/** The status lines of the link roots a repository set outside every workspace folder. */
export function ignoredLinkRootDiagnostics(ignored: readonly IgnoredLinkRoot[]): PreviewStatusDiagnostic[] {
  return ignored.map(({ setting, value }) => ({
    message: `${FRONTMATTER_CONFIGURATION_SECTION}.${setting} "${value}" is outside every workspace folder and is ignored: `
      + "keep it inside a workspace folder, or set it in your user settings.",
    severity: "warning",
    code: IGNORED_LINK_ROOT_CODE,
  }));
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-102
/**
 * The PlantUML and frontmatter settings of the document `resource` (its id; empty when the preview
 * has none), with the restricted ones read as above, the level of each link root, and the status
 * lines for the restricted settings a repository set.
 */
export function readStudioConfiguration(host: StudioSettingsHost, resource: string): StudioConfiguration {
  const scopes = host.settingScopes;
  const at = resource === "" ? undefined : resource;
  const plantUml = guardedSource(host.settings, PLANTUML_CONFIGURATION_SECTION, scopes, at);
  const frontmatter = guardedSource(host.settings, FRONTMATTER_CONFIGURATION_SECTION, scopes, at);
  const rootSource = (key: string): LinkRootSource =>
    scopes === undefined || repositoryLevel(scopes.inspect(FRONTMATTER_CONFIGURATION_SECTION, key, at))
      ? "workspace"
      : "user";
  const diagnostics: PreviewStatusDiagnostic[] = [];
  if (scopes) {
    for (const name of MACHINE_SETTINGS) {
      const split = name.lastIndexOf(".");
      if (repositoryLevel(scopes.inspect(name.slice(0, split), name.slice(split + 1), at))) {
        diagnostics.push(restrictedSettingDiagnostic(name));
      }
    }
  }
  const plantUmlConfiguration = readPlantUmlConfiguration(plantUml);
  const plantUmlEngineSettings = readPlantUmlEngineSettings(plantUml);
  const jarPath = plantUmlConfiguration.jarPath.trim();
  // A host with no process runner has no platform: the Windows reading accepts both forms of a path.
  if (plantUmlEngineSettings.useJar && jarPath && isRelativeJarPath(jarPath, host.processes?.platform ?? "win32")) {
    diagnostics.push(relativeJarPathDiagnostic(jarPath));
  }
  return {
    plantUmlConfiguration,
    plantUmlEngineSettings,
    frontmatterConfiguration: readFrontmatterConfiguration(frontmatter),
    rootSources: { bundleRoot: rootSource("bundleRoot"), projectRoot: rootSource("projectRoot") },
    diagnostics,
  };
}
