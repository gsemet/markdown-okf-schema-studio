/**
 * The file watch of one preview: the folders of the files its render reads, never a whole tree.
 * Host-neutral: it works on the shared watchers of the manager (`Watcher` port).
 */

import * as path from "../core/path/hostPath";

import type { Disposable } from "../host-api/events";
import type { PreviewManager } from "./previewManager";
import type { PreviewSession } from "./previewSession";

/** The pattern of the watch of one folder: its direct children only, never a subfolder. */
const DEPENDENCY_WATCH_PATTERN = "*";

/** A path as a set member: separators normalised, the drive letter of a Windows path in lower case. */
function pathKey(filePath: string): string {
  return filePath.replace(/\\/gu, "/").replace(/^[A-Za-z]:/u, (drive) => drive.toLowerCase());
}

// @implements_req SwRS-MDOKFSTUDIO-LIFE-218
// @implements_req SwRS-MDOKFSTUDIO-LIFE-044
/**
 * What a preview's render depends on, watched one folder at a time (a non-recursive pattern per
 * folder, shared between previews by the manager's shared watchers): the shown document, the files
 * of the last good render (includes, toctree entries, diagram and chart files, the candidate of a
 * missing diagram or chart file), the linked targets of the frontmatter and the PlantUML includes.
 * An event of a file in a watched folder that is none of these is dropped before any file system call.
 * {@link sync} rebuilds the set; a host without file watching (`capabilities.watch` false) watches nothing.
 */
export class DependencyWatch implements Disposable {
  private readonly holds = new Map<string, Disposable>();
  private readonly canonicals = new Map<string, string>();
  private keys = new Set<string>();
  private disposed = false;

  public constructor(
    private readonly manager: PreviewManager,
    private readonly session: PreviewSession,
  ) {}

  /** The folders watched now. */
  public get folders(): readonly string[] {
    return [...this.holds.keys()];
  }

  /** True when `filePath` is a file the render depends on (no file system call). */
  public watches(filePath: string): boolean {
    return this.keys.has(pathKey(filePath));
  }

  /** Watches the folders of what the preview depends on now, and stops watching the others. */
  public sync(): void {
    const { manager, session } = this;
    if (this.disposed || session.disposed || !manager.host.capabilities.watch) {
      return;
    }
    const files = new Set<string>([manager.activePathOf(session)]);
    const dependencies = session.queue.lastGoodDependencies();
    for (const dependency of dependencies) {
      files.add(dependency);
    }
    for (const [target, watcher] of session.frontmatter.linkedTargetWatchers ?? []) {
      files.add(target);
      files.add(watcher.canonical);
    }
    const folders = new Set<string>();
    const keys = new Set<string>();
    const canonicals = new Map<string, string>();
    for (const file of files) {
      keys.add(pathKey(file));
      folders.add(path.dirname(file));
    }
    for (const file of [manager.activePathOf(session), ...dependencies]) {
      // Resolved once per file, not once per sync: a file that stays in the set keeps its answer.
      const canonical = this.canonicals.get(file) ?? manager.canonicalPath(file);
      canonicals.set(file, canonical);
      keys.add(pathKey(canonical));
    }
    for (const include of session.plantUml.includeWatch) {
      keys.add(pathKey(include));
      folders.add(path.dirname(include));
    }
    this.keys = keys;
    this.canonicals.clear();
    for (const [file, canonical] of canonicals) this.canonicals.set(file, canonical);
    for (const [folder, hold] of this.holds) {
      if (!folders.has(folder)) {
        hold.dispose();
        this.holds.delete(folder);
      }
    }
    for (const folder of folders) {
      if (!this.holds.has(folder)) {
        this.holds.set(folder, this.watchFolder(folder));
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const hold of this.holds.values()) hold.dispose();
    this.holds.clear();
    this.keys = new Set();
    this.canonicals.clear();
  }

  private watchFolder(folder: string): Disposable {
    const { manager, session } = this;
    // An event of a file nothing depends on stops here: no refresh and no canonical path.
    return manager.sharedWatchers.acquire(folder, DEPENDENCY_WATCH_PATTERN, {
      onDidChange: (changedPath) => {
        if (this.watches(changedPath)) manager.events.refreshReferencedPath(session, changedPath);
      },
      onDidCreate: (createdPath) => {
        if (!this.watches(createdPath)) return;
        manager.events.refreshReferencedPath(session, createdPath);
        if (session.status === "missing-source") {
          manager.events.recoverMissingSource(session);
        }
      },
      onDidDelete: (deletedPath) => {
        if (!this.watches(deletedPath)) return;
        if (manager.canonicalPath(deletedPath) === manager.canonicalPath(manager.activePathOf(session))) {
          manager.rendering.setMissingSource(session, "The active Markdown source was deleted.");
        } else {
          manager.events.refreshReferencedPath(session, deletedPath);
        }
      },
    });
  }
}
