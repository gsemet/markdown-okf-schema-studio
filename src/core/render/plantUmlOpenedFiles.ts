/**
 * The files the names of a diagram sent to the PlantUML JAR open, for the second reading of the
 * file-read check (`plantUmlStrictReads.ts`): a name is followed one folder at a time, links included,
 * as the operating system follows it.
 *
 * This module must not import `vscode`.
 */
import * as path from "../path/hostPath";
import { literalReference, type PlantUmlReadJudge, URL_SCHEME } from "./plantUmlReadJudge";

const MAX_PARENT_STEPS = 64;

/** A refusal, or the file a name opens with its text; nothing when no file is read. */
export interface PlantUmlFileFound {
  readonly refusal?: string;
  readonly path?: string;
  readonly source: string;
}

export class PlantUmlOpenedFiles {
  private readonly realFolders = new Map<string, string>();
  private readonly found = new Map<string, PlantUmlFileFound>();

  public constructor(private readonly judge: PlantUmlReadJudge) {}

  /** The file a name opens from `base`, asked once: many lines may name the same file. */
  public async fileOf(base: string, name: string, shown: string, text: boolean): Promise<PlantUmlFileFound> {
    const key = `${String(text)}\0${base}\0${name}\0${shown}`;
    let found = this.found.get(key);
    if (!found) {
      found = await this.resolvedFile(base, name, shown, text);
      this.found.set(key, found);
    }
    return found;
  }

  private async resolvedFile(base: string, name: string, shown: string, text: boolean): Promise<PlantUmlFileFound> {
    let current = base;
    let rest = name;
    if (path.isAbsolute(name)) {
      current = path.parse(name).root;
      rest = name.slice(current.length);
    }
    let parents = 0;
    for (const segment of rest.split("/")) {
      if (segment === "..") {
        parents += 1;
        if (parents > MAX_PARENT_STEPS) {
          return { refusal: this.judge.unchecked(shown), source: "" };
        }
        current = path.dirname(await this.realPath(current));
      } else if (segment && segment !== ".") {
        // Not `path.join`, which reads the whole path again for every segment.
        current = current.endsWith(path.sep) ? `${current}${segment}` : `${current}${path.sep}${segment}`;
      }
    }
    const relative = await this.insideOf(current);
    if (relative === undefined) {
      return { refusal: this.judge.outside(shown), source: "" };
    }
    if (!relative) {
      return { source: "" };
    }
    if (/%[\da-f]{2}/iu.test(relative)) {
      return { refusal: await this.encodedRefusal(current, shown), source: "" };
    }
    const reference = literalReference(relative);
    const read = await this.judge.readOf(URL_SCHEME.test(reference) ? `./${reference}` : reference, this.judge.root, text);
    return read.ok
      ? { path: read.path, source: read.source }
      : { refusal: this.judge.refusalOf(read.refusal, shown), source: "" };
  }

  private async encodedRefusal(file: string, shown: string): Promise<string | undefined> {
    try {
      const real = await this.judge.files.realpath(file);
      return await this.insideOf(real) === undefined ? this.judge.outside(shown) : this.judge.unchecked(shown);
    } catch {
      return undefined;
    }
  }

  private async realPath(folder: string): Promise<string> {
    const known = this.realFolders.get(folder);
    if (known !== undefined) {
      return known;
    }
    let real = folder;
    try {
      real = await this.judge.files.realpath(folder);
    } catch {
      // A folder that is not there stands as written.
    }
    this.realFolders.set(folder, real);
    return real;
  }

  /** The path below the workspace folder, with `/` separators; undefined outside it. */
  private async insideOf(file: string): Promise<string | undefined> {
    // Asked only now: a diagram that reads no file waits for no file system call.
    for (const root of [this.judge.root, await this.realPath(this.judge.root)]) {
      const relative = path.relative(root, file);
      if (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
        return relative.split(path.sep).join("/");
      }
    }
    return undefined;
  }
}
