import { createHash, randomUUID } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import * as path from "node:path";

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const MAX_RESOURCE_BYTES = 16 * 1024 * 1024;

export class CanvasFileError extends Error {
  public constructor(public readonly status: number, message: string) { super(message); }
}

/** The file is not the version the save was made on, or another save competed with it. */
export class CanvasConflictError extends CanvasFileError {
  public constructor(message = "The document changed externally. Your draft is kept; reload the saved file before editing again.") {
    super(409, message);
  }
}

export const versionOf = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");
export const decodeText = (bytes: Uint8Array): string => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);

export async function checkedCanvasBackup(files: CanvasFiles, backup: string): Promise<string> {
  const recovery = path.join(files.root, ".studio-recovery");
  if (path.dirname(backup) !== recovery
    || !/^[a-f0-9-]{36}-/u.test(path.basename(backup))
    || path.basename(backup).slice(37) !== path.basename(files.document)) {
    throw new CanvasFileError(403, "The retained file is outside this document's recovery directory.");
  }
  const directory = await fs.lstat(recovery);
  const info = await fs.lstat(backup);
  if (!directory.isDirectory() || directory.isSymbolicLink() || !info.isFile() || info.nlink !== 1
    || info.size > MAX_DOCUMENT_BYTES || await fs.realpath(backup) !== backup) {
    throw new CanvasFileError(403, "The retained file was redirected or is not a bounded regular file.");
  }
  return backup;
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-043
export class CanvasFiles {
  private readonly resources = new Map<string, string>();

  private constructor(public readonly root: string, public readonly document: string) {}

  public static async open(root: string, document: string): Promise<CanvasFiles> {
    const files = new CanvasFiles(await fs.realpath(root), document);
    if (!/\.md$/iu.test(document)) throw new CanvasFileError(400, "Select a Markdown (.md) file.");
    await files.read(document, MAX_DOCUMENT_BYTES);
    return files;
  }

  public async checked(relative: string, directory = false): Promise<string> {
    if (typeof relative !== "string" || (!relative && !directory) || relative.includes("\\") || relative.includes("\0") || relative.includes(":")
      || path.posix.isAbsolute(relative) || path.win32.isAbsolute(relative)
      || relative.split("/").some((part) => part === ".." || part === "." || part.startsWith("."))) {
      throw new CanvasFileError(403, "Use a non-hidden workspace-relative POSIX path, without dot segments or links.");
    }
    let current = this.root;
    for (const part of relative ? relative.split("/") : []) {
      if (!part) throw new CanvasFileError(403, "Empty path segments are not supported.");
      current = path.join(current, part);
      const info = await fs.lstat(current);
      if (info.isSymbolicLink() || (!info.isDirectory() && (!info.isFile() || info.nlink !== 1))) {
        throw new CanvasFileError(403, "Symbolic links, hard links and special files are not supported.");
      }
    }
    if (await fs.realpath(current) !== current) throw new CanvasFileError(403, "The file path was redirected.");
    const info = await fs.stat(current);
    if (directory ? !info.isDirectory() : !info.isFile()) throw new CanvasFileError(400, "Unexpected file type.");
    return current;
  }

  public async read(relative: string, limit = MAX_RESOURCE_BYTES): Promise<Buffer> {
    const file = await this.checked(relative);
    const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.nlink !== 1 || info.size > limit) throw new CanvasFileError(413, "The file is not regular or is too large.");
      const bytes = await handle.readFile();
      if (bytes.length > limit) throw new CanvasFileError(413, "The file is too large.");
      return bytes;
    } finally { await handle.close(); }
  }

  public async resource(relative: string): Promise<Buffer> {
    if (!this.resources.has(relative) && this.resources.size >= 128) throw new CanvasFileError(413, "The canvas has reached its 128-resource limit.");
    const bytes = await this.read(relative);
    this.resources.set(relative, versionOf(bytes));
    return bytes;
  }

  public async list(relative: string): Promise<Array<{ name: string; type: "file" | "directory" }>> {
    let directory: string;
    try { directory = await this.checked(relative, true); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
    const entries = await fs.readdir(directory, { withFileTypes: true });
    return entries.filter((entry) => !entry.name.startsWith(".") && !entry.isSymbolicLink() && (entry.isFile() || entry.isDirectory()))
      .map((entry) => ({ name: entry.name, type: entry.isDirectory() ? "directory" : "file" }));
  }

  public async resourceVersion(): Promise<string> {
    for (const relative of this.resources.keys()) {
      try { this.resources.set(relative, versionOf(await this.read(relative))); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        this.resources.set(relative, "missing");
      }
    }
    return versionOf(JSON.stringify([...this.resources]));
  }
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-044
/**
 * Never replace an existing destination: move the old inode into recovery, compare it again,
 * then create the destination exclusively. An editor holding the old inode writes into recovery.
 */
export async function saveCanvasFile(files: CanvasFiles, expected: string, text: string): Promise<string> {
  if (Buffer.byteLength(text) > MAX_DOCUMENT_BYTES) throw new CanvasFileError(413, "The Markdown file exceeds 4 MiB.");
  const file = await files.checked(files.document);
  if (versionOf(await files.read(files.document, MAX_DOCUMENT_BYTES)) !== expected) {
    throw new CanvasConflictError();
  }
  const recovery = path.join(files.root, ".studio-recovery");
  await fs.mkdir(recovery, { recursive: true, mode: 0o700 });
  const directory = await fs.lstat(recovery);
  if (!directory.isDirectory() || directory.isSymbolicLink() || await fs.realpath(recovery) !== recovery) {
    throw new CanvasFileError(403, "The recovery directory was redirected.");
  }
  const backup = path.join(recovery, `${randomUUID()}-${path.basename(file)}`);
  const mode = (await fs.stat(file)).mode & 0o777;
  await fs.rename(file, backup);
  try {
    if (versionOf(await fs.readFile(await checkedCanvasBackup(files, backup))) !== expected) throw new CanvasConflictError("A competing save was preserved in recovery.");
    const handle = await fs.open(file, "wx", mode);
    try { await handle.writeFile(text, "utf8"); await handle.sync(); }
    finally { await handle.close(); }
    if (versionOf(await files.read(files.document, MAX_DOCUMENT_BYTES)) !== versionOf(text)) {
      throw new CanvasConflictError("Another editor saved during this save. Your draft and the previous file are kept.");
    }
    return backup;
  } catch (error) {
    try { await fs.copyFile(backup, file, constants.COPYFILE_EXCL); }
    catch (restore) { if ((restore as NodeJS.ErrnoException).code !== "EEXIST") throw new AggregateError([error, restore], `Save and recovery failed. Previous file: ${backup}`); }
    const message = `${error instanceof Error ? error.message : String(error)} Previous file: ${backup}`;
    // The destination exists again: another editor created it while the previous file was set aside.
    if (error instanceof CanvasConflictError || (error as NodeJS.ErrnoException).code === "EEXIST") throw new CanvasConflictError(message);
    throw new CanvasFileError(409, message);
  }
}
