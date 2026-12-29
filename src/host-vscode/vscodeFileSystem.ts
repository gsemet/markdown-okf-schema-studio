/**
 * The VS Code host's file port. It is apart from the rest of the adapter so that it loads without
 * the renderer: the integration test of the reads imports it in the extension host.
 */

import * as vscode from "vscode";

import { isFileNotFound, type FileKind, type FileSystem } from "../host-api/fileSystem";
import { createNodeFileSystem } from "../node-services/nodeFileSystem";

function kindOf(type: vscode.FileType): FileKind {
  if (type & vscode.FileType.Directory) return "directory";
  return type & vscode.FileType.File ? "file" : "other";
}

/** A folder of the window that only a file system provider of VS Code can serve. */
function virtualWorkspace(): boolean {
  return (vscode.workspace.workspaceFolders ?? []).some((folder) => folder.uri.scheme !== "file");
}

/**
 * A read by Node, with `workspace.fs` for what Node cannot read. "Not found" is final, unless the
 * window has a virtual folder (or `askAnyway` says so): asking twice for each missing file would
 * lose what reading through Node gains. When both fail, a missing file stays "not found" and any
 * other failure does not.
 */
async function nodeFirst<T>(
  fromNode: () => Promise<T>,
  fromVscode: () => Promise<T>,
  askAnyway: () => Promise<boolean> = async () => false,
): Promise<T> {
  try {
    return await fromNode();
  } catch (nodeError) {
    if (isFileNotFound(nodeError) && !virtualWorkspace() && !await askAnyway()) throw nodeError;
    try {
      return await fromVscode();
    } catch (vscodeError) {
      throw isFileNotFound(nodeError) ? vscodeError : nodeError;
    }
  }
}

/**
 * Files read by Node: the extension host runs on the machine of the files, and a read through
 * `workspace.fs` is one request to the window each. `workspace.fs`, which honours VS Code's file
 * system providers, reads what Node cannot, and writes and deletes. `realpath` has no VS Code API,
 * so it is Node's; so is a replacing `rename` (see it).
 */
export function createVscodeFileSystem(): FileSystem {
  const node = createNodeFileSystem();
  return {
    get homeFolder() {
      return node.homeFolder;
    },
    get caseInsensitivePaths() {
      return node.caseInsensitivePaths;
    },
    stat: (path) => nodeFirst(
      () => node.stat(path),
      async () => {
        const stat = await vscode.workspace.fs.stat(vscode.Uri.file(path));
        return { kind: kindOf(stat.type), size: stat.size, mtimeMs: stat.mtime };
      },
      // Node follows a link, so a broken one is "not found"; `workspace.fs` gives the link itself.
      () => node.isSymbolicLink(path).catch(() => false),
    ),
    readFile: (path) => nodeFirst(
      () => node.readFile(path),
      async () => vscode.workspace.fs.readFile(vscode.Uri.file(path)),
    ),
    // `workspace.fs` has no ranged read; the extension host runs on the machine of the files, so the
    // prefix is read by Node, which opens the file and reads only the range. A path Node cannot open
    // (a virtual file system) is read whole through `workspace.fs` and cut to `maxBytes`.
    async readFilePrefix(path, maxBytes) {
      try {
        return await node.readFilePrefix(path, maxBytes);
      } catch (nodeError) {
        try {
          const whole = await vscode.workspace.fs.readFile(vscode.Uri.file(path));
          return whole.subarray(0, maxBytes);
        } catch {
          throw nodeError;
        }
      }
    },
    async writeFile(path, data) {
      await vscode.workspace.fs.writeFile(vscode.Uri.file(path), data);
    },
    readDirectory: (path) => nodeFirst(
      async () => {
        const entries = await node.readDirectory(path);
        // macOS can store a name decomposed; `workspace.fs` gives it composed, and so does this.
        if (process.platform !== "darwin") return entries;
        return entries.map(([name, kind]): [string, FileKind] => [name.normalize("NFC"), kind]);
      },
      async () => {
        const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(path));
        return entries.map(([name, type]): [string, FileKind] => [name, kindOf(type)]);
      },
    ),
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
    /**
     * A replacing rename goes through Node: VS Code's `workspace.fs.rename` with `overwrite` deletes
     * the target first and renames after, so a reader (a watcher, another process) could find the
     * file missing. Node's `fs.rename` replaces the target in one step, which the write through a
     * temporary file relies on. A rename that must not replace keeps going through VS Code.
     */
    async rename(from, to, options) {
      if (options?.overwrite === true) {
        await node.rename(from, to, { overwrite: true });
        return;
      }
      await vscode.workspace.fs.rename(vscode.Uri.file(from), vscode.Uri.file(to), { overwrite: false });
    },
    async delete(path) {
      await vscode.workspace.fs.delete(vscode.Uri.file(path), { recursive: false, useTrash: false });
    },
    isSymbolicLink: (path) => node.isSymbolicLink(path),
    realpath: (path) => node.realpath(path),
  };
}
