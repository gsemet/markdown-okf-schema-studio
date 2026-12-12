/**
 * Network use of the code the extension ships outside the preview page: the host bundles and the
 * Python files of the package. Pure text checks, run on the files of a rebuild by
 * `builtPackage.test.ts` and on counter-case texts by `networkScan.test.ts`.
 */

/**
 * The modules a host bundle may require. None opens a network connection. `node:child_process` stays
 * on the list for one reason: its only use is the opt-in external PlantUML, which SECURITY.md describes.
 * The bare names (`path`, `fs`, ...) and the `node:` prefixed ones are the same modules.
 */
export const ALLOWED_MODULES: readonly string[] = [
  "vscode",
  "path", "node:path",
  "fs", "node:fs",
  "fs/promises", "node:fs/promises",
  "crypto", "node:crypto",
  "child_process", "node:child_process",
  "worker_threads", "node:worker_threads",
  "util", "node:util",
  "os", "node:os",
  "process", "node:process",
  "url", "node:url",
  "buffer", "node:buffer",
];

/** The runtime modules of the JSON schema validator, which the bundle step inlines or requires by name. */
const ALLOWED_PREFIXES: readonly string[] = ["ajv/dist/runtime/", "ajv-formats/dist/formats", "./lazy/"];

/** Node.js modules and packages that talk to a network: never allowed, with or without `node:`. */
export const NETWORK_MODULES: readonly string[] = [
  "http", "https", "http2", "net", "tls", "dgram", "dns", "undici",
];

/** Python modules that talk to a network. A name covers its submodules (`http` covers `http.client`). */
export const PYTHON_NETWORK_MODULES: readonly string[] = [
  "socket", "ssl", "http", "http.client", "http.server", "urllib.request", "urllib3", "requests",
  "httpx", "aiohttp", "ftplib", "smtplib", "poplib", "imaplib", "xmlrpc", "websocket", "websockets",
];

function isAllowedModule(specifier: string): boolean {
  return ALLOWED_MODULES.includes(specifier) || ALLOWED_PREFIXES.some((prefix) => specifier.startsWith(prefix));
}

/** The modules of `require("...")` and `import("...")` with a literal name that are not on the allowlist. */
export function disallowedModules(bundleText: string): string[] {
  const found = new Set<string>();
  for (const match of bundleText.matchAll(/(?<![\w$.])(?:__require|require|import)\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/gu)) {
    if (!isAllowedModule(match[1])) found.add(match[1]);
  }
  return [...found].sort();
}

/** True when the `(` at `open` closes before `limit` characters and a `{` follows: a method declaration, not a call. */
function isMethodDeclaration(text: string, open: number): boolean {
  let depth = 0;
  for (let index = open; index < Math.min(text.length, open + 400); index += 1) {
    if (text[index] === "(") depth += 1;
    if (text[index] === ")") {
      depth -= 1;
      if (depth === 0) return /^\s*\{/u.test(text.slice(index + 1, index + 20));
    }
  }
  return false;
}

/**
 * The network globals a bundle calls: `fetch(...)` as a bare call (or on `globalThis`, `self`, `window`),
 * `new WebSocket` and `new XMLHttpRequest`. A method named `fetch` of an object (`this.fetch()`,
 * `parser.fetch()`) or its declaration (`fetch() {`, as KaTeX's parser has) is not a call.
 */
export function networkGlobalCalls(bundleText: string): string[] {
  const found = new Set<string>();
  for (const match of bundleText.matchAll(/(?:(?<![\w$.])|\b(?:globalThis|self|window)\.)fetch\s*(\()/gu)) {
    if (!isMethodDeclaration(bundleText, match.index + match[0].length - 1)) found.add("fetch");
  }
  for (const match of bundleText.matchAll(/(?<![\w$.])new\s+(?:(?:globalThis|self|window)\.)?(WebSocket|XMLHttpRequest)\b/gu)) {
    found.add(match[1]);
  }
  return [...found].sort();
}

/** The network modules a Python file imports (`import x`, `import x.y`, `from x import ...`, `from x.y import ...`). */
export function pythonNetworkImports(pythonText: string): string[] {
  const found = new Set<string>();
  const imported: string[] = [];
  for (const line of pythonText.split(/\r?\n/u)) {
    const plain = /^\s*import\s+(.+?)\s*(?:#.*)?$/u.exec(line);
    if (plain !== null) {
      for (const part of plain[1].split(",")) imported.push(part.trim().split(/\s+/u)[0]);
    }
    const from = /^\s*from\s+([\w.]+)\s+import\b/u.exec(line);
    if (from !== null) imported.push(from[1]);
  }
  for (const module of imported) {
    for (const network of PYTHON_NETWORK_MODULES) {
      if (module === network || module.startsWith(`${network}.`)) found.add(module);
    }
  }
  return [...found].sort();
}

/** One line per finding, naming the file and the module or call, for the failure message. */
export function networkFindings(file: string, text: string): string[] {
  if (file.endsWith(".py")) {
    return pythonNetworkImports(text).map((module) => `${file} imports the network module ${module}`);
  }
  return [
    ...disallowedModules(text).map((module) => `${file} requires the module ${module}, which is not on the allowlist`),
    ...networkGlobalCalls(text).map((call) => `${file} calls the network API ${call}`),
  ];
}
