/**
 * The reader's choices of the web host (theme mode, view preferences, edit mode, ...): a
 * `KeyValueStore` over the browser's `localStorage`. The storage may be missing (a sandboxed frame,
 * a privacy setting), may throw, or may be full: the choices then stay in memory for the life of
 * the instance and nothing is raised. Values are JSON; a value that does not parse is ignored.
 */

import type { KeyValueStore } from "../host-api/keyValueStore";

/** Every key of the web host starts with this prefix, so it never meets another script's keys. */
export const WEB_PREFERENCES_PREFIX = "markdownOkfSchemaStudio.";

/** The part of `Storage` the web host uses. */
export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser's `localStorage`, or undefined when the browser gives none (or throws on the access). */
export function browserStorage(): StorageLike | undefined {
  try {
    const storage = (globalThis as { localStorage?: StorageLike }).localStorage;
    return storage ?? undefined;
  } catch {
    return undefined;
  }
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-014
/** Creates the store over `storage` (the browser's, by default), falling back to memory on any failure. */
export function createWebPreferences(storage: StorageLike | undefined = browserStorage()): KeyValueStore {
  /** The values the storage could not take (or, without a storage, every value). */
  const memory = new Map<string, unknown>();
  const stored = (key: string): string | null | "error" => {
    if (!storage) return "error";
    try {
      return storage.getItem(WEB_PREFERENCES_PREFIX + key);
    } catch {
      return "error";
    }
  };
  return {
    get<T>(key: string): T | undefined {
      if (memory.has(key)) return memory.get(key) as T | undefined;
      const raw = stored(key);
      if (raw === "error") return memory.get(key) as T | undefined;
      if (raw === null) return undefined;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return undefined;
      }
    },
    update(key, value) {
      memory.delete(key);
      if (storage) {
        try {
          if (value === undefined) storage.removeItem(WEB_PREFERENCES_PREFIX + key);
          else storage.setItem(WEB_PREFERENCES_PREFIX + key, JSON.stringify(value));
          return Promise.resolve();
        } catch {
          // Full, or refused: the value stays in memory.
        }
      }
      if (value !== undefined) memory.set(key, value);
      return Promise.resolve();
    },
    keys() {
      const names = new Set<string>(memory.keys());
      if (storage) {
        try {
          for (let index = 0; index < storage.length; index += 1) {
            const name = storage.key(index);
            if (name?.startsWith(WEB_PREFERENCES_PREFIX)) names.add(name.slice(WEB_PREFERENCES_PREFIX.length));
          }
        } catch {
          // An unreadable storage lists nothing more than the memory.
        }
      }
      return [...names];
    },
  };
}
