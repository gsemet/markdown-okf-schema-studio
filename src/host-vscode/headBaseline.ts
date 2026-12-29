/**
 * The text of a file at Git HEAD, read through the optional built-in Git extension ("vscode.git",
 * API version 1). There is no hard dependency and no process is spawned: when the extension, the
 * repository or the file in HEAD is missing, the answer is `undefined`. This module does not import
 * `vscode`; the caller passes the extension (a fake in tests).
 */

 const MAX_BASELINE_BYTES = 1024 * 1024;
const MAX_CACHE_ENTRIES = 64;

export interface GitRepositoryLike {
  /** The folder of the repository; without it the user name is read at each call. */
  rootUri?: { fsPath: string };
  show(ref: string, path: string): Promise<string>;
  /** Optional: older Git extensions may lack it. */
  getConfig?(key: string): Promise<string>;
  /** Optional: the value of the global Git configuration (`getConfig` reads the repository's only). */
  getGlobalConfig?(key: string): Promise<string>;
  state: {
    HEAD?: { commit?: string };
    onDidChange(listener: () => void): { dispose(): void };
  };
}

export interface GitApiLike<U> {
  getRepository(uri: U): GitRepositoryLike | null;
}

export interface GitExtensionLike<U> {
  isActive: boolean;
  activate(): PromiseLike<unknown>;
  exports: { getAPI(version: 1): GitApiLike<U> };
}

export interface HeadBaseline<U> {
  /** The file at HEAD and the commit it was read at; undefined when there is nothing to compare. */
  read(uri: U, currentLength: number): Promise<{ commit: string; text: string } | undefined>;
  /**
   * The Git `user.name` that applies to the file's repository, its own configuration first, then the
   * global one; undefined when unknown. Read once per repository, then again after
   * {@link forgetUserNames} or a state change of the repository.
   */
  userName(uri: U): Promise<string | undefined>;
  /** The next call of {@link userName} reads Git again. */
  forgetUserNames(): void;
  /**
   * Calls `listener` with the new commit id whenever the HEAD commit of the file's repository
   * changes (other state changes are ignored). Undefined when there is no repository.
   */
  watch(uri: U, listener: (commit: string | undefined) => void): { dispose(): void } | undefined;
}

/** A read of the Git user name; `failed` when one of the configurations could not be read. */
interface NameRead { name: string | undefined; failed: boolean }

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-033
export function createHeadBaseline<U extends { scheme: string; fsPath: string }>(
  getExtension: () => GitExtensionLike<U> | undefined,
): HeadBaseline<U> {
  const cache = new Map<string, string>();

  const repositoryOf = (uri: U): GitRepositoryLike | undefined => {
    try {
      const extension = getExtension();
      if (!extension || !extension.isActive) return undefined;
      return extension.exports.getAPI(1).getRepository(uri) ?? undefined;
    } catch {
      return undefined;
    }
  };

  // The user name of each repository, by its folder: the Git API gives a new object at each call.
  const names = new Map<string, { read: Promise<NameRead>; watch: { dispose(): void } }>();

  const forgetName = (root: string): void => {
    names.get(root)?.watch.dispose();
    names.delete(root);
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-016
  const readName = async (repository: GitRepositoryLike): Promise<NameRead> => {
    let failed = false;
    const read = async (value: () => Promise<string> | undefined): Promise<string | undefined> => {
      try {
        const name = await value();
        const trimmed = typeof name === "string" ? name.trim() : "";
        return trimmed === "" ? undefined : trimmed;
      } catch {
        failed = true;
        return undefined;
      }
    };
    const name = await read(() => repository.getConfig!("user.name"))
      ?? await read(() => repository.getGlobalConfig?.("user.name"));
    return { name, failed };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-016
  const nameOf = (repository: GitRepositoryLike): Promise<NameRead> => {
    const root = repository.rootUri?.fsPath;
    if (root === undefined) return readName(repository);
    let entry = names.get(root);
    if (!entry) {
      const watch = repository.state.onDidChange(() => forgetName(root));
      const kept = { read: readName(repository), watch };
      names.set(root, kept);
      // A failed read is not kept.
      void kept.read.then(({ failed }) => { if (failed && names.get(root) === kept) forgetName(root); });
      entry = kept;
    }
    return entry.read;
  };

  return {
    async read(uri, currentLength) {
      if (uri.scheme !== "file" || currentLength > MAX_BASELINE_BYTES) return undefined;
      try {
        const extension = getExtension();
        if (!extension) return undefined;
        if (!extension.isActive) await extension.activate();
        const repository = repositoryOf(uri);
        const commit = repository?.state.HEAD?.commit;
        if (!repository || !commit) return undefined;
        const key = `${commit}\0${uri.fsPath}`;
        let text = cache.get(key);
        if (text === undefined) {
          text = await repository.show("HEAD", uri.fsPath);
          if (typeof text !== "string" || text.length > MAX_BASELINE_BYTES) return undefined;
          if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value as string);
          cache.set(key, text);
        }
        return { commit, text };
      } catch {
        // The file is not in HEAD (untracked) or Git failed: show nothing.
        return undefined;
      }
    },
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-016
    async userName(uri) {
      if (uri.scheme !== "file") return undefined;
      try {
        const extension = getExtension();
        if (!extension) return undefined;
        if (!extension.isActive) await extension.activate();
        const repository = repositoryOf(uri);
        if (!repository || typeof repository.getConfig !== "function") return undefined;
        return (await nameOf(repository)).name;
      } catch {
        return undefined;
      }
    },
    forgetUserNames() {
      for (const root of [...names.keys()]) forgetName(root);
    },
    watch(uri, listener) {
      const repository = repositoryOf(uri);
      if (!repository) return undefined;
      let last = repository.state.HEAD?.commit;
      return repository.state.onDidChange(() => {
        const commit = repository.state.HEAD?.commit;
        if (commit === last) return;
        last = commit;
        listener(commit);
      });
    },
  };
}
