/** The Node implementations of the path, render-queue, linked-target and schema-file ports, for session fixtures. */

import { nodeRenderQueues } from "../../src/node-services/build/buildQueue";
import { nodeLinkedTargetWatcher } from "../../src/node-services/linkedTargetWatch";
import { nodeHostPaths } from "../../src/node-services/paths";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";

export const nodeHostPorts = {
  paths: nodeHostPaths,
  renderQueues: nodeRenderQueues,
  linkedTargets: nodeLinkedTargetWatcher,
  schemaFiles: nodeSchemaFiles,
};
