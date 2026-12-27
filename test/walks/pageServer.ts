/**
 * The page server the walk benches share: the pages a host assigned, at `/page/<n>`, and the files
 * the preview may load, at `/fs/<segments>`, on `http://127.0.0.1`. A file is served only when the
 * bench allows it, as a webview loads a file only below one of its local resource roots.
 */
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";

import { contentType } from "../host-web/hostServer";

/** True when `file` lies below one of `folders`. */
export const liesIn = (folders: readonly string[], file: string): boolean => folders.some((folder) => {
  const relative = path.relative(folder, file);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
});

/** The path of the URL of a file: one segment per folder, so a relative address in the page resolves. */
const urlPathOf = (file: string): string =>
  `/fs/${path.resolve(file).split(path.sep).filter((segment) => segment !== "").map(encodeURIComponent).join("/")}`;

const fileOfUrlPath = (urlPath: string): string => {
  const segments = urlPath.slice("/fs/".length).split("/").map(decodeURIComponent);
  return path.resolve(process.platform === "win32" ? segments.join(path.sep) : `/${segments.join("/")}`);
};

/** What the server asks of its bench. */
export interface PageFiles {
  /** True when the page may load `file` now. */
  allowed(file: string): boolean;
  /** The bytes of an allowed file; a rejection answers 404. */
  read(file: string): Promise<Uint8Array>;
}

export interface PageServer {
  readonly origin: string;
  /** The address the page gets for a file. */
  addressOfPath(file: string): string;
  /** Keeps `html` and returns the address that shows it. */
  addPage(html: string): string;
  close(): Promise<void>;
}

export async function openPageServer(files: PageFiles): Promise<PageServer> {
  const pages = new Map<number, string>();
  let generation = 0;
  const serve = async (url: URL, response: http.ServerResponse): Promise<void> => {
    const page = /^\/page\/(\d+)$/u.exec(url.pathname);
    if (page) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(pages.get(Number(page[1])));
      return;
    }
    if (!url.pathname.startsWith("/fs/")) {
      response.writeHead(404).end();
      return;
    }
    const file = fileOfUrlPath(url.pathname);
    if (!files.allowed(file)) {
      response.writeHead(403).end();
      return;
    }
    const body = Buffer.from(await files.read(file));
    response.writeHead(200, { "content-type": contentType(file) }).end(body);
  };
  const server = http.createServer((request, response) => {
    void serve(new URL(request.url ?? "/", "http://127.0.0.1"), response)
      .catch(() => { response.writeHead(404).end(); });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    origin,
    addressOfPath: (file) => `${origin}${urlPathOf(file)}`,
    addPage: (html) => {
      pages.set(++generation, html);
      return `${origin}/page/${generation}`;
    },
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
