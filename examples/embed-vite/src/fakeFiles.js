// The application's files: a fixed tree of fixtures in memory, each answer delayed, and a record of
// every call that the proof reads (window.__sample). The Studio only ever reads: it has no write.
const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob("../fixtures/**/*.{md,json,svg}", { query: "?raw", import: "default", eager: true }))
    .map(([file, text]) => [file.slice("../fixtures/".length), text]),
);
/** Files the application holds that are not text: `read` rejects for them, and they have no address. */
const BINARY = ["data/blob.bin"];

const ALL = [...Object.keys(TEXTS), ...BINARY].sort();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The entries of a folder of the tree. */
function entriesOf(dir) {
  const prefix = dir === "" ? "" : `${dir}/`;
  const seen = new Map();
  for (const file of ALL) {
    if (!file.startsWith(prefix)) continue;
    const rest = file.slice(prefix.length);
    const slash = rest.indexOf("/");
    seen.set(slash < 0 ? rest : rest.slice(0, slash), slash < 0 ? "file" : "directory");
  }
  return [...seen].map(([name, type]) => ({ name, type }));
}

/** A glob (`*`, `**`, `?`) as a regular expression over a whole path. */
function globToRegExp(pattern) {
  const source = pattern.replace(/[.+^${}()|[\]\\]/gu, "\\$&").replace(/\*\*\/?/gu, "\u0000").replace(/\*/gu, "[^/]*").replace(/\?/gu, "[^/]").replaceAll("\u0000", "(?:.*/)?");
  return new RegExp(`^${source}$`, "u");
}

/**
 * The `files` object of `createStudio`. `settings` is read at every call, so the test changes the
 * delay, the origin of the http fixtures and the expired ones while the Studio runs.
 *
 * @param {{ delay: number, assets: string | undefined, httpFiles: string[], expired: string[] }} settings
 * @param {Array<{ method: string, path: string }>} calls
 */
export function createFakeFiles(settings, calls) {
  const expiredServed = new Set();
  return {
    async read(path) {
      calls.push({ method: "read", path });
      await sleep(settings.delay);
      if (BINARY.includes(path)) throw new Error(`${path} is not a text file`);
      return Object.hasOwn(TEXTS, path) ? TEXTS[path] : null;
    },
    async list(dir) {
      calls.push({ method: "list", path: dir });
      await sleep(settings.delay);
      return entriesOf(dir);
    },
    async url(path) {
      calls.push({ method: "url", path });
      await sleep(settings.delay);
      if (!ALL.includes(path)) return null;
      if (settings.assets && settings.httpFiles.includes(path)) return `${settings.assets}/${path}`;
      if (settings.assets && settings.expired.includes(path)) {
        // The first address the Studio gets answers with an error, the next one is fresh.
        if (!expiredServed.has(path)) {
          expiredServed.add(path);
          return `${settings.assets}/expired/${path}`;
        }
        return `${settings.assets}/${path}`;
      }
      if (path.endsWith(".svg")) return `data:image/svg+xml;base64,${btoa(TEXTS[path])}`;
      return null;
    },
    async find(pattern, limit) {
      calls.push({ method: "find", path: pattern });
      await sleep(settings.delay);
      const matcher = globToRegExp(pattern);
      return ALL.filter((file) => matcher.test(file)).slice(0, limit);
    },
  };
}

export const DOCUMENTS = Object.keys(TEXTS).filter((file) => file.endsWith(".md")).sort();
export const textOf = (path) => TEXTS[path];
