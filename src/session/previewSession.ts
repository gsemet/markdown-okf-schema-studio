/**
 * One preview page and what the host knows about it: the document it shows, the render on screen,
 * and the state of each feature, grouped by the controller that owns it. A session is created for
 * a panel and a document, and disposed when the panel closes or the document moves to another root
 * (the panel then gets a new session). Host-neutral: the page, the editors and the files are
 * reached through the ports of `src/host-api/`.
 */

import type { BuildQueue } from "../core/render/buildQueue";
import type { FrontmatterConfiguration } from "../core/configuration/frontmatterConfiguration";
import type { PlantUmlConfiguration, PlantUmlEngineSettings } from "../core/configuration/plantUmlConfiguration";
import type { PreviewConfiguration } from "../core/configuration/previewConfiguration";
import type { PreviewStatusDiagnostic } from "../core/preview/previewStatus";
import type { LinkRootSources } from "./restrictedSettings";
import type { HostDocument } from "../host-api/documentStore";
import type { Disposable } from "../host-api/events";
import type { PreviewPanel } from "../host-api/previewPanel";
import type { WorkspaceFolderInfo } from "../host-api/workspaceInfo";
import type { PreviewStatus, PreviewWebviewResult } from "./webview";
import type { HostToPageMessage, PostedCommentThread } from "../core/protocol/hostToPage";
import { DEFAULT_STUDIO_MODE, type HiddenControl, type StudioMode } from "../core/protocol/studioMode";
import type { RenderResult, RenderStage } from "../core/render/renderPipeline";
import type { BoundedMap } from "../core/state/boundedState";
import type { PreviewPanelState } from "../core/state/previewState";
import type { DependencyWatch } from "./dependencyWatch";
import { createEditState, type EditState } from "./features/blockEditState";
import { createCommentsState, type CommentsState } from "./features/comments";
import { createFrontmatterState, type FrontmatterState } from "./features/frontmatter";
import { createIncomingState, type IncomingState } from "./features/incomingChanges";
import { createLinkState, type LinkState } from "./features/links";
import { createPlantUmlState, type PlantUmlState } from "./features/plantUml";
import { createOverlayState, createPageLoadState, type OverlayState, type PageLoadState } from "./features/pageLoadState";
import { createScrollState, type ScrollState } from "./features/scrollSync";

/** Host times of one content patch (see `SessionProbe.patchTimings`). */
export interface PatchTiming {
  requestId: number;
  postedAt: number;
  receivedAt?: number;
  readyAt?: number;
}

/**
 * Counters and last values the integration tests read (`getActivePreviewForTests`), and the render
 * churn budget. The product never reads them.
 */
export interface SessionProbe {
  /** How many watcher events for the active document refreshReferencedPath saw. */
  activePathChanges: number;
  /** How many colour theme changes the preview was told of. */
  themeChanges: number;
  /** How many events the per-target watchers of linked files delivered. */
  linkedTargetEvents: number;
  /** How many times the view-state restore ran for this preview. */
  restoreCalls: number;
  /** Number of webview document replacements, i.e. assignments of a changed string. */
  htmlAssignments: number;
  /** How many finished renders the session applied. */
  renderedStages: number;
  /** How many renders (and deferred updates) were applied as a content patch. */
  contentPatches: number;
  /**
   * The last content patches' host times in ms (`performance.now()`): posted, receipt and ready report
   * arrived. Test hooks only; the product never reads them.
   */
  patchTimings: PatchTiming[];
  /** The last content patches posted, with the line ranges they asked to glow (CR 046). */
  updateGlowPatches: { fromVersion: number; toVersion: number; ranges: { start: number; end: number }[] }[];
  /** How many times the pending overlay was shown. */
  pendingOverlayShown: number;
  /** How many previewIncomingChanges messages were posted, and the last one. */
  incomingPosts: number;
  lastIncomingChanges?: { enabled: boolean; ranges: { start: number; end: number }[] };
  /** How many previewBaselineDiff messages were posted, and the last one (hunk count, html length). */
  baselinePosts: number;
  lastBaseline?: { hunks: number; htmlLength: number };
  /** How many previewComments messages were posted, the last threads and the last result. */
  commentPosts: number;
  /** How many thread-only changes the page took in place (CR 602), and how many fell back to a render. */
  threadChanges: number;
  threadChangeFallbacks: number;
  lastComments?: PostedCommentThread[];
  lastCommentResult?: { ok: boolean; reason?: string; conflict?: true; unchanged?: true; kind: string; threadId?: string };
  /** Milliseconds the last comment writes waited for the Git user name; absent until one asked Git. */
  authorWaitsMs?: number[];
  /** The last previewHistoryState posted to the page. */
  lastHistoryState?: { canBack: boolean; canForward: boolean };
}

/** What a session is created with; the manager computes it (see PreviewManager.createSession). */
export interface PreviewSessionInit {
  panel: PreviewPanel;
  followsActiveEditor: boolean;
  document: HostDocument | undefined;
  documentUri: string;
  workspaceRoot: string;
  sessionRoots: string[];
  navigationRoots: string[];
  workspaceFolder: WorkspaceFolderInfo | undefined;
  restrictedReads: boolean;
  webview: PreviewWebviewResult;
  states: BoundedMap<PreviewPanelState>;
  state: PreviewPanelState | undefined;
  status: PreviewStatus;
  configuration: PreviewConfiguration;
  plantUmlConfiguration: PlantUmlConfiguration;
  plantUmlEngineSettings: PlantUmlEngineSettings;
  frontmatterConfiguration: FrontmatterConfiguration;
  /** Where the two configured link roots come from (see `restrictedSettings.ts`). */
  rootSources: LinkRootSources;
  /** The status lines of the restricted settings a repository set. */
  settingsDiagnostics: PreviewStatusDiagnostic[];
  /** The edit policy of the session; absent: read-write, as in every VS Code tab. */
  mode?: StudioMode;
  /** The controls the page hides; absent: none. */
  hiddenControls?: readonly HiddenControl[];
}

/** One preview page, its document and its features' state. */
export class PreviewSession {
  /** The surface of the page. A document switch to another root moves it to a new session. */
  public readonly panel: PreviewPanel;
  /** True for the side preview that follows the active editor; false for a fixed preview. */
  public followsActiveEditor: boolean;
  /**
   * True for a Studio tab: the preview of the custom editor (an Open With tab), set only by the host
   * that resolves one. An older side preview that VS Code restored is a fixed preview, not a Studio tab.
   */
  public inStudioTab = false;
  /** Column of the editor group the host locked for the preview; undefined if none. */
  public lockedColumn?: number;
  /** The render queue of the document (set right after creation, see PreviewManager). */
  public queue!: BuildQueue<HostDocument, RenderResult>;
  /** Test hook only (`holdRenders`): while set, each render build waits here before it starts. */
  public heldRenders?: Array<() => void>;
  /** The watch of the folders of what the render reads: the shown file, its dependencies, its linked targets. */
  public dependencyWatch!: DependencyWatch;
  /** Subscriptions to the panel's events. */
  public readonly panelSubscriptions: Disposable[] = [];
  /** The document shown; undefined for a restored panel whose document could not be opened. */
  public document?: HostDocument;
  /** The id of the document shown. */
  public documentUri: string;
  public readonly workspaceRoot: string;
  public readonly sessionRoots: string[];
  public readonly navigationRoots: string[];
  public readonly workspaceFolder?: WorkspaceFolderInfo;
  /** Untrusted workspace or no folder: reads are narrowed (resource policy, includes, schema resolution). Editing is unaffected. */
  public readonly restrictedReads: boolean;
  /** The render the page shows (or will once loaded). */
  public stage?: RenderStage;
  /** The host's record of the page: its html, diagnostics and nonce. */
  public webview: PreviewWebviewResult;
  public status: PreviewStatus;
  /** Status the loaded page shows while `status` is "pending" over a rendered page (D-22). */
  public shownStatus?: PreviewStatus;
  public hadFailure = false;
  /** A render was skipped while the panel was hidden; it runs when the panel is shown. */
  public renderDirty = false;
  /** The page's scroll and disclosure state per document, and the one of the shown document. */
  public readonly states: BoundedMap<PreviewPanelState>;
  public state?: PreviewPanelState;
  public configuration: PreviewConfiguration;
  public plantUmlConfiguration: PlantUmlConfiguration;
  /** `useJar` off (default): the bundled engine draws in the webview, also in Restricted Mode. */
  public plantUmlEngineSettings: PlantUmlEngineSettings;
  public frontmatterConfiguration: FrontmatterConfiguration;
  /** Where `bundleRoot` and `projectRoot` come from: a `workspace` value is confined to the workspace folders. */
  public rootSources: LinkRootSources;
  /**
   * The status lines of the restricted settings a repository set, and of the link roots it set
   * outside every workspace folder (the last render found them): shown on every render of the page.
   */
  public settingsDiagnostics: PreviewStatusDiagnostic[];
  public disposed = false;
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-021
  /**
   * The edit policy of the session (see `studioMode.ts`), set by the host: the page-message gate
   * refuses what the mode does not allow, whatever the page sends. The VS Code host leaves it
   * read-write.
   */
  public mode: StudioMode;
  /** The controls the host hides from the page (the boot context carries them). */
  public hiddenControls: readonly HiddenControl[];

  /** Loads, patches and acknowledgements of the page (rendering controller). */
  public readonly page: PageLoadState = createPageLoadState();
  /** The floating "pending" overlay (rendering controller). */
  public readonly overlay: OverlayState = createOverlayState();
  /** The inline block edit, its lock and the saves in flight (block edit controller). */
  public readonly edits: EditState = createEditState();
  /** Scroll anchor, editor reveal echo and pins (scroll sync controller). */
  public readonly scroll: ScrollState = createScrollState();
  /** Frontmatter analysis, link enrichment and linked-target watches (frontmatter controller). */
  public readonly frontmatter: FrontmatterState = createFrontmatterState();
  /** Includes of the built-in PlantUML engine (PlantUML controller). */
  public readonly plantUml: PlantUmlState = createPlantUmlState();
  /** Marks of the lines that differ from HEAD (incoming changes controller). */
  public readonly incoming: IncomingState = createIncomingState();
  /** Review comment threads of the sidecar (comments controller). */
  public readonly comments: CommentsState = createCommentsState();
  /** Link discoveries in flight (links controller). */
  public readonly links: LinkState = createLinkState();
  public readonly probe: SessionProbe = {
    activePathChanges: 0,
    themeChanges: 0,
    linkedTargetEvents: 0,
    restoreCalls: 0,
    htmlAssignments: 0,
    renderedStages: 0,
    contentPatches: 0,
    patchTimings: [],
    updateGlowPatches: [],
    pendingOverlayShown: 0,
    incomingPosts: 0,
    baselinePosts: 0,
    commentPosts: 0,
    threadChanges: 0,
    threadChangeFallbacks: 0,
  };

  public constructor(init: PreviewSessionInit) {
    this.panel = init.panel;
    this.followsActiveEditor = init.followsActiveEditor;
    this.document = init.document;
    this.documentUri = init.documentUri;
    this.workspaceRoot = init.workspaceRoot;
    this.sessionRoots = init.sessionRoots;
    this.navigationRoots = init.navigationRoots;
    this.workspaceFolder = init.workspaceFolder;
    this.restrictedReads = init.restrictedReads;
    this.webview = init.webview;
    this.states = init.states;
    this.state = init.state;
    this.status = init.status;
    this.configuration = init.configuration;
    this.plantUmlConfiguration = init.plantUmlConfiguration;
    this.plantUmlEngineSettings = init.plantUmlEngineSettings;
    this.frontmatterConfiguration = init.frontmatterConfiguration;
    this.rootSources = init.rootSources;
    this.settingsDiagnostics = init.settingsDiagnostics;
    this.mode = init.mode ?? DEFAULT_STUDIO_MODE;
    this.hiddenControls = init.hiddenControls ?? [];
  }

  /** Sends a protocol message to the page; resolves to false when it was not delivered. */
  public postToPage(message: HostToPageMessage): PromiseLike<boolean> {
    return this.panel.postMessage(message);
  }
}

/** `start()` at once, or, while a test holds the session's renders, once it releases them. */
export function startUnlessHeld<T>(session: PreviewSession, start: () => Promise<T>): Promise<T> {
  const held = session.heldRenders;
  return held ? new Promise<void>((resolve) => held.push(resolve)).then(start) : start();
}

/**
 * Test hook only, the product never calls it: holds the start of every render build of `session`
 * until `release()`. `held()` counts the builds that wait.
 */
export function holdRenders(session: PreviewSession): { held(): number; release(): void } {
  const queue: Array<() => void> = [];
  session.heldRenders = queue;
  return {
    held: () => queue.length,
    release() {
      if (session.heldRenders === queue) session.heldRenders = undefined;
      for (const go of queue.splice(0)) go();
    },
  };
}
