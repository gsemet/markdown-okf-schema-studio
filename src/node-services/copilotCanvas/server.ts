import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import * as path from "node:path";

import { CanvasDocument } from "./document";
import { CanvasFileError, decodeText, MAX_DOCUMENT_BYTES, versionOf } from "./files";

const TYPES: Record<string, string> = {
  ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg",
};

const MAX_FRAME_BYTES = 32 * 1024 * 1024;
const UUID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;

async function payload(request: IncomingMessage, limit = MAX_DOCUMENT_BYTES * 6 + 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) throw new CanvasFileError(413, "The request is too large.");
    chunks.push(Buffer.from(chunk));
  }
  let value: unknown;
  try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new CanvasFileError(400, "Malformed JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new CanvasFileError(400, "Expected a JSON object.");
  return value as Record<string, unknown>;
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Markdown Studio</title><link rel="stylesheet" href="canvas.css"></head><body>
<header><strong id="path"></strong>
<label><input id="notifications" type="checkbox" disabled>Notify Copilot on annotations</label>
<button id="reload">Reload</button><a id="draft" href="draft" download="studio-draft.md" hidden>Download kept draft</a>
<span id="status" role="status">Opening Studio...</span></header><main id="studio"></main>
<script type="module" src="assets/canvasClient.js"></script></body></html>`;

// @implements_req SwRS-MDOKFSTUDIO-DELIV-043
export async function startCanvasServer(document: CanvasDocument, assets: string, userName: string) {
  const route = `/${randomUUID()}/`;
  const frames = new Map<string, string>();
  const canonicalAssets = await fs.realpath(assets);
  const allowedAssets = new Set((await fs.readdir(canonicalAssets)).filter((name) => /^[A-Za-z0-9_-]+\.js$/u.test(name)));
  if (!allowedAssets.has("canvasClient.js")) throw new Error("Build the Copilot canvas first: npm run build:canvas");
  const server = createServer((request, response) => {
    void (async () => {
      const authority = `127.0.0.1:${(server.address() as { port: number }).port}`;
      const origin = `http://${authority}`;
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("Referrer-Policy", "no-referrer");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Content-Security-Policy", `default-src 'none'; script-src 'self' ${origin} 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' ${origin} 'unsafe-inline'; font-src 'self' ${origin} data:; worker-src 'self' ${origin} blob:; frame-src 'self' ${origin} about:; connect-src 'self' ${origin}; img-src 'self' ${origin} data: blob:; media-src 'self' ${origin} data: blob:; base-uri 'none'; form-action 'none'`);
      if (request.headers.host !== authority) throw new CanvasFileError(403, "Invalid host.");
      const url = new URL(request.url ?? "/", origin);
      if (!url.pathname.startsWith(route)) throw new CanvasFileError(404, "Not found.");
      const target = url.pathname.slice(route.length);
      const requestOrigin = request.headers.origin;
      const allowedOrigin = requestOrigin === origin || requestOrigin === "null";
      if (allowedOrigin) {
        response.setHeader("Access-Control-Allow-Origin", requestOrigin);
        response.setHeader("Vary", "Origin");
      }
      const json = (value: unknown) => { response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify(value)); };
      if (request.method === "OPTIONS") {
        if (!allowedOrigin || request.headers["access-control-request-method"] !== "POST"
          || request.headers["access-control-request-headers"]?.toLowerCase() !== "content-type") {
          throw new CanvasFileError(403, "Invalid preflight request.");
        }
        response.setHeader("Access-Control-Allow-Methods", "POST");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
        response.writeHead(204).end();
        return;
      }
      if (request.method === "GET") {
        if (!target) { response.setHeader("Content-Type", "text/html; charset=utf-8"); response.end(PAGE); return; }
        if (target === "state") { json({ ...await document.serial(() => document.state()), userName }); return; }
        if (target === "frame") {
          const id = url.searchParams.get("id") ?? "";
          const html = UUID_PATTERN.test(id) ? frames.get(id) : undefined;
          if (html === undefined) throw new CanvasFileError(404, "Not found.");
          response.setHeader("Content-Type", "text/html; charset=utf-8");
          response.end(html);
          return;
        }
        if (target === "draft") { response.setHeader("Content-Type", "text/plain; charset=utf-8"); response.end(await document.draftText()); return; }
        if (target === "canvas.css") {
          response.setHeader("Content-Type", "text/css");
          response.end(":root{--c-bg:#fff;--c-fg:#1f2328;--c-border:#d0d7de;--c-btn:#f6f8fa;--status-bar-color:var(--background-color-default,var(--c-bg))}@media (prefers-color-scheme:dark){:root{--c-bg:#0d1117;--c-fg:#e6edf3;--c-border:#30363d;--c-btn:#21262d}}html[data-color-mode=\"light\"]{--c-bg:#fff;--c-fg:#1f2328;--c-border:#d0d7de;--c-btn:#f6f8fa}html[data-color-mode=\"dark\"]{--c-bg:#0d1117;--c-fg:#e6edf3;--c-border:#30363d;--c-btn:#21262d}body{margin:0;display:flex;flex-direction:column;height:100vh;background:var(--background-color-default,var(--c-bg));color:var(--text-color-default,var(--c-fg));font:var(--text-body-medium,14px)/var(--leading-body-medium,20px) var(--font-sans,system-ui)}header{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:8px 10px;border-bottom:1px solid var(--border-color-default,var(--c-border))}#path{flex:1 1 auto;min-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}label{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}button,a{color:inherit}button{background:var(--background-color-default,var(--c-btn));border:1px solid var(--border-color-default,var(--c-border));border-radius:5px;padding:4px 8px;white-space:nowrap}#status{flex-basis:100%}#studio{flex:1;min-height:300px}#studio>iframe{width:100%;height:100%;border:0}[hidden]{display:none!important}");
          return;
        }
        if (target.startsWith("assets/") && allowedAssets.has(target.slice(7))) {
          response.setHeader("Content-Type", "text/javascript; charset=utf-8");
          response.end(await fs.readFile(path.join(canonicalAssets, target.slice(7)))); return;
        }
        const resource = url.searchParams.get("path") ?? "";
        if (target === "read") {
          try {
            const bytes = await document.files.resource(resource);
            try { json(decodeText(bytes)); }
            catch { throw new CanvasFileError(415, "The file is not UTF-8 text."); }
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error instanceof CanvasFileError && error.status === 400)) json(null);
            else throw error;
          }
          return;
        }
        if (target === "list") { json(await document.files.list(resource)); return; }
        if (target === "media") {
          const type = TYPES[path.extname(resource).toLowerCase()];
          if (!type || !/^(?:image|video|audio)\//u.test(type)) throw new CanvasFileError(403, "Unsupported media type.");
          response.setHeader("Content-Type", type);
          response.end(await document.files.resource(resource)); return;
        }
        throw new CanvasFileError(404, "Not found.");
      }
      if (request.method !== "POST") throw new CanvasFileError(405, "Method not allowed.");
      if (!allowedOrigin || request.headers["content-type"] !== "application/json") {
        throw new CanvasFileError(403, "Invalid origin or content type.");
      }
      const body = await payload(request, target === "frame" ? MAX_FRAME_BYTES : undefined);
      if (target === "frame") {
        if (Object.keys(body).length !== 1 || typeof body.html !== "string") throw new CanvasFileError(400, "Invalid canvas message.");
        const id = randomUUID();
        while (frames.size >= 2) frames.delete(frames.keys().next().value!);
        frames.set(id, body.html);
        json({ url: `frame?id=${id}` });
        return;
      }
      await document.serial(async () => {
        if (target === "renderer") {
          document.reportRenderer(body);
          json({ recorded: true });
          return;
        }
        if (target === "notifications" && Object.keys(body).length === 1 && typeof body.enabled === "boolean") {
          document.notifyComments = body.enabled;
        } else if (target === "save" && Object.keys(body).length === 2 && typeof body.text === "string"
          && typeof body.version === "string" && /^[a-f0-9]{64}$/u.test(body.version)) {
          await document.save(body.version, body.text);
          // The page holds the text it sent, which the file may have outgrown: it names that one next.
          json({ ...await document.state(), held: versionOf(body.text) });
          return;
        } else if (target === "draft" && Object.keys(body).length === 1 && typeof body.text === "string") await document.keepDraft(body.text);
        else throw new CanvasFileError(400, "Invalid canvas message.");
        json(await document.state());
      });
    })().catch((error: unknown) => {
      if (!response.headersSent) {
        response.statusCode = error instanceof CanvasFileError ? error.status : (error as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 500;
        response.setHeader("Content-Type", "application/json");
      }
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => { server.off("error", reject); resolve(); });
  });
  return {
    document,
    url: `http://127.0.0.1:${(server.address() as { port: number }).port}${route}`,
    close: () => new Promise<void>((resolve, reject) => {
      frames.clear();
      server.closeAllConnections();
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}
