// A static server for the built sample, with no dependency (node:http). Two origins on 127.0.0.1:
//
//   - the application: the `vite build` output, with the Content-Security-Policy of the desktop
//     application (--no-csp serves it with none, as a web page would be) and no Access-Control-*
//     header;
//   - the assets: the fixtures, on another port (so another origin) and with no Access-Control-*
//     header either, so that images and media load across origins without CORS. An address under
//     /expired/ answers 410 once for each path, then serves the file, as a short-lived address does.
//
//     node serve.mjs [--dir dist] [--fixtures fixtures] [--port 0] [--assets-port 0] [--no-csp]
//
// Once both listen it prints one JSON line, {"app": "<origin>", "assets": "<origin>"}, and serves
// until it is stopped.
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

export const CSP = "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; font-src 'self' data:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".md": "text/markdown; charset=utf-8",
};

/** The file of `folder` that a request path names, or undefined when it leaves the folder or is no file. */
function fileOf(folder, requestPath) {
  const file = path.resolve(folder, `.${decodeURIComponent(requestPath)}`);
  if (file !== folder && !file.startsWith(folder + path.sep)) return undefined;
  return fs.existsSync(file) && fs.statSync(file).isFile() ? file : undefined;
}

function send(response, file, headers) {
  response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", ...headers });
  fs.createReadStream(file).pipe(response);
}

/**
 * Starts both servers.
 *
 * @param {{ dir: string, fixtures: string, port?: number, assetsPort?: number, csp?: boolean }} options
 * @returns {Promise<{ app: string, assets: string, close(): Promise<void> }>}
 */
export async function serve({ dir, fixtures, port = 0, assetsPort = 0, csp = true }) {
  const appFolder = path.resolve(dir);
  const fixtureFolder = path.resolve(fixtures);
  const headers = csp ? { "content-security-policy": CSP } : {};
  const app = http.createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const file = fileOf(appFolder, pathname === "/" ? "/index.html" : pathname);
    if (file) send(response, file, headers);
    else response.writeHead(404, headers).end();
  });
  const expired = new Set();
  const assets = http.createServer((request, response) => {
    let { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname.startsWith("/expired/")) {
      if (!expired.has(pathname)) {
        expired.add(pathname);
        response.writeHead(410).end();
        return;
      }
      pathname = pathname.slice("/expired".length);
    }
    const file = fileOf(fixtureFolder, pathname);
    if (file) send(response, file, {});
    else response.writeHead(404).end();
  });
  await Promise.all([[app, port], [assets, assetsPort]].map(([server, number]) => new Promise((resolve) => server.listen(number, "127.0.0.1", resolve))));
  const origin = (server) => `http://127.0.0.1:${server.address().port}`;
  return {
    app: origin(app),
    assets: origin(assets),
    close: () => new Promise((resolve) => {
      app.closeAllConnections();
      assets.closeAllConnections();
      app.close(() => assets.close(() => resolve()));
    }),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const given = process.argv.slice(2);
  const option = (name, fallback) => (given.includes(name) ? given[given.indexOf(name) + 1] : fallback);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const running = await serve({
    dir: option("--dir", path.join(here, "dist")),
    fixtures: option("--fixtures", path.join(here, "fixtures")),
    port: Number(option("--port", 0)),
    assetsPort: Number(option("--assets-port", 0)),
    csp: !given.includes("--no-csp"),
  });
  console.log(JSON.stringify({ app: running.app, assets: running.assets }));
}
