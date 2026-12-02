/**
 * What the drawer reads of the draw.io viewer (`vendor/drawio/viewer-static.min.js`), which declares
 * its classes as globals and ships no type declarations. Only the members the drawer calls are
 * listed; `viewerGlobals()` in `drawioPreview.ts` is the one place that reads them off `globalThis`.
 */
export interface DrawioGeometry { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export interface DrawioModel {
  readonly root: unknown;
  isVertex(cell: unknown): boolean;
  isEdge(cell: unknown): boolean;
}

export interface DrawioCellState { readonly cell: unknown; readonly shape: unknown }

export interface DrawioGraph {
  readonly container: HTMLElement;
  readonly model: DrawioModel;
  readonly view: { readonly states: { visit(visitor: (key: unknown, state: DrawioCellState) => void): void } };
  mathEnabled: boolean;
  setEnabled(enabled: boolean): void;
  setTooltips(enabled: boolean): void;
  getAdaptiveColors(): string;
  getSvg(...parameters: unknown[]): SVGSVGElement;
  destroy(): void;
}

export interface DrawioEditor {
  readonly graph: DrawioGraph;
  setGraphXml(node: Element): void;
  destroy(): void;
}

/** The viewer's globals the drawer uses. */
export interface DrawioViewerGlobals {
  Graph: { prototype: { defaultThemes: Record<string, Element> }; addFont: (name: string, url?: unknown, ...rest: unknown[]) => string; createOffscreenGraph(stylesheet: unknown): DrawioGraph; decompress(text: string, inflate?: boolean | null, keepGremlins?: boolean): string };
  Editor: {
    new (chromeless: boolean, themes: unknown, model: unknown, graph: DrawioGraph): DrawioEditor;
    parseDiagramNode(node: Element, keepGremlins?: boolean): Element | null;
    MathJaxRender: (element: Element) => void;
    loadMath: () => void;
  };
  /** The configuration of the viewer's HTML sanitiser: the attributes it keeps besides the standard ones. */
  DOM_PURIFY_CONFIG: { ADD_ATTR: string[] };
  mxCodec: new (document: Document) => { decode(node: Element): unknown };
  mxStencilRegistry: { loadStencil: (name: string, callback?: (stencil: unknown) => void) => unknown };
  mxUtils: { load: (url: string) => unknown; get: (url: string, onload?: unknown, onerror?: unknown) => unknown };
}
