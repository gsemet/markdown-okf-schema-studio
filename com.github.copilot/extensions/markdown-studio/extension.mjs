import { realpath } from "node:fs/promises";
import { userInfo } from "node:os";
import { fileURLToPath } from "node:url";
import { CanvasError, createCanvas, joinSession } from "@microsoft/copilot-sdk/extension";
import manifest from "./extension.json" with { type: "json" };

const instances = new Map();
const documents = new Map();
const assets = fileURLToPath(new URL("./build/assets/", import.meta.url));

async function host() {
  try { return (await import("./build/host.cjs")).default; }
  catch (error) {
    if (error.code === "ERR_MODULE_NOT_FOUND") {
      throw new CanvasError("studio_not_built", "Build this plugin checkout first with `just dev` and `fnm exec -- npm run build:canvas`, then reload extensions.");
    }
    throw error;
  }
}

function entryFor(instanceId) {
  const entry = instances.get(instanceId);
  if (!entry) throw new CanvasError("studio_not_open", "Open a Markdown Studio canvas first.");
  return entry;
}

const handlers = {
  status: async ({ instanceId }) => {
    const { document } = await entryFor(instanceId);
    return document.serial(async () => {
      const { text, ...status } = await document.state();
      return status;
    });
  },
  comments: async ({ instanceId, input }) => {
    const { document } = await entryFor(instanceId);
    return document.serial(async () => {
      const thread = (await document.threads()).find((thread) => thread.id === input.threadId);
      if (!thread) throw new CanvasError("thread_not_found", "The saved thread does not exist.");
      return { untrusted: true, thread };
    });
  },
  reply: async ({ instanceId, input }) => {
    const { document } = await entryFor(instanceId);
    return document.serial(() => document.reply(input.threadId, input.commentId, input.body));
  },
};

const [declaration] = manifest.canvases;
await joinSession({
  canvases: { definitions: [createCanvas({
    ...declaration,
    actions: declaration.actions.map((action) => ({ ...action, handler: handlers[action.name] })),
    open: async (ctx) => {
      if (!ctx.workingDirectory || !ctx.session.workspacePath) {
        throw new CanvasError("workspace_required", "Use a local project session with a working directory and session storage.");
      }
      const root = await realpath(ctx.workingDirectory);
      const key = `${root}\0${ctx.input.path}`;
      const existing = instances.get(ctx.instanceId);
      if (existing && (await existing).key !== key) throw new CanvasError("instance_in_use", "Use a new instanceId for another document.");
      let entry = documents.get(key);
      if (!entry) {
        entry = (async () => {
          const { CanvasFiles, CanvasDocument, startCanvasServer } = await host();
          const files = await CanvasFiles.open(root, ctx.input.path);
          const document = await CanvasDocument.open(files, ctx.session.workspacePath, (notification) => ctx.session.send(notification));
          const server = await startCanvasServer(document, assets, ctx.input.userName ?? userInfo().username);
          return { ...server, key };
        })();
        documents.set(key, entry);
      }
      instances.set(ctx.instanceId, entry);
      try {
        const opened = await entry;
        opened.document.instanceId = ctx.instanceId;
        return { url: opened.url, title: `Studio: ${ctx.input.path}`, status: "Local workspace · experimental" };
      } catch (error) {
        instances.delete(ctx.instanceId);
        documents.delete(key);
        throw error;
      }
    },
    onClose: async ({ instanceId }) => {
      const entry = instances.get(instanceId);
      if (!entry) return;
      instances.delete(instanceId);
      const opened = await entry;
      const remaining = [...instances].find(([, candidate]) => candidate === entry);
      if (remaining) opened.document.instanceId = remaining[0];
      else {
        documents.delete(opened.key);
        await opened.close();
      }
    },
  })] },
});
