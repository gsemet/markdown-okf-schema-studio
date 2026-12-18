/**
 * The mode of the Studio as the page shows it: the Edit button and edit mode only in read-write
 * mode, and the controls the host hides. The session enforces the mode (it refuses a message that
 * would change the document, `session/modeGate.ts`); this feature keeps the page from offering
 * what would be refused: no Edit button, and, in a read-only Studio, the write controls of reading
 * mode (task checkboxes, radio options, Comment, reply, resolve, delete) shown unavailable. The VS Code host is always read-write and names no hidden control: the
 * page is then unchanged.
 */

import {
  DEFAULT_STUDIO_MODE,
  HIDDEN_CONTROL_BUTTONS,
  isHiddenControlList,
  isStudioMode,
  modeAllowsEditing,
  modeAllowsReadingWrites,
  type HiddenControl,
  type StudioMode,
} from "../../core/protocol/studioMode";
import type { PageRuntime } from "./pageRuntime";
import { installReadonlyControls } from "./readonlyControls";

/** The mode of the page, what it hides and what it shows unavailable. */
export interface StudioModeControl {
  /** The mode of the Studio now. */
  mode(): StudioMode;
  /** Whether the reader may enter edit mode. */
  canEdit(): boolean;
  /** Whether the host hides a control. */
  hides(control: HiddenControl): boolean;
  /** Takes a mode the host announced: leaves edit mode and hides the Edit button when it has none. */
  apply(mode: StudioMode): void;
}

/** The mode the boot context names, or the default (read-write). */
export function bootStudioMode(context: PageRuntime["context"]): StudioMode {
  return isStudioMode(context.studioMode) ? context.studioMode : DEFAULT_STUDIO_MODE;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-005
// @implements_req SwRS-MDOKFSTUDIO-EMBED-004
// @implements_req SwRS-MDOKFSTUDIO-EMBED-021
/** Installs the mode of the page; its host message handler and the hidden controls. */
export function installStudioMode(rt: PageRuntime): StudioModeControl {
  const { document, context, state, hostMessages } = rt;
  const hidden: readonly HiddenControl[] = isHiddenControlList(context.hiddenControls) ? context.hiddenControls : [];

  function hideButtons(): void {
    for (const control of hidden) {
      const attribute = HIDDEN_CONTROL_BUTTONS[control];
      if (!attribute) continue;
      document.querySelector?.<HTMLElement>("[" + attribute + "]")?.setAttribute?.("hidden", "");
    }
  }

  function syncEditButton(): void {
    const button = rt.editModeButton;
    if (!button) return;
    if (modeAllowsEditing(state.studioMode)) button.removeAttribute?.("hidden");
    else button.setAttribute?.("hidden", "");
    document.documentElement?.setAttribute?.("data-studio-mode", state.studioMode);
  }

  const unavailable = installReadonlyControls({
    document,
    readonly: () => !modeAllowsReadingWrites(state.studioMode),
    ...(rt.window.MutationObserver ? { observer: rt.window.MutationObserver } : {}),
  });

  const control: StudioModeControl = {
    mode: () => state.studioMode,
    canEdit: () => modeAllowsEditing(state.studioMode),
    hides: (name) => hidden.includes(name),
    apply(mode) {
      state.studioMode = mode;
      // Edit mode ends first, so an open editor saves before the page stops offering editing.
      if (!modeAllowsEditing(mode) && state.editMode) rt.editMode.applyEditMode(false);
      syncEditButton();
      unavailable.refresh();
      // The grips of a comment on text follow the mode (CR 629).
      rt.parts?.commentThreads?.modeChanged();
    },
  };

  hostMessages.on("previewMode", (message) => control.apply(message.mode));
  hideButtons();
  // A replaced content brings new controls; a read-write page marks none, so nothing is done there.
  // Only the blocks a patch of a delta made can bring a control; any other patch is looked at as a whole.
  rt.bus.on("contentReplaced", (change) => unavailable.refresh(change && !change.whole ? change.added : undefined));
  if (!modeAllowsReadingWrites(state.studioMode)) unavailable.refresh();
  // A read-write page without a hidden control is the page as it was: it is left untouched.
  if (state.studioMode !== DEFAULT_STUDIO_MODE) syncEditButton();
  return control;
}
