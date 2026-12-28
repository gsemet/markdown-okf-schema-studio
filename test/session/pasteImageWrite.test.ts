/**
 * The pasted-image write of the host request controller (`src/session/features/hostRequests.ts`).
 * CI run 40016132398 read an empty `image.png`: a host's `writeFile` creates the file before it
 * writes its bytes (VS Code's disk provider opens it with `w`, then writes), so the chosen name was
 * visible empty while the write ran, and stayed empty or partial when the write failed. The file
 * system here writes the same way, in two steps, and records what the folder shows in between.
 */

import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import type { FileSystem } from "../../src/host-api/fileSystem";
import { createMemoryFileSystem } from "../../src/host-memory/memoryFileSystem";
import { HostRequestController } from "../../src/session/features/hostRequests";
import type { PageMessageRouter } from "../../src/session/pageMessages";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";

const FOLDER = "/ws/docs";
/** A 1x1 transparent PNG. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

interface Harness {
  files: FileSystem;
  /** `name (size)` of every visible image file of the folder, seen while a write was half done. */
  seenMidWrite: string[];
  paste(extra?: { mime: string; dataBase64: string }): Promise<Record<string, unknown> | undefined>;
  images(): Promise<string[]>;
  /** The pasted images the session records for a block save that fails (see `edits.pastedImages`). */
  pastedImages(): readonly string[] | undefined;
}

/**
 * A controller over an in-memory folder whose `writeFile` first creates the file empty, lets the
 * event loop run (where a reader looks at the folder), then writes the bytes, or fails when
 * `failWrite` is set, like a full disk.
 */
interface HarnessOptions {
  failWrite?: boolean;
  beforeWrite?: (files: FileSystem) => Promise<void>;
  /** Replaces the rename: `real` is the memory file system's one, both paths as the memory knows them. */
  rename?: (memory: FileSystem, from: string, to: string, overwrite: boolean | undefined) => Promise<void>;
  delete?: (memory: FileSystem, target: string) => Promise<void>;
}

function harness(options: HarnessOptions = {}): Harness {
  const memory = createMemoryFileSystem();
  memory.addFile(`${FOLDER}/chapter.md`, "# Chapter\n");
  const seenMidWrite: string[] = [];
  const images = async (): Promise<string[]> => (await memory.readDirectory(FOLDER))
    .map(([name]) => name).filter((name) => name !== "chapter.md").sort();
  let beforeWrite = options.beforeWrite;
  // The controller joins paths natively (backslashes on Windows); the memory file system is POSIX.
  const posix = (value: unknown): unknown => (typeof value === "string" ? value.split(path.sep).join("/") : value);
  const onMemory = Object.fromEntries(Object.entries(memory).map(([key, value]) => [key,
    typeof value === "function" ? (...args: unknown[]) => value(...args.map(posix)) : value])) as unknown as FileSystem;
  const files: FileSystem = {
    ...onMemory,
    async writeFile(target, data) {
      if (beforeWrite) {
        const step = beforeWrite;
        beforeWrite = undefined;
        await step(memory);
      }
      await onMemory.writeFile(target, new Uint8Array());
      await Promise.resolve();
      for (const name of await images()) {
        if (!name.startsWith(".")) seenMidWrite.push(`${name} (${(await memory.stat(`${FOLDER}/${name}`)).size})`);
      }
      if (options.failWrite) throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
      await onMemory.writeFile(target, data);
    },
    rename: (from, to, how) => (options.rename
      ? options.rename(memory, posix(from) as string, posix(to) as string, how?.overwrite)
      : onMemory.rename(from, to, how)),
    delete: (target) => (options.delete
      ? options.delete(memory, posix(target) as string)
      : onMemory.delete(target)),
  };
  const manager = {
    host: { files, workspace: { folderOf: () => ({ path: "/ws" }) }, ui: {} },
    canonicalPath: (value: string) => value,
  } as unknown as PreviewManager;
  const handlers = new Map<string, (message: unknown, preview: PreviewSession) => unknown>();
  const router = { on: (type: string, handler: never) => handlers.set(type, handler) } as unknown as PageMessageRouter;
  new HostRequestController(manager).register(router);
  const posted: Array<Record<string, unknown>> = [];
  const preview = {
    restrictedReads: false,
    edits: {},
    documentUri: "file:///ws/docs/chapter.md",
    document: { id: "file:///ws/docs/chapter.md", path: `${FOLDER}/chapter.md` },
    postToPage: (message: Record<string, unknown>) => {
      posted.push(message);
      return Promise.resolve(true);
    },
  } as unknown as PreviewSession;
  let count = 0;
  return {
    files: memory,
    seenMidWrite,
    images,
    pastedImages: () => preview.edits.pastedImages,
    async paste(extra) {
      count += 1;
      const editId = `paste-${count}`;
      await handlers.get("previewPasteImage")!({
        type: "previewPasteImage", documentId: preview.documentUri, revision: 1, requestId: 1, editId,
        mime: "image/png", dataBase64: PNG.toString("base64"), ...extra,
      }, preview);
      return posted.find((message) => message.editId === editId);
    },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S2
test("a pasted image never shows under its name before all its bytes are written", async () => {
  const { files, seenMidWrite, paste, images } = harness();
  const result = await paste();
  assert.deepEqual(result?.ok, true, `host answer: ${JSON.stringify(result)}`);
  assert.equal(result?.fileName, "image.png");
  assert.deepEqual(seenMidWrite, [], "while the bytes were written, the folder showed these images");
  assert.deepEqual(await images(), ["image.png"], "nothing but the image is left in the folder");
  assert.deepEqual(Buffer.from(await files.readFile(`${FOLDER}/image.png`)), PNG);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S6
test("a failed write leaves no file, empty or partial, and the page gets the reason", async () => {
  const { paste, images } = harness({ failWrite: true });
  const result = await paste();
  assert.equal(result?.ok, false, `host answer: ${JSON.stringify(result)}`);
  assert.match(String(result?.reason), /ENOSPC/u);
  assert.deepEqual(await images(), [], "the folder keeps no file of the failed paste");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S6
test("a file created under the chosen name during the write is kept and the paste takes the next name", async () => {
  const other = new TextEncoder().encode("written by someone else");
  const { files, paste, images, pastedImages } = harness({
    beforeWrite: (memory) => memory.writeFile(`${FOLDER}/image.png`, other),
  });
  const result = await paste();
  assert.equal(result?.ok, true, `host answer: ${JSON.stringify(result)}`);
  assert.equal(result?.fileName, "image-1.png");
  assert.deepEqual(pastedImages(), [path.join(FOLDER, "image-1.png")], "the saved image is recorded for a failed block save");
  assert.deepEqual(await files.readFile(`${FOLDER}/image.png`), other, "the other writer's file is unchanged");
  assert.deepEqual(Buffer.from(await files.readFile(`${FOLDER}/image-1.png`)), PNG);
  assert.deepEqual(await images(), ["image-1.png", "image.png"], "the hidden file of the paste is removed");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S3
test("the next paste removes old hidden partial files of its own naming and nothing else", async () => {
  const old = Date.now() - 60 * 60 * 1000;
  const { files, paste, images } = harness();
  const memory = files as unknown as { addFile(path: string, text: string, mtimeMs?: number): void };
  const staleOurs = [".image.png.k3j9x0ab.partial", ".image-12.webp.0a.partial"];
  const keep = [
    ".image.png.zz9.partial", // ours but recent: another paste may still be writing it
    ".notes.txt.k3j9x0ab.partial", // not an image name of ours
    "image.png.k3j9x0ab.partial", // not hidden
    ".image.png.K3J9X0AB.partial", // wrong alphabet
    ".image.png.k3j9x0abc.partial", // a suffix of nine characters
    "old.png", // an ordinary old file
  ];
  for (const name of [...staleOurs, ...keep]) memory.addFile(`${FOLDER}/${name}`, "x", name === keep[0] ? Date.now() : old);
  const result = await paste();
  assert.equal(result?.ok, true, `host answer: ${JSON.stringify(result)}`);
  assert.deepEqual(await images(), [...keep, "image.png"].sort());
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S1
test("the name follows the type of the bytes and the names the folder already holds", async () => {
  const images = [
    ["image/png", PNG, "image.png"],
    ["image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image.jpg"],
    ["image/gif", Buffer.from("GIF89a"), "image.gif"],
    ["image/webp", Buffer.from("RIFF\0\0\0\0WEBP"), "image.webp"],
  ] as const;
  for (const [mime, bytes, name] of images) {
    const { files, paste } = harness();
    const result = await paste({ mime, dataBase64: bytes.toString("base64") });
    assert.deepEqual({ ok: result?.ok, fileName: result?.fileName }, { ok: true, fileName: name });
    assert.deepEqual(Buffer.from(await files.readFile(`${FOLDER}/${name}`)), bytes);
  }
  for (const [held, name] of [[["image.png", "image-1.png"], "image-2.png"], [["IMAGE.png"], "image-1.png"]] as const) {
    const { files, paste } = harness();
    for (const taken of held) await files.writeFile(`${FOLDER}/${taken}`, new Uint8Array([1]));
    assert.equal((await paste())?.fileName, name, held.join());
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S2
test("the bytes go to a hidden partial file, renamed without overwriting, five times at most", async () => {
  const renames: Array<[string, string, boolean | undefined]> = [];
  const taken = harness({
    async rename(memory, from, to, overwrite) {
      renames.push([path.posix.basename(from), path.posix.basename(to), overwrite]);
      await memory.writeFile(to, new Uint8Array([1])); // another program takes the name just before
      await memory.rename(from, to, { overwrite });
    },
  });
  const refused = await taken.paste();
  assert.equal(refused?.ok, false, `host answer: ${JSON.stringify(refused)}`);
  assert.equal(typeof refused?.reason, "string");
  const names = ["image.png", "image-1.png", "image-2.png", "image-3.png", "image-4.png"];
  assert.deepEqual(renames.map(([, to, overwrite]) => [to, overwrite]), names.map((name) => [name, false]));
  for (const [from, to] of renames) assert.match(from, new RegExp(`^\\.${to.replace(".", "\\.")}\\.[0-9a-z]{1,8}\\.partial$`, "u"));
  assert.deepEqual(await taken.images(), [...names].sort(), "no partial file is left");

  let attempts = 0;
  const broken = harness({ rename: () => { attempts += 1; return Promise.reject(new Error("EPERM: not permitted")); } });
  const result = await broken.paste();
  assert.deepEqual({ ok: result?.ok, reason: result?.reason }, { ok: false, reason: "EPERM: not permitted" });
  assert.equal(attempts, 1, "a failure that is not a taken name is not retried");
  assert.deepEqual(await broken.images(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S3
test("a leftover that cannot be removed does not stop the paste", async () => {
  const stale = ".image.png.k3j9x0ab.partial";
  const { files, paste, images } = harness({ delete: () => Promise.reject(new Error("EPERM")) });
  (files as unknown as { addFile(path: string, text: string, mtimeMs?: number): void })
    .addFile(`${FOLDER}/${stale}`, "x", Date.now() - 60 * 60 * 1000);
  const result = await paste();
  assert.equal(result?.fileName, "image.png", `host answer: ${JSON.stringify(result)}`);
  assert.deepEqual(await images(), [stale, "image.png"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S4
test("image-1000.png is the last name: past it the paste is refused and nothing is written", async () => {
  const fill = async (files: FileSystem, last: number): Promise<void> => {
    await files.writeFile(`${FOLDER}/image.png`, new Uint8Array([1]));
    for (let index = 1; index <= last; index += 1) await files.writeFile(`${FOLDER}/image-${index}.png`, new Uint8Array([1]));
  };
  const free = harness();
  await fill(free.files, 999);
  assert.equal((await free.paste())?.fileName, "image-1000.png");
  assert.deepEqual(Buffer.from(await free.files.readFile(`${FOLDER}/image-1000.png`)), PNG);
  const full = harness();
  await fill(full.files, 1000);
  const before = await full.images();
  const result = await full.paste();
  assert.deepEqual({ ok: result?.ok, reason: result?.reason },
    { ok: false, reason: "Too many pasted images next to this document." });
  assert.deepEqual(await full.images(), before);
});
