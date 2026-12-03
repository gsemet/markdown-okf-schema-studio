import { spawn } from "node:child_process";
import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyTextEdits, sourceLines } from "#studio/core/edits/textEdit";
import { minimalReplacement } from "#studio/core/mapping/textDiff";
import { RevisionCounter } from "#studio/core/protocol/revision";
import { EventSource } from "#studio/host-api/events";

export function within(root, candidate) {
  const tail = relative(root, candidate);
  return tail !== ".." && !tail.startsWith(`..${sep}`) && !isAbsolute(tail);
}

export async function checkedPath(root, candidate, allowMissing = false) {
  const file = resolve(candidate);
  if (!within(root, file)) throw new Error("The path is outside the canvas directory.");
  try {
    const info = await lstat(file);
    if ((await realpath(file)) !== file || info.isSymbolicLink() || (info.isFile() && info.nlink > 1)) {
      throw new Error("Redirected or multiply linked files are not supported.");
    }
    return file;
  } catch (error) {
    if (!allowMissing || error.code !== "ENOENT") throw error;
    await checkedPath(root, dirname(file));
    return file;
  }
}

// Hold the same Windows handle from comparison through write so an external save cannot
// slip between the two. This does not make an in-place write crash-atomic.
const saveCommand = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try {
  $payload = [Console]::In.ReadToEnd() | ConvertFrom-Json
  $next = [Convert]::FromBase64String($payload.next)
  $mode = [System.IO.FileMode]::CreateNew
  if ($payload.exists) { $mode = [System.IO.FileMode]::Open }
  $stream = $null
  for ($attempt = 0; $null -eq $stream; $attempt++) {
    try {
      $stream = [System.IO.File]::Open($payload.path, $mode, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
    } catch {
      $cause = $_.Exception
      while ($null -ne $cause.InnerException) { $cause = $cause.InnerException }
      $code = $cause.HResult -band 65535
      if (($code -ne 32 -and $code -ne 33) -or $attempt -ge 40) { throw }
      Start-Sleep -Milliseconds 25
    }
  }
  try {
    if ($stream.Length -gt 2097152) { throw 'The file is too large.' }
    $current = New-Object byte[] ([int]$stream.Length)
    $offset = 0
    while ($offset -lt $current.Length) {
      $read = $stream.Read($current, $offset, $current.Length - $offset)
      if ($read -eq 0) { throw 'The file could not be read completely.' }
      $offset += $read
    }
    if ($payload.exists -and [Convert]::ToBase64String($current) -ne $payload.expected) {
      throw 'The file was changed externally. Your edit was not saved; keep its text and retry on the refreshed document.'
    }
    try {
      $stream.Position = 0
      $stream.Write($next, 0, $next.Length)
      $stream.SetLength($next.Length)
      $stream.Flush($true)
    } catch {
      $failure = $_.Exception.Message
      try {
        $stream.Position = 0
        $stream.Write($current, 0, $current.Length)
        $stream.SetLength($current.Length)
        $stream.Flush($true)
      } catch { throw ('Save and recovery failed: ' + $failure + '; ' + $_.Exception.Message) }
      throw $failure
    }
  } finally { $stream.Dispose() }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
`;

export function writeIfUnchanged(path, expected, next) {
  if (next.length > 2 * 1024 * 1024) return Promise.reject(new Error("The file is too large."));
  return new Promise((accept, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", saveCommand], {
      windowsHide: true, stdio: ["pipe", "ignore", "pipe"],
    });
    let error = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { error += chunk; });
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", (code) => code === 0 ? accept() : reject(new Error(error.trim() || `Save failed (${code}).`)));
    child.stdin.end(JSON.stringify({
      path, exists: expected !== undefined, expected: expected?.toString("base64"), next: next.toString("base64"),
    }));
  });
}

const decode = (bytes) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
const limit = 512 * 1024;

export function createDiskDocument(root, path, initialBytes) {
  const revisions = new RevisionCounter();
  const changed = new EventSource();
  const id = pathToFileURL(path).href;
  let bytes = initialBytes;
  let text = decode(bytes);
  let applying = false;
  let queue = Promise.resolve();
  const enqueue = (operation) => {
    const next = queue.then(operation, operation);
    queue = next;
    return next;
  };
  const document = {
    id, path, isDirty: false,
    get revision() { return revisions.current(id); },
    get eol() { return text.includes("\r\n") ? "\r\n" : "\n"; },
    get lineCount() { return sourceLines(text).count; },
    getText: () => text,
    lineText: (index) => sourceLines(text).text(index),
  };
  async function bytesAt() {
    await checkedPath(root, path);
    const info = await lstat(path);
    if (!info.isFile() || info.size > limit) throw new Error("The Markdown source must be a regular file of at most 512 KiB.");
    return readFile(path);
  }
  function commit(next, edits, own) {
    const before = text;
    text = decode(next);
    bytes = next;
    revisions.advance(id);
    applying = own;
    const lineAt = (offset) => (before.slice(0, offset).match(/\r\n|\r|\n/gu) ?? []).length;
    try {
      changed.fire({
        document,
        changes: [...edits].sort((a, b) => b.start - a.start).map((edit) => ({
          start: edit.start, length: edit.end - edit.start, text: edit.text,
          startLine: lineAt(edit.start), endLine: lineAt(edit.end),
        })),
      });
    } finally { applying = false; }
  }
  return {
    document,
    idOf: (path) => pathToFileURL(path).href,
    pathOf: fileURLToPath,
    get: (candidate) => candidate === id ? document : undefined,
    async open(candidate) {
      if (candidate !== id) throw new Error("Only the installed canvas demo document can be opened.");
      return document;
    },
    isApplying: (candidate) => candidate === id && applying,
    onDidChange: changed.event,
    refresh: (file) => file === path && enqueue(async () => {
      const next = await bytesAt();
      if (!bytes.equals(next)) commit(next, [minimalReplacement(text, decode(next))], false);
    }),
    applyEdits(doc, edits) {
      const revision = doc.revision;
      return enqueue(async () => {
        if (doc !== document || revision !== doc.revision) throw new Error("The document changed before applying the edit.");
        const next = Buffer.from(applyTextEdits(text, edits), "utf8");
        if (next.length > limit) throw new Error("The Markdown source is too large.");
        await checkedPath(root, path);
        await writeIfUnchanged(path, bytes, next);
        commit(next, edits, true);
        return true;
      });
    },
    save: () => enqueue(async () => {
      if (!(await bytesAt()).equals(bytes)) throw new Error("The document changed externally before saving.");
      return true;
    }),
  };
}
