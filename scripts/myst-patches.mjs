// In-memory source patches of four MyST dependencies. Nothing is written to node_modules: the
// esbuild bundle applies them through `mystPatchPlugin`, and Node-run code (unit tests, the visual
// and site scripts) through the load hook registered by scripts/register-myst-patches.mjs. A package
// whose version or content is not the reviewed one fails loudly instead of being patched blindly.
import { readFileSync } from "node:fs";
import * as path from "node:path";

// markdown-it 14.3.3 strikes pairs of two tildes only and leaves one tilde beside an odd run, so `~x~`
// stays text and `~~~x~~~` strikes. GFM strikes one or two tildes between runs of the same length and
// never a run of three or more. The patch replaces the rule file; its code is a copy of the original
// with that one difference. Single and double runs get different delimiter markers, because the pair
// balancing of markdown-it pairs only delimiters of the same marker.
// A second difference from GFM: a run of exactly one tilde with a letter or a digit (`\p{L}`, `\p{N}`)
// right before and right after it is plain text, so `5~10 and 20~30` stays as written while `~x~`
// still strikes. Two tildes keep the GFM rule. Both parser paths of src/core/render/mystEngine.ts load
// this one rule, so they give the same result; scripts/myst-patches.mjs is the only place that states it
// for markdown-it, and the other readers of a strike (the table cell display, the raw copy, the strike
// button) apply the same rule.
const STRIKE_ORIGINAL = "loneMarkers";
const STRIKE_MARKER = "const SINGLE_TILDE = ";
const STRIKE_PATCHED = [
  "// Patched by scripts/myst-patches.mjs: GFM strikethrough, one or two equal tildes; a single tilde",
  "// between two letters or digits is text.",
  "const SINGLE_TILDE = 0x1E7E",
  "const LETTER_OR_DIGIT = /[\\p{L}\\p{N}]/u",
  "",
  "function glued_single_tilde (src, start, len) {",
  "  if (len !== 1 || start === 0 || start + 1 >= src.length) { return false }",
  "  const low = src.charCodeAt(start - 1)",
  "  const before = low >= 0xDC00 && low <= 0xDFFF && start >= 2 ? src.slice(start - 2, start) : src[start - 1]",
  "  const after = String.fromCodePoint(src.codePointAt(start + 1))",
  "  return LETTER_OR_DIGIT.test(before) && LETTER_OR_DIGIT.test(after)",
  "}",
  "",
  "function strikethrough_tokenize (state, silent) {",
  "  const start = state.pos",
  "  const marker = state.src.charCodeAt(start)",
  "  if (silent) { return false }",
  "  if (marker !== 0x7E/* ~ */) { return false }",
  "  const scanned = state.scanDelims(state.pos, true)",
  "  const len = scanned.length",
  "  const token = state.push('text', '', 0)",
  "  token.content = '~'.repeat(len)",
  "  if (len <= 2 && !glued_single_tilde(state.src, start, len)) {",
  "    state.delimiters.push({",
  "      marker: len === 1 ? SINGLE_TILDE : marker,",
  "      length: 0,     // disable \"rule of 3\" length checks meant for emphasis",
  "      token: state.tokens.length - 1,",
  "      end: -1,",
  "      open: scanned.can_open,",
  "      close: scanned.can_close",
  "    })",
  "  }",
  "  state.pos += len",
  "  return true",
  "}",
  "",
  "function postProcess (state, delimiters) {",
  "  for (const startDelim of delimiters) {",
  "    if (startDelim.marker !== 0x7E && startDelim.marker !== SINGLE_TILDE) { continue }",
  "    if (startDelim.end === -1) { continue }",
  "    const endDelim = delimiters[startDelim.end]",
  "    const markup = startDelim.marker === SINGLE_TILDE ? '~' : '~~'",
  "    let token = state.tokens[startDelim.token]",
  "    token.type = 's_open'",
  "    token.tag = 's'",
  "    token.nesting = 1",
  "    token.markup = markup",
  "    token.content = ''",
  "    token = state.tokens[endDelim.token]",
  "    token.type = 's_close'",
  "    token.tag = 's'",
  "    token.nesting = -1",
  "    token.markup = markup",
  "    token.content = ''",
  "  }",
  "}",
  "",
  "function strikethrough_postProcess (state) {",
  "  const tokens_meta = state.tokens_meta",
  "  const max = state.tokens_meta.length",
  "  postProcess(state, state.delimiters)",
  "  for (let curr = 0; curr < max; curr++) {",
  "    if (tokens_meta[curr] && tokens_meta[curr].delimiters) {",
  "      postProcess(state, tokens_meta[curr].delimiters)",
  "    }",
  "  }",
  "}",
  "",
  "export default {",
  "  tokenize: strikethrough_tokenize,",
  "  postProcess: strikethrough_postProcess",
  "}",
  "",
].join("\n");

const IMPORT_ORIGINAL = "markdown-it/lib/common/utils.js";
const IMPORT_CORRECTED = "markdown-it/lib/common/utils.mjs";

// markdown-it-myst 1.1.0 splits the whole source into lines for every directive fence to find out
// whether blank lines surround it, which makes a parse O(directives x size). The patch splits the
// source once per parse state and reuses the lines for every fence of that parse.
const TIGHTNESS_MARKER = "const blockLinesByState = new WeakMap();";
const TIGHTNESS_HEAD = "function computeBlockTightness(src, map) {\n    const lines = src.split('\\n');\n";
const TIGHTNESS_PATCHED_HEAD = [
  TIGHTNESS_MARKER,
  "function computeBlockTightness(state, map) {",
  "    let cached = blockLinesByState.get(state);",
  "    if (!cached || cached.src !== state.src) {",
  "        cached = { src: state.src, lines: state.src.split('\\n') };",
  "        blockLinesByState.set(state, cached);",
  "    }",
  "    const lines = cached.lines;",
  "",
].join("\n");
const TIGHTNESS_CALL = "tight: computeBlockTightness(state.src, token.map),";
const TIGHTNESS_PATCHED_CALL = "tight: computeBlockTightness(state, token.map),";

/** @type {readonly { name: string; version: string; file: string; apply: (source: string) => string | undefined }[]} */
export const MYST_PATCHES = [
  { name: "markdown-it-dollarmath", version: "0.5.0", file: "dist/index.js", apply: patchImport },
  { name: "myst-to-html", version: "1.8.1", file: "dist/utils.js", apply: patchImport },
  { name: "markdown-it-myst", version: "1.1.0", file: "dist/directives.js", apply: patchTightness },
  { name: "markdown-it", version: "14.3.3", file: "lib/rules_inline/strikethrough.mjs", apply: patchStrikethrough },
];

/** @returns {string | undefined} the patched source, or undefined when the content is unknown */
function patchImport(source) {
  if (source.includes(IMPORT_ORIGINAL)) return source.replace(IMPORT_ORIGINAL, IMPORT_CORRECTED);
  return source.includes(IMPORT_CORRECTED) ? source : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-011
function patchTightness(source) {
  if (source.includes(TIGHTNESS_HEAD) && source.includes(TIGHTNESS_CALL)) {
    return source.replace(TIGHTNESS_HEAD, TIGHTNESS_PATCHED_HEAD).replace(TIGHTNESS_CALL, TIGHTNESS_PATCHED_CALL);
  }
  return source.includes(TIGHTNESS_MARKER) ? source : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-014
function patchStrikethrough(source) {
  if (source.includes(STRIKE_MARKER)) return source;
  return source.includes(STRIKE_ORIGINAL) && source.includes("strikethrough_tokenize") ? STRIKE_PATCHED : undefined;
}

const TARGET = /(?:^|[\\/])node_modules[\\/](markdown-it-dollarmath|myst-to-html|markdown-it-myst|markdown-it)[\\/](dist[\\/][^\\/]+\.js|lib[\\/]rules_inline[\\/]strikethrough\.mjs)$/;

/**
 * The patched source of a file, or undefined when the file is not one of the patched ones. Throws
 * when the package is not the reviewed version or the file does not have the expected content.
 *
 * @param {string} filePath absolute path of the file
 * @param {string} source its content
 * @returns {string | undefined}
 */
export function patchMystSource(filePath, source) {
  const match = TARGET.exec(filePath);
  if (!match) return undefined;
  const patch = MYST_PATCHES.find((entry) => entry.name === match[1] && entry.file === match[2].replaceAll("\\", "/"));
  if (!patch) return undefined;
  const manifest = JSON.parse(readFileSync(path.join(filePath.slice(0, match.index + match[0].length - match[2].length), "package.json"), "utf8"));
  if (manifest.version !== patch.version) {
    throw new Error(`Review the MyST source patch for ${patch.name}@${manifest.version} (reviewed: ${patch.version})`);
  }
  const patched = patch.apply(source);
  if (patched === undefined) {
    throw new Error(`Review the MyST source patch for ${patch.name}@${patch.version}: ${patch.file} has unexpected content`);
  }
  return patched;
}

/** esbuild plugin: bundles the four packages with the patches applied in memory. */
export const mystPatchPlugin = {
  name: "myst-source-patches",
  setup(build) {
    build.onLoad({ filter: /[\\/]node_modules[\\/](?:(?:markdown-it-dollarmath|myst-to-html|markdown-it-myst)[\\/]dist[\\/][^\\/]+\.js|markdown-it[\\/]lib[\\/]rules_inline[\\/]strikethrough\.mjs)$/ }, (args) => {
      const patched = patchMystSource(args.path, readFileSync(args.path, "utf8"));
      return patched === undefined ? undefined : { contents: patched, loader: "js" };
    });
  },
};
