/**
 * Times the file-read check on each source, in a worker thread of its own: the test runner follows every
 * promise of its thread, which costs several times the check itself and leaves the limit no margin on a
 * busy machine. An input over the limit ends the worker with the failure. The worker posts `done` once every
 * check has answered: a check that never answers leaves a worker that ends without an error.
 */
import { parentPort, workerData } from "node:worker_threads";
import { findEscapingPlantUmlInclude } from "../../../src/core/render/plantUmlIncludes";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { withinAsync } from "../../shared/hostileInputs";

async function main(): Promise<void> {
  const { root, sources } = workerData as { readonly root: string; readonly sources: readonly string[] };
  for (const [index, source] of sources.entries()) {
    await withinAsync(1000, () => findEscapingPlantUmlInclude(createNodeFileSystem(), source, root, false), `hostile input ${index + 1}`);
  }
  parentPort?.postMessage("done");
}

void main();
