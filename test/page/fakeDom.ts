/**
 * A very small DOM for the page modules that build a few elements (dialogs): elements with
 * attributes, children, listeners, focus and a querySelectorAll by tag name or attribute.
 */

type Listener = (event: Record<string, unknown>) => void;

export class FakeElement {
  public readonly attributes = new Map<string, string>();
  public readonly children: FakeElement[] = [];
  public readonly listeners = new Map<string, Listener[]>();
  public parent: FakeElement | undefined;
  public textContent = "";
  public value = "";
  public constructor(public readonly tagName: string, private readonly owner: { activeElement: FakeElement | null }) {}
  public get isConnected(): boolean {
    let node: FakeElement | undefined = this;
    while (node?.parent) node = node.parent;
    return node?.tagName === "BODY";
  }
  public setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  public getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  public hasAttribute(name: string): boolean { return this.attributes.has(name); }
  public removeAttribute(name: string): void { this.attributes.delete(name); }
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
  public addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  public focus(): void { this.owner.activeElement = this; }
  public fire(type: string, event: Record<string, unknown> = {}): void {
    const full = { preventDefault: () => undefined, stopPropagation: () => undefined, ...event };
    for (let node: FakeElement | undefined = this; node; node = node.parent) {
      for (const listener of node.listeners.get(type) ?? []) listener(full);
    }
  }
  public click(): void { this.fire("click"); }
  public all(): FakeElement[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  public querySelectorAll<T = FakeElement>(selector: string): T[] {
    const tags = selector.split(",").map((part) => part.trim().toUpperCase());
    return this.all().filter((element) => tags.includes(element.tagName)) as unknown as T[];
  }
  public querySelector<T = FakeElement>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
  /** The descendants that carry the attribute `name`. */
  public withAttribute(name: string): FakeElement[] { return this.all().filter((element) => element.hasAttribute(name)); }
  /** The visible texts of the buttons below this element. */
  public buttonLabels(): string[] { return this.querySelectorAll("button").map((button) => button.textContent); }
  public button(label: string): FakeElement {
    const found = this.querySelectorAll("button").find((button) => button.textContent === label);
    if (!found) throw new Error(`no button ${label}`);
    return found;
  }
}

export class FakeDocument {
  public activeElement: FakeElement | null = null;
  public readonly body = new FakeElement("BODY", this);
  public readonly listeners = new Map<string, Listener[]>();
  public createElement(tag: string): FakeElement { return new FakeElement(tag.toUpperCase(), this); }
  public addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  public dispatch(type: string, event: Record<string, unknown>): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  public querySelectorAll<T = FakeElement>(selector: string): { forEach(callback: (element: T) => void): void } {
    const elements = this.body.querySelectorAll<T>(selector);
    return { forEach: (callback) => elements.forEach(callback) };
  }
}
