/**
 * Stands in for GitHub Copilot App in the walks of the Copilot canvas. It installs the built plugin folder
 * by copying it, gives it in place of `@microsoft/copilot-sdk/extension`, which only Copilot App provides, a
 * module that keeps the canvas the plugin declares, and then does what the agent does: it opens and closes
 * the canvas and calls its actions, and records the messages the plugin sends to the conversation. It adds
 * no answer of its own: every answer comes from the plugin.
 */
import * as assert from "node:assert/strict";
import { existsSync, promises as fs } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

/** The folder `node scripts/copilot-canvas.mjs --package` writes, relative to the repository. */
export const PLUGIN_PACKAGE = "out/reports/package/copilot-plugin";
/** The folder of the canvas inside the plugin. */
export const CANVAS_FOLDER = "com.github.copilot/extensions/markdown-studio";

/** The `@microsoft/copilot-sdk/extension` the installed plugin imports. */
const SDK = `export class CanvasError extends Error {
  constructor(code, message) { super(message); this.name = "CanvasError"; this.code = code; }
}
export const createCanvas = (definition) => definition;
export let joined;
export async function joinSession(options) { joined = options; return {}; }
`;

/** A message the plugin sends to the conversation. */
export interface ConversationMessage {
  readonly prompt: string;
  readonly displayPrompt: string;
  readonly mode: string;
}

/** What the plugin answers when a canvas opens. */
export interface OpenedCanvas {
  readonly url: string;
  readonly title: string;
  readonly status: string;
}

interface CanvasDefinition {
  readonly id: string;
  readonly actions: readonly { readonly name: string; readonly handler: (context: { instanceId: string; input: unknown }) => Promise<unknown> }[];
  readonly open: (context: {
    instanceId: string; input: unknown; workingDirectory: string;
    session: { workspacePath: string; send: (message: ConversationMessage) => Promise<void> };
  }) => Promise<OpenedCanvas>;
  readonly onClose: (context: { instanceId: string }) => Promise<void>;
}

/** The plugin installed in one temporary folder, in one session of the agent. */
export interface InstalledPlugin {
  /** The folder the plugin was copied to. */
  readonly folder: string;
  /** The version the installed manifest names. */
  readonly version: string;
  /** Every message the plugin sent to the conversation, in order. */
  readonly sent: ConversationMessage[];
  open(instanceId: string, input: { path: string; userName: string }): Promise<OpenedCanvas>;
  /** Calls an action the canvas declares. */
  action(instanceId: string, name: "status" | "comments" | "reply", input?: Record<string, string>): Promise<unknown>;
  close(instanceId: string): Promise<void>;
  /** Closes every canvas still open. */
  dispose(): Promise<void>;
}

/**
 * Installs the built plugin under `root` and starts its canvas for an agent working in `workingDirectory`,
 * with `session` as the storage of the session.
 */
export async function installPlugin(root: string, workingDirectory: string, session: string): Promise<InstalledPlugin> {
  const built = path.resolve(PLUGIN_PACKAGE);
  assert.ok(existsSync(path.join(built, "plugin.json")), `${PLUGIN_PACKAGE}/ is not built (\`node scripts/copilot-canvas.mjs --package\`, part of \`npm run test:embed\`)`);
  const folder = path.join(root, "plugin");
  await fs.cp(built, folder, { recursive: true });
  const sdk = path.join(root, "node_modules/@microsoft/copilot-sdk");
  await fs.mkdir(sdk, { recursive: true });
  await fs.writeFile(path.join(sdk, "package.json"), JSON.stringify({ name: "@microsoft/copilot-sdk", type: "module", exports: { "./extension": "./extension.mjs" } }));
  await fs.writeFile(path.join(sdk, "extension.mjs"), SDK);
  const { version } = JSON.parse(await fs.readFile(path.join(folder, "plugin.json"), "utf8")) as { version: string };

  await import(pathToFileURL(path.join(folder, CANVAS_FOLDER, "extension.mjs")).href);
  const standIn = await import(pathToFileURL(path.join(sdk, "extension.mjs")).href) as { joined?: { canvases: { definitions: CanvasDefinition[] } } };
  const canvas = standIn.joined?.canvases.definitions[0];
  assert.equal(canvas?.id, "markdown-studio", "the installed plugin declares its canvas to the session");

  const sent: ConversationMessage[] = [];
  const opened = new Set<string>();
  const documents = new Set<string>();
  const open = async (instanceId: string, input: { path: string; userName: string }): Promise<OpenedCanvas> => {
    const answer = await canvas.open({ instanceId, input, workingDirectory, session: { workspacePath: session, send: async (message) => { sent.push(message); } } });
    opened.add(instanceId);
    documents.add(input.path);
    return answer;
  };
  const close = async (instanceId: string): Promise<void> => {
    opened.delete(instanceId);
    await canvas.onClose({ instanceId });
  };
  return {
    folder,
    version,
    sent,
    open,
    action: async (instanceId, name, input) => {
      const action = canvas.actions.find((candidate) => candidate.name === name);
      assert.ok(action, `the canvas declares the action ${name}`);
      return action.handler({ instanceId, input });
    },
    close,
    dispose: async () => {
      for (const instanceId of [...opened]) await close(instanceId);
      // A plugin that lost a panel would keep its server listening, and the test process would not end after
      // the failure: each document is opened and closed once more, which closes what is still held for it.
      for (const document of documents) {
        await open("dispose", { path: document, userName: "Reviewer" });
        await close("dispose");
      }
    },
  };
}
