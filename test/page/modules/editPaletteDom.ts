/** The fake DOM of the palette tests, and the palette opened on a text box in a given mode. */
import { createEditActions } from "../../../src/page/modules/editActions";
import type { EditActionMode } from "../../../src/page/modules/editActions";
import { createEditPalette } from "../../../src/page/modules/editPalette";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

type Listener = (event: Record<string, unknown>) => void;

/** The few DOM members the palette uses. */
export class FakeElement {
  public readonly attributes = new Map<string, string>();
  public readonly children: FakeElement[] = [];
  public readonly listeners = new Map<string, Listener[]>();
  public parent: FakeElement | undefined;
  public className = "";
  public textContent = "";
  public innerHTML = "";
  public value = "";
  public offsetLeft = 0;
  public offsetWidth = 0;
  public clientWidth = 0;
  public readonly styles = new Map<string, string>();
  public readonly style = { setProperty: (name: string, value: string): void => { this.styles.set(name, value); } };
  public getBoundingClientRect(): { left: number; top: number } { return { left: 100, top: 50 }; }
  public constructor(public readonly tagName: string) {}
  public setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  public getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  public removeAttribute(name: string): void { this.attributes.delete(name); }
  public focusCalls = 0;
  public focus(): void { this.focusCalls += 1; }
  public all(): FakeElement[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  public addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  public appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  public remove(): void {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
  }
  public dispatch(type: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

export function fakeDocument(): Document {
  return { createElement: (tag: string) => new FakeElement(tag) } as unknown as Document;
}

export interface Harness {
  palette: ReturnType<typeof createEditPalette>;
  root: FakeElement;
  textbox: { value: string; selectionStart: number; selectionEnd: number; focus: () => void; focused: number };
  edits: Array<{ start: number; end: number; text: string }>;
  leaves: number;
  frame: Set<unknown>;
}

export function popover(root: FakeElement): FakeElement | undefined {
  return root.children.find((child) => child.getAttribute("role") === "menu");
}

export const click = { preventDefault: () => undefined, stopPropagation: () => undefined };

export function openGfm(
  value = "",
  caret = 0,
  rect?: { left: number; top: number; bottom: number },
  mode: EditActionMode = "gfm",
): Harness {
  const textbox = {
    value, selectionStart: caret, selectionEnd: caret, focused: 0,
    focus() { textbox.focused += 1; },
  };
  const harness = { edits: [] as Array<{ start: number; end: number; text: string }>, leaves: 0, frame: new Set<unknown>() } as Harness;
  harness.textbox = textbox;
  harness.palette = createEditPalette(fakeDocument(), {
    actions: createEditActions([], createMarkdownTableTools()),
    getControl: () => textbox,
    ...(rect ? { getCaretRect: () => rect } : {}),
    applyTextEdit: (edit) => {
      harness.edits.push(edit);
      textbox.value = textbox.value.slice(0, edit.start) + edit.text + textbox.value.slice(edit.end);
      textbox.selectionStart = edit.selectionStart;
      textbox.selectionEnd = edit.selectionEnd;
      harness.palette.closePopover();
    },
    mode,
    onLeave: () => { harness.leaves += 1; },
    isInsideFrame: (node) => harness.frame.has(node),
  });
  harness.root = harness.palette.element as unknown as FakeElement;
  return harness;
}

export const options = (menu: FakeElement): FakeElement[] =>
  menu.all().filter((e) => e.getAttribute("data-edit-option") !== null);
