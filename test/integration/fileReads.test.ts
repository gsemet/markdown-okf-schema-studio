/**
 * CR-742, in a real VS Code window: the host's file port, which reads through Node, answers as
 * `workspace.fs` does: kind, size, content and "not found", on files, directories and links.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";

import { isFileNotFound } from "../../src/host-api/fileSystem";
import { createVscodeHost } from "../../src/host-vscode/vscodeHost";

type Answer = { value: unknown } | { notFound: true } | { failed: true };

async function answer(read: () => Promise<unknown>): Promise<Answer> {
  try {
    return { value: await read() };
  } catch (error) {
    return isFileNotFound(error) ? { notFound: true } : { failed: true };
  }
}

const kindOf = (type: vscode.FileType): string =>
  type & vscode.FileType.Directory ? "directory" : type & vscode.FileType.File ? "file" : "other";
const byName = (entries: Array<readonly [string, string]>): Array<readonly [string, string]> =>
  [...entries].sort(([left], [right]) => left.localeCompare(right));

/** Creates the link, or says that the system refuses it (Windows without Developer Mode). */
function link(target: string, at: string, type: "file" | "dir"): boolean {
  try {
    fs.symlinkSync(target, at, type);
    return true;
  } catch (error) {
    console.log(`FILE READS: skipped ${path.basename(at)}, the system refuses the link: ${String(error)}`);
    return false;
  }
}

export async function run(): Promise<void> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-file-reads-"));
  const port = createVscodeHost();
  try {
    const file = path.join(directory, "file.md");
    fs.writeFileSync(file, "# Hello\n", "utf8");
    const folder = path.join(directory, "folder");
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, "é.md"), "x", "utf8");
    const targets = [file, folder, path.join(directory, "missing.md")];
    for (const [name, target, type] of [
      ["link-to-file", file, "file"],
      ["link-to-folder", folder, "dir"],
      ["broken-link", path.join(directory, "nowhere"), "file"],
    ] as const) {
      const at = path.join(directory, name);
      if (link(target, at, type)) targets.push(at);
    }
    const differences: string[] = [];
    const compare = async (label: string, read: () => Promise<unknown>, reference: () => Promise<unknown>): Promise<void> => {
      const [ours, theirs] = [await answer(read), await answer(reference)];
      try {
        assert.deepStrictEqual(ours, theirs);
      } catch {
        differences.push(`${label}: port ${JSON.stringify(ours)}, workspace.fs ${JSON.stringify(theirs)}`);
      }
    };
    for (const target of [directory, ...targets]) {
      const uri = vscode.Uri.file(target);
      const name = path.relative(directory, target) || ".";
      await compare(`stat ${name}`, async () => {
        const stat = await port.files.stat(target);
        // The size of a directory or of a link itself is not the same figure in both APIs.
        return { kind: stat.kind, size: stat.kind === "file" ? stat.size : undefined };
      }, async () => {
        const stat = await vscode.workspace.fs.stat(uri);
        return { kind: kindOf(stat.type), size: kindOf(stat.type) === "file" ? stat.size : undefined };
      });
      await compare(`readFile ${name}`, async () => Buffer.from(await port.files.readFile(target)).toString("base64"),
        async () => Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("base64"));
      await compare(`readDirectory ${name}`, async () => byName(await port.files.readDirectory(target)),
        async () => byName((await vscode.workspace.fs.readDirectory(uri)).map(([entry, type]) => [entry, kindOf(type)] as const)));
    }
    assert.deepEqual(differences, [], differences.join("\n"));
  } finally {
    port.previewRenderer?.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
