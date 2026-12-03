import { access, cp, lstat, mkdir, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { buildHost, bundleRoot, prototypeRoot } from "./build.mjs";

const sessionDirectory = process.argv[2];
if (process.platform !== "win32" || !sessionDirectory || process.argv.length !== 3) {
  throw new Error("On Windows, pass the current Copilot session-state directory as the only argument.");
}
const session = await realpath(resolve(sessionDirectory));
if (basename(dirname(session)) !== "session-state" || !(await lstat(join(session, "events.jsonl"))).isFile()) {
  throw new Error("Choose an existing Copilot session-state directory, not a user or project extension directory.");
}
await access(join(bundleRoot, "preview.js"));
const extensions = join(session, "extensions");
await mkdir(extensions, { recursive: true });
if ((await realpath(extensions)) !== extensions) throw new Error("The extensions directory must not be redirected.");
const destination = join(extensions, "studio-canvas-prototype");
await mkdir(destination);
try {
  const demo = join(prototypeRoot, "local-demo");
  await mkdir(demo, { recursive: true });
  if ((await realpath(demo)) !== demo) throw new Error("The demo directory must not be redirected.");
  await cp(join(prototypeRoot, "demo"), demo, { recursive: true, force: false });
  await buildHost(destination);
  await cp(bundleRoot, join(destination, "assets"), { recursive: true });
  for (const name of ["bridge.js", "notifications.mjs", "server.mjs"]) {
    await cp(join(prototypeRoot, name), join(destination, name));
  }
  await writeFile(join(destination, "installation.json"), JSON.stringify({ demo }));
  await cp(join(prototypeRoot, "extension.mjs"), join(destination, "extension.mjs"));
  console.log(`Installed ${destination}\nDemo files: ${demo}`);
} catch (error) {
  throw new Error(`Installation failed. Remove the incomplete ${destination} directory before retrying.`, { cause: error });
}
