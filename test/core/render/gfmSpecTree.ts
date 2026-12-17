/**
 * Shared helper of `gfmSpecExamples.test.ts`: renders a Markdown input as the Studio shows it and
 * reduces both that output and the HTML a GFM spec example expects to the same canonical string, so
 * the two compare by structure.
 *
 * The reduction keeps element names, nesting and text (whitespace between blocks ignored). Of the
 * attributes it keeps only what the expected HTML of the spec carries: the `align` of a cell, the
 * target of a link (read from `data-sphinx-preview-navigation` after the sanitizer) and, for a
 * checkbox, its type and checked state. Every other attribute and every class is the Studio's own.
 */

import * as path from "node:path";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { rewriteSphinxHtml } from "../../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../../src/core/security/resource-policy";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { attribute, findElement, parseHtml, type HtmlElement, type HtmlNode } from "./dom";

const workspaceRoot = path.resolve(__dirname, "../../../../../..");

const BLOCKS = new Set([
  "p", "ul", "ol", "li", "table", "thead", "tbody", "tr", "blockquote", "pre", "div", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6", "main", "body",
]);
const STRUCTURAL = new Set(["main", "body", "table", "thead", "tbody", "tr", "ul", "ol", "blockquote"]);
const VOID = new Set(["input", "br", "hr", "img"]);

function childrenOf(node: HtmlNode): HtmlNode[] {
  return "childNodes" in node ? node.childNodes : [];
}

function isElement(node: HtmlNode): node is HtmlElement {
  return "tagName" in node && "attrs" in node;
}

function isText(node: HtmlNode): node is HtmlNode & { value: string } {
  return node.nodeName === "#text";
}

function escapeText(text: string): string {
  return text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
}

/** The attributes kept for an element, in a fixed order. */
function keptAttributes(element: HtmlElement): string {
  const kept: string[] = [];
  const align = attribute(element, "align");
  if (align !== undefined) kept.push(` align="${align}"`);
  if (element.tagName === "a") {
    const target = attribute(element, "data-sphinx-preview-navigation") ?? attribute(element, "href");
    if (target !== undefined) kept.push(` href="${target}"`);
  }
  if (element.tagName === "input" && attribute(element, "type") === "checkbox") {
    kept.push(' type="checkbox"');
    if (attribute(element, "checked") !== undefined) kept.push(" checked");
  }
  return kept.join("");
}

function reduceChildren(parent: HtmlNode): string {
  const nodes = childrenOf(parent).filter((node) => isElement(node) || isText(node));
  const parts: string[] = [];
  nodes.forEach((node, at) => {
    if (isText(node)) {
      const previous = nodes[at - 1];
      const next = nodes[at + 1];
      let text = node.value.replace(/\s+/gu, " ");
      if (text.trim() === "") {
        const nextToBlock = (neighbour: HtmlNode | undefined): boolean =>
          neighbour !== undefined && isElement(neighbour) && BLOCKS.has(neighbour.tagName);
        const structural = isElement(parent) && STRUCTURAL.has(parent.tagName);
        if (structural || nextToBlock(previous) || nextToBlock(next) || previous === undefined || next === undefined) {
          return;
        }
        parts.push(" ");
        return;
      }
      if (previous === undefined) text = text.trimStart();
      if (next === undefined) text = text.trimEnd();
      parts.push(escapeText(text));
      return;
    }
    if (isElement(node)) parts.push(reduceElement(node));
  });
  return parts.join("");
}

function reduceElement(element: HtmlElement): string {
  const open = `<${element.tagName}${keptAttributes(element)}>`;
  if (VOID.has(element.tagName)) return open;
  return `${open}${reduceChildren(element)}</${element.tagName}>`;
}

/** The canonical structure of an HTML fragment (the expected HTML of a spec example). */
export function expectedStructure(html: string): string {
  const body = findElement(parseHtml(html), (element) => element.tagName === "body");
  return body ? reduceChildren(body) : "";
}

/** The canonical structure of what the Studio shows for a Markdown input: render, sanitize, reduce `<main>`. */
export async function renderedStructure(markdown: string): Promise<string> {
  const { html } = await renderMyst(markdown);
  const rewritten = rewriteSphinxHtml(html, {
    outputRoot: workspaceRoot,
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }),
  });
  const main = findElement(parseHtml(rewritten.html), (element) => element.tagName === "main");
  return main ? reduceChildren(main) : "";
}
