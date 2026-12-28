/**
 * Import boundaries of `src/` (dependency-cruiser), run by `just check-boundaries` through
 * `scripts/check-boundaries.mjs`, which transpiles `src/` first (TypeScript 7 has no compiler API
 * for dependency-cruiser to read `.ts` files with). The layers and why they exist are described in
 * CONTRIBUTING.md ("Architecture").
 *
 * Layers (a folder of `src/` each):
 *   core           host-neutral logic: parse, render, sanitize, source mapping, edit operations,
 *                  protocol, settings normalization, page assets built in Node. No vscode, no DOM,
 *                  no Node built-ins (except the debt listed in NODE_DEBT).
 *   host-api       the port interfaces (and capabilities) every host implements; speaks core types.
 *   page           the preview page (browser bundle): runtime, features, page modules.
 *   node-services  Node implementations of ports and Node-only services (files, processes,
 *                  Sphinx build, watchers).
 *   session        the host-neutral controllers: PreviewManager, PreviewSession, feature
 *                  controllers. Ports only (no node-services, no exception).
 *   host-memory    an in-memory host (documents and files) for tests and future headless hosts.
 *   host-vscode    the VS Code host: activation, adapters of the ports, test hooks. With
 *                  `src/extension.ts`, the only code that may import `vscode`.
 *   host-web       the web host: a studio in a web page (an embeddable surface). Core, host-api,
 *                  session, host-memory and the DOM; never vscode, a Node built-in, node-services
 *                  or the page sources (it loads the page as built assets). No other layer imports it.
 *
 * Exceptions are listed below, each with its reason and where it goes away. Never add one to make
 * a new import pass: move the code, or put the access behind a port.
 */

/**
 * Core files that still import Node built-ins, with the only built-ins each may use, why, and the
 * plan that removes the exception. Synchronous file access and process spawning that predate the
 * ports (see the "Leaks" table of the multi-host analysis). They work in every Node host (VS Code,
 * a future headless host) but block a browser build of the core. Path arithmetic goes through
 * `src/core/path/hostPath.ts`, the only module of core and session importing `node:path`: a browser
 * build aliases it to a path shim.
 *
 * Removal plans:
 *   PORT_FOLLOW_UP  a follow-up change moves the access behind the `FileSystem` / `ProcessRunner`
 *                   port (async, so it changes timing and is out of a pure move step).
 *   PATH_SHIM       the single hostPath module: a browser build aliases node:path there.
 */
const PORT_FOLLOW_UP = "follow-up change: move the access behind the FileSystem / ProcessRunner port";
const PATH_SHIM = "kept: a browser build aliases node:path to a path shim (win32 and posix included) in this one module";
const NODE_DEBT = {
  "src/core/path/hostPath.ts": {
    builtins: ["path"], reason: "the one module that re-exports node:path to core and session", removal: PATH_SHIM },
};

const { builtinModules } = require("node:module");

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
// The check cruises the transpiled copy of src/ (.js files at the same paths): match both.
const exactly = (files) => files.map((file) => `^${escape(file.replace(/\.ts$/u, ""))}\\.(ts|js)$`);
const builtins = (names) => `^(node:)?(${names.join("|")})$`;
const DOM_ONLY_PACKAGES = "(^|/node_modules/)(mermaid|@mermaid-js/[^/]+|@plantuml/core)(/|$)";
const HOSTS = "^src/(host-vscode|host-memory|host-web)/|^src/extension\\.(ts|js)$";

/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    // ----- vscode -----
    {
      name: "vscode-only-in-host-vscode",
      comment: "Only the VS Code host (src/host-vscode, src/extension.ts) may import vscode.",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/(host-vscode/|extension\\.(ts|js)$)" },
      // The editor provides vscode at run time; dependency-cruiser resolves it to @types/vscode.
      to: { path: "^vscode$|(^|/)node_modules/@types/vscode/" },
    },
    // ----- core -----
    {
      name: "core-is-the-bottom-layer",
      comment: "core imports only core (and npm packages): no ports, controllers, hosts or page.",
      severity: "error",
      from: { path: "^src/core/" },
      to: { path: "^src/", pathNot: "^src/core/" },
    },
    {
      name: "core-no-dom-packages",
      comment: "core runs in Node and in the page: no DOM-only package (Mermaid, PlantUML engine).",
      severity: "error",
      from: { path: "^src/core/" },
      to: { path: DOM_ONLY_PACKAGES },
    },
    {
      name: "core-no-node-builtins",
      comment: "core uses no Node built-in; file and process access go through host-api ports.",
      severity: "error",
      from: { path: "^src/core/", pathNot: exactly(Object.keys(NODE_DEBT)) },
      to: { dependencyTypes: ["core"] },
    },
    ...Object.entries(NODE_DEBT).map(([file, debt]) => ({
      name: "core-node-debt-is-bounded",
      comment:
        `${file} may keep only the built-ins it uses today (${debt.builtins.join(", ")}): ` +
        `${debt.reason}. Removal: ${debt.removal}.`,
      severity: "error",
      from: { path: exactly([file]) },
      to: { dependencyTypes: ["core"], pathNot: builtins(debt.builtins) },
    })),
    {
      name: "protocol-is-host-neutral",
      comment: "The message protocol is shared by the page and every host: core only, no npm, no Node.",
      severity: "error",
      from: { path: "^src/core/protocol/" },
      to: { pathNot: "^src/core/" },
    },
    // ----- host-api -----
    {
      name: "host-api-is-interfaces",
      comment: "Ports speak core types only: no vscode, Node, npm, controllers or implementations.",
      severity: "error",
      from: { path: "^src/host-api/" },
      to: { pathNot: "^src/(host-api|core)/" },
    },
    // ----- page -----
    {
      name: "page-not-to-host",
      comment: "The page is a browser bundle: it talks to its host through HostTransport only.",
      severity: "error",
      from: { path: "^src/page/" },
      to: { path: `^src/(host-api|session|node-services)/|${HOSTS}` },
    },
    {
      name: "page-no-node-builtins",
      comment: "The page runs in a webview: no Node built-in, directly or through the core it imports.",
      severity: "error",
      from: { path: "^src/page/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "page-reaches-no-node-builtins",
      comment: "The core modules the page bundles must not reach a Node built-in either.",
      severity: "error",
      from: { path: "^src/page/" },
      to: { path: builtins(builtinModules.map(escape)), reachable: true },
    },
    // ----- node-services -----
    {
      name: "node-services-below-session",
      comment: "Node services implement ports: no controllers, page or hosts.",
      severity: "error",
      from: { path: "^src/node-services/" },
      to: { path: `^src/(session|page)/|${HOSTS}` },
    },
    // ----- session -----
    {
      name: "session-not-to-page-or-hosts",
      comment: "Controllers are host-neutral: no page code, no host (hosts create the session layer).",
      severity: "error",
      from: { path: "^src/session/" },
      to: { path: `^src/page/|${HOSTS}` },
    },
    {
      name: "session-no-node-builtins",
      comment: "The session layer reaches the disk through ports and paths through src/core/path/hostPath.ts: no Node built-in.",
      severity: "error",
      from: { path: "^src/session/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "session-not-to-node-services",
      comment: "The session layer uses node-services only through ports: no exception.",
      severity: "error",
      from: { path: "^src/session/" },
      to: { path: "^src/node-services/" },
    },
    // ----- host-memory -----
    {
      name: "host-memory-is-a-thin-host",
      comment: "The in-memory host implements ports on core types only (it must run anywhere).",
      severity: "error",
      from: { path: "^src/host-memory/" },
      to: { pathNot: "^src/(host-memory|host-api|core)/" },
    },
    // ----- hosts -----
    {
      name: "host-vscode-not-to-page-or-other-hosts",
      comment: "The VS Code host loads the page as a built bundle, never its sources, nor another host.",
      severity: "error",
      from: { path: "^src/(host-vscode/|extension\\.(ts|js)$)" },
      to: { path: "^src/(page|host-memory|host-web)/" },
    },
    // ----- host-web -----
    {
      name: "host-web-layers",
      comment:
        "The web host builds on core, host-api, session and host-memory: no VS Code host, no page sources " +
        "(it loads the page as built assets), no node-services.",
      severity: "error",
      from: { path: "^src/host-web/" },
      to: { path: "^src/(page|node-services|host-vscode|extension\\.(ts|js)$)" },
    },
    {
      name: "host-web-no-node-builtins",
      comment: "The web host runs in a browser: no Node built-in (the DOM is allowed).",
      severity: "error",
      from: { path: "^src/host-web/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "host-web-is-a-leaf",
      comment: "No other layer imports the web host: it is an entry point, built into its own bundle.",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/host-web/" },
      to: { path: "^src/host-web/" },
    },
    // ----- hygiene -----
    {
      name: "not-to-unresolvable",
      comment:
        "Every import resolves (vscode is provided by the editor at run time; a .woff2 font file is not TypeScript, esbuild inlines it, see src/page/modules/woff2.d.ts; " +
        "@studio/embed-page-assets is the page assets of the build, an alias the bundle step of the web host resolves, declared in src/host-web/embedAssets.d.ts and imported by src/host-web/index.ts alone).",
      severity: "error",
      from: { path: "^src/" },
      to: { couldNotResolve: true, pathNot: ["^vscode$", "[.]woff2$", "^@studio/embed-page-assets$"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    enhancedResolveOptions: {
      conditionNames: ["import", "require", "node", "default"],
      exportsFields: ["exports"],
      mainFields: ["module", "main", "types"],
    },
  },
};
