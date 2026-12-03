import { randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";

const bridge = await readFile(new URL("./bridge.js", import.meta.url));
const assetTypes = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

export async function startServer(studio, root, bundleRoot, onComment) {
  const route = `/${randomUUID()}/`;
  const clients = new Set();
  const host = await studio.createStudioHost(root, route, bundleRoot, (event) => {
    const data = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of clients) {
      if (client.writableLength > 4 * 1024 * 1024) client.destroy();
      else client.write(data);
    }
    return clients.size > 0;
  }, onComment);
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const authority = `127.0.0.1:${server.address().port}`;
    const origin = `http://${authority}`;
    try {
      if (req.headers.host !== authority) return void res.writeHead(403).end("Invalid host");
      const { pathname } = new URL(req.url, origin);
      if (!pathname.startsWith(route)) return void res.writeHead(404).end();
      const target = pathname.slice(route.length);
      if (req.method === "GET" && target === "") {
        const html = host.html;
        const script = html.match(/<script nonce="([^"]+)" src="[^"]*preview\.js"/u);
        const nonce = script?.[1] ?? html.match(/script-src 'nonce-([^']+)'/u)?.[1];
        if (!nonce) throw new Error("Studio's script nonce is missing.");
        const bootstrap = `<script nonce="${nonce}" src="${route}bridge.js"></script>`;
        const connected = html.replace("connect-src 'none'", "connect-src 'self'");
        const page = script ? connected.replace(script[0], `${bootstrap}${script[0]}`)
          : connected.replace("</body>", `${bootstrap}</body>`);
        return void res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page);
      }
      if (req.method === "GET" && target === "events") {
        if (clients.size >= 4) return void res.writeHead(503).end("Too many canvas connections");
        res.writeHead(200, { "Content-Type": "text/event-stream" }).write(": connected\n\n");
        clients.add(res);
        res.on("close", () => clients.delete(res));
        return;
      }
      if (req.method === "GET" && target === "bridge.js") {
        return void res.writeHead(200, { "Content-Type": assetTypes[".js"] }).end(bridge);
      }
      if (req.method === "GET" && target.startsWith("bundle/")) {
        const relative = decodeURIComponent(target.slice("bundle/".length));
        if (["extension.js", "renderWorker.js"].includes(relative.toLowerCase())) return void res.writeHead(404).end();
        const type = assetTypes[extname(relative).toLowerCase()];
        if (!type) return void res.writeHead(404).end();
        const path = await studio.checkedPath(bundleRoot, resolve(bundleRoot, relative));
        const info = await stat(path);
        if (!info.isFile() || info.size > 32 * 1024 * 1024) return void res.writeHead(404).end();
        const bytes = await readFile(path);
        return void res.writeHead(200, { "Content-Type": type }).end(bytes);
      }
      if (req.method === "POST" && target === "message") {
        if (req.headers.origin !== origin || req.headers["content-type"] !== "application/json") {
          return void res.writeHead(403).end("Invalid origin or content type");
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          size += chunk.length;
          if (size > 1024 * 1024) return void res.writeHead(413, { Connection: "close" }).end("Message too large");
          chunks.push(chunk);
        }
        let message;
        try { message = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch {
          return void res.writeHead(400).end("Malformed JSON");
        }
        if (!host.accepts(message)) return void res.writeHead(400).end("Invalid Studio page message");
        await host.receive(message);
        return void res.writeHead(204).end();
      }
      res.writeHead(404).end();
    } catch (error) {
      console.error(`Studio canvas: ${error.message}`);
      if (!res.headersSent) res.writeHead(error.code === "ENOENT" ? 404 : 500);
      res.end("Studio could not process the request. See the extension log.");
    }
  });
  try {
    await new Promise((accept, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        server.off("error", reject);
        accept();
      });
    });
  } catch (error) {
    host.dispose();
    throw error;
  }
  server.on("error", (error) => console.error(`Studio canvas server: ${error.message}`));
  return {
    host,
    url: `http://127.0.0.1:${server.address().port}${route}`,
    async close() {
      host.dispose();
      for (const client of clients) client.end();
      await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
    },
  };
}
