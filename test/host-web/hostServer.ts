/**
 * The part of the Chromium tests of the embeddable Studio that serves the web host, with no `node:test` in
 * it, so a test helper (`hostPage.ts`) and the site build (`test/site/cfmCapture.ts`) share one server: a
 * local server on `http://127.0.0.1` (a real origin, so `localStorage` works) that answers `/host/<file>` with
 * the web host bundle `out/embed/host/` built at the head (`npm run bundle` then `npm run bundle:web-host`),
 * and gives every other path to the caller's own routes.
 */
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";

export const hostFolder = path.resolve(__dirname, "../../../out/embed/host");

const TYPES: Record<string, string> = {
  ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".md": "text/markdown", ".css": "text/css", ".wasm": "application/wasm",
};

/** The content type of a file name. */
export function contentType(name: string): string {
  return TYPES[path.extname(name)] ?? "application/octet-stream";
}

/** True when the web host bundle is built. */
export function hostBuilt(): boolean {
  return fs.existsSync(path.join(hostFolder, "index.js"));
}

/** The text of a file of the web host bundle, or undefined when it is not a file of the bundle. */
function hostFile(name: string): Buffer | undefined {
  const file = path.join(hostFolder, name);
  if (!file.startsWith(hostFolder) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return undefined;
  return fs.readFileSync(file);
}

/** A route of the caller: answer the request and return true, or return false to leave it unanswered. */
export type HostRoute = (url: URL, response: http.ServerResponse) => boolean;

/**
 * Starts the server: `/host/<file>` is the web host bundle, `route` gets everything else, and a request
 * nobody answers is a 404. Fails with the build commands when the bundle is missing.
 */
export async function startHostServer(route: HostRoute): Promise<{ origin: string; stop(): Promise<void> }> {
  if (!hostBuilt()) throw new Error("out/embed/host/ is not built: run `npm run bundle` and `npm run bundle:web-host`");
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname.startsWith("/host/")) {
      const name = decodeURIComponent(url.pathname.slice("/host/".length));
      const body = hostFile(name);
      if (body) response.writeHead(200, { "content-type": contentType(name) }).end(body);
      else response.writeHead(404).end();
    } else if (!route(url, response)) {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}
