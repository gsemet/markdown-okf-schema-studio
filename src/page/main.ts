/**
 * Entry of the page bundle `out/bundle/preview.js`: reads the boot context the host wrote into the
 * page as JSON, picks the {@link HostTransport} of the page (the VS Code webview API where it exists,
 * else the parent frame of a standalone page) and starts the runtime.
 */

import { readBootContext } from "./bootContext";
import { createPageTransport } from "./frameTransport";
import type { HostTransport } from "./hostTransport";
import { startPreviewRuntime } from "./runtime";

const context = readBootContext(document);
const transport: HostTransport = createPageTransport(window, document);
startPreviewRuntime(context, transport);
