/**
 * The unavailable marks of a read-only Studio (CR 596), with a document that is a list of fake
 * controls and a mutation observer the test fires: what appears while the mode lasts is marked, and
 * the observer is only connected while the mode lasts.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installReadonlyControls, UNAVAILABLE_TITLE, WRITE_CONTROL_SELECTORS } from "../../src/page/features/readonlyControls";

class FakeControl {
  public readonly attributes = new Map<string, string>();
  public constructor(public readonly tagName: string, public readonly selector: string) {}
  public hasAttribute(name: string): boolean { return this.attributes.has(name); }
  public getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  public setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  public removeAttribute(name: string): void { this.attributes.delete(name); }
}

function fakePage() {
  const controls: FakeControl[] = [];
  const document = {
    body: {},
    querySelectorAll: (selector: string) => ({
      forEach: (callback: (control: FakeControl) => void) => controls.filter((control) => control.selector === selector).forEach(callback),
    }),
  } as unknown as Document;
  const observers: Array<{ fire(): void; connected: boolean }> = [];
  class FakeObserver {
    private readonly entry: { fire(): void; connected: boolean };
    public constructor(callback: () => void) {
      this.entry = { fire: callback, connected: false };
      observers.push(this.entry);
    }
    public observe(): void { this.entry.connected = true; }
    public disconnect(): void { this.entry.connected = false; }
  }
  return { controls, document, observers, observer: FakeObserver as unknown as typeof MutationObserver };
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("every write control selector marks its control, and a control built later is marked when the page changes", () => {
  const page = fakePage();
  let readonly = true;
  const marks = installReadonlyControls({ document: page.document, observer: page.observer, readonly: () => readonly });
  const all = WRITE_CONTROL_SELECTORS.map((selector) => new FakeControl("BUTTON", selector));
  page.controls.push(...all);
  marks.refresh();
  for (const control of all) {
    assert.equal(control.getAttribute("aria-disabled"), "true", control.selector);
    assert.equal(control.getAttribute("disabled"), "true", control.selector);
    assert.equal(control.getAttribute("title"), UNAVAILABLE_TITLE);
  }
  // The popover paints its actions again: the observer marks the new buttons.
  const repainted = new FakeControl("BUTTON", "[data-okf-comment-resolve]");
  page.controls.push(repainted);
  assert.equal(repainted.getAttribute("aria-disabled"), null);
  assert.equal(page.observers.length, 1);
  page.observers[0].fire();
  assert.equal(repainted.getAttribute("aria-disabled"), "true");
  // Leaving the mode frees the controls and disconnects the observer.
  readonly = false;
  marks.refresh();
  for (const control of [...all, repainted]) assert.equal(control.getAttribute("aria-disabled"), null);
  assert.equal(page.observers[0].connected, false);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("a page that is not read-only does no work and connects no observer", () => {
  const page = fakePage();
  const marks = installReadonlyControls({ document: page.document, observer: page.observer, readonly: () => false });
  const control = new FakeControl("BUTTON", "[data-okf-comment-create]");
  page.controls.push(control);
  marks.refresh();
  assert.equal(control.attributes.size, 0);
  assert.deepEqual(page.observers, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("a div is marked aria-disabled only, and a window without an observer still marks the controls", () => {
  const page = fakePage();
  const marks = installReadonlyControls({ document: page.document, readonly: () => true });
  const option = new FakeControl("DIV", ".myst-radio");
  page.controls.push(option);
  marks.refresh();
  assert.equal(option.getAttribute("aria-disabled"), "true");
  assert.equal(option.getAttribute("disabled"), null);
  assert.deepEqual(page.observers, []);
});
