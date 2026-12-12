/**
 * Reads the settings a workspace or folder settings file holds (`.vscode/settings.json`, the
 * `settings` of a `.code-workspace`), straight from the disk, synchronously. VS Code drops the
 * value of a `machine` setting found in those files before the extension can see it, so the
 * extension reads the files itself to tell the user that a repository set one.
 *
 * Each file is parsed once and kept until its modification time or size changes.
 */

import * as fs from "node:fs";

import { parseJsonc } from "./jsonc";

interface CachedFile {
  mtimeMs: number;
  size: number;
  settings: Readonly<Record<string, unknown>>;
}

/** Reads settings files, and forgets the ones a watcher says changed. */
export interface SettingsFileReader {
  /**
   * The settings of `file`: the `settings` object of a `.code-workspace` (`workspace`), or the whole
   * object of a `settings.json`. Empty when the file is missing, unreadable or not an object.
   */
  read(file: string, kind: "folder" | "workspace"): Readonly<Record<string, unknown>>;
  /** Drops what is known of `file` (its next read parses it again). */
  forget(file: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A reader with its own cache. */
export function createSettingsFileReader(): SettingsFileReader {
  const cache = new Map<string, CachedFile>();
  return {
    read(file, kind) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(file);
      } catch {
        cache.delete(file);
        return {};
      }
      const cached = cache.get(file);
      if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
        return cached.settings;
      }
      let settings: Readonly<Record<string, unknown>> = {};
      try {
        const parsed = parseJsonc(fs.readFileSync(file, "utf8"));
        const holder = kind === "workspace" && isRecord(parsed) ? parsed.settings : parsed;
        settings = isRecord(holder) ? holder : {};
      } catch {
        settings = {};
      }
      cache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, settings });
      return settings;
    },
    forget(file) {
      cache.delete(file);
    },
  };
}
