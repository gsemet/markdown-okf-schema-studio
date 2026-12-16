/**
 * The reader's choices of the web host (CR 596): kept in the browser storage under the Studio's own
 * prefix, in memory when the storage is missing, refuses or holds what is no JSON.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { browserStorage, createWebPreferences, WEB_PREFERENCES_PREFIX, type StorageLike } from "../../src/host-web/webPreferences";

class MapStorage implements StorageLike {
  readonly items = new Map<string, string>();
  readonly touched: string[] = [];
  get length(): number { return this.items.size; }
  key(index: number): string | null { return [...this.items.keys()][index] ?? null; }
  getItem(key: string): string | null { this.touched.push(key); return this.items.get(key) ?? null; }
  setItem(key: string, value: string): void { this.touched.push(key); this.items.set(key, value); }
  removeItem(key: string): void { this.touched.push(key); this.items.delete(key); }
}

class RefusingStorage implements StorageLike {
  get length(): number { throw new Error("denied"); }
  key(): string | null { throw new Error("denied"); }
  getItem(): string | null { throw new Error("denied"); }
  setItem(): void { throw new Error("quota"); }
  removeItem(): void { throw new Error("denied"); }
}

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S1
test("a value is JSON under the Studio's prefix, read back, listed and removed; another script's keys are never touched", async () => {
  const storage = new MapStorage();
  storage.items.set("theme", "other script");
  const preferences = createWebPreferences(storage);
  await preferences.update("editMode", { on: true, count: 2 });
  await preferences.update("zoom", 1.5);
  assert.equal(storage.items.get(`${WEB_PREFERENCES_PREFIX}editMode`), '{"on":true,"count":2}');
  assert.deepEqual(preferences.get("editMode"), { on: true, count: 2 });
  assert.equal(preferences.get<number>("zoom"), 1.5);
  assert.equal(preferences.get("theme"), undefined, "a key of another script is not ours");
  assert.deepEqual([...preferences.keys()].sort(), ["editMode", "zoom"]);
  await preferences.update("zoom", undefined);
  assert.equal(preferences.get("zoom"), undefined);
  assert.deepEqual(preferences.keys(), ["editMode"]);
  assert.ok(storage.touched.every((key) => key.startsWith(WEB_PREFERENCES_PREFIX)), "only the Studio's keys were read or written");
  assert.equal(storage.items.get("theme"), "other script");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S1
test("a value stored by an earlier instance is read by the next one", async () => {
  const storage = new MapStorage();
  await createWebPreferences(storage).update("palette", "gfm");
  assert.equal(createWebPreferences(storage).get("palette"), "gfm");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S2
test("a storage that throws keeps the value in memory, and nothing throws", async () => {
  const preferences = createWebPreferences(new RefusingStorage());
  assert.equal(preferences.get("a"), undefined);
  await preferences.update("a", [1, 2]);
  assert.deepEqual(preferences.get("a"), [1, 2]);
  assert.deepEqual(preferences.keys(), ["a"]);
  await preferences.update("a", undefined);
  assert.equal(preferences.get("a"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S2
test("a full storage keeps what it could not take in memory, for the life of the instance only", async () => {
  const storage = new MapStorage();
  storage.setItem = () => { throw new Error("quota"); };
  const preferences = createWebPreferences(storage);
  await preferences.update("k", "v");
  assert.equal(preferences.get("k"), "v");
  assert.equal(createWebPreferences(storage).get("k"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S3
test("without a storage the memory answers, and a stored text that is no JSON is no value", async () => {
  const none = createWebPreferences(undefined);
  await none.update("a", 1);
  assert.equal(none.get("a"), 1);
  assert.deepEqual(none.keys(), ["a"]);
  const storage = new MapStorage();
  storage.items.set(`${WEB_PREFERENCES_PREFIX}broken`, "{not json");
  assert.equal(createWebPreferences(storage).get("broken"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S3
test("the browser's storage is looked up when none is given, and a browser that throws on the access has none", () => {
  const holder = globalThis as { localStorage?: unknown };
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    const storage = new MapStorage();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
    assert.equal(browserStorage(), storage);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("SecurityError"); } });
    assert.equal(browserStorage(), undefined);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: undefined });
    assert.equal(browserStorage(), undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete holder.localStorage;
  }
});
