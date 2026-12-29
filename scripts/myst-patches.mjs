// In-memory source patches of six MyST dependencies. Nothing is written to node_modules: the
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

// markdown-it-myst 1.1.0 holds a long line for seconds in its citations rule, which takes a time that
// grows with the square of the line: its address check copies the text read so far and searches its
// last word again at each position where the rule is tried, and its citation expression, on a long key
// followed by a line break, reads the rest again for each shorter length of the key. The patch looks at
// the character first, reads each word once per inline state, and refuses a part with a line break
// before running the expression, which such a part could never match. Same tokens for every text.
// Remove it when a reviewed markdown-it-myst release reads each word once and no longer reads the rest
// of a citation again.
const CITATIONS_MARKER = "const addressWordsByState = new WeakMap();";
const CITATIONS_HEAD = [
  "        // Skip parsing inside links or URL-like contexts.",
  "        if (isLinkContext(state) || isUrlContext(state))",
  "            return false;",
  "        // const max = state.posMax;",
  "        const char = state.src.charCodeAt(state.pos);",
  "",
].join("\n");
const CITATIONS_PATCHED_HEAD = [
  "        // const max = state.posMax;",
  "        const char = state.src.charCodeAt(state.pos);",
  "        if (char != 0x40 /* @ */ && char != 0x5b /* [ */)",
  "            return false;",
  "        // Skip parsing inside links or URL-like contexts.",
  "        if (isLinkContext(state) || isUrlContext(state))",
  "            return false;",
  "",
].join("\n");
const CITATIONS_PARTS = "const parts = str.split(';').map((x) => x.match(regexes.citation));";
// The expression takes a line break in the first character of a part only.
const CITATIONS_PATCHED_PARTS =
  "const parts = str.split(';').map((x) => /[\\n\\r\\u2028\\u2029]/.test(x.slice(1)) ? null : x.match(regexes.citation));";
const CITATIONS_ADDRESS = [
  "function isUrlContext(state) {",
  "    const left = state.src.slice(0, state.pos);",
  "    if (left.length === 0)",
  "        return false;",
  "    // If the character immediately before @ is whitespace, not in URL context.",
  "    const charBefore = left[left.length - 1];",
  "    if (/\\s/.test(charBefore))",
  "        return false;",
  "    // Find the word directly before @ (from the last whitespace to the cursor).",
  "    const match = left.match(/(\\S+)$/);",
  "    if (!match)",
  "        return false;",
  "    const word = match[1];",
  "    // Autolink already closed: <...> so the @ after it is not part of the URL.",
  "    if (word.startsWith('<') && word.includes('>'))",
  "        return false;",
  "    // If the word looks like a URL, treat @ as part of the URL.",
  "    if (word.includes('://') || word.startsWith('www.'))",
  "        return true;",
  "    // Also treat domain-like patterns as URL-like (e.g. hackmd.com/@user, foo.co.uk/@path).",
  "    // Matches: one or more domain segments followed by a TLD (2+ letters) and optional path.",
  "    return /^([a-z0-9-]+\\.)+[a-z]{2,}(\\/|$)/i.test(word);",
  "}",
].join("\n");
const CITATIONS_PATCHED_ADDRESS = [
  "// Patched by scripts/myst-patches.mjs: the same answer as before at each `@` and `[`, with each word",
  "// read once. The word read at a position goes from the last whitespace to that position.",
  CITATIONS_MARKER,
  "// For each position of `src`, where the word read up to it starts.",
  "function wordStarts(src) {",
  "    const starts = new Int32Array(src.length + 1);",
  "    let start = 0;",
  "    for (let index = 0; index < src.length; index++) {",
  "        starts[index] = start;",
  "        if (/\\s/.test(src[index]))",
  "            start = index + 1;",
  "    }",
  "    starts[src.length] = start;",
  "    return starts;",
  "}",
  "// From what length read the word at `start` is closed or is an address.",
  "function addressWord(src, start) {",
  "    let end = start;",
  "    while (end < src.length && !/\\s/.test(src[end]))",
  "        end++;",
  "    const word = src.slice(start, end);",
  "    const closing = word.startsWith('<') ? word.indexOf('>') : -1;",
  "    const scheme = word.indexOf('://');",
  "    // The position read up to is before an `@` or a `[`, so it cannot be inside this domain.",
  "    const domain = /^([a-z0-9-]+\\.)+[a-z]{2,}/i.exec(word);",
  "    return {",
  "        closedFrom: closing < 0 ? Infinity : closing + 1,",
  "        addressFrom: Math.min(scheme < 0 ? Infinity : scheme + 3, word.startsWith('www.') ? 4 : Infinity),",
  "        domainLength: domain ? domain[0].length : Infinity,",
  "        path: domain !== null && word[domain[0].length] === '/',",
  "    };",
  "}",
  "function isUrlContext(state) {",
  "    let cached = addressWordsByState.get(state);",
  "    if (!cached || cached.src !== state.src) {",
  "        cached = { src: state.src, starts: wordStarts(state.src), words: new Map() };",
  "        addressWordsByState.set(state, cached);",
  "    }",
  "    const start = cached.starts[state.pos];",
  "    const length = state.pos - start;",
  "    if (length === 0)",
  "        return false;",
  "    let word = cached.words.get(start);",
  "    if (!word) {",
  "        word = addressWord(state.src, start);",
  "        cached.words.set(start, word);",
  "    }",
  "    // Autolink already closed: <...> so the @ after it is not part of the URL.",
  "    if (length >= word.closedFrom)",
  "        return false;",
  "    // The word holds `://` or starts with `www.`, or is a domain (hackmd.com, foo.co.uk) or a path of one.",
  "    return length >= word.addressFrom || length === word.domainLength || (word.path && length > word.domainLength);",
  "}",
].join("\n");

// markdown-it-footnote 4.0.0 copies the whole token list for each note it moves to the end of the
// document, which makes the step O(notes x tokens). The patch appends the tokens of the note to the
// list instead: the step has already replaced the list with a new one of its own. Same tokens.
const FOOTNOTE_COPY = "if (tokens) state.tokens = state.tokens.concat(tokens)";
const FOOTNOTE_APPEND = "if (tokens) for (const token of tokens) state.tokens.push(token)";

// myst-parser 1.8.1 builds the tree of a document and then reads it with recursive walks, before the
// renderer can cut it. The patch bounds the depth of the tree,
// without recursion, before the first walk: the rule and the number of levels of capTreeDepth and
// MAX_TREE_DEPTH (src/core/render/mystNode.ts); test/core/render/mystTreeBound.test.ts keeps them equal.
const DEPTH_MARKER = "// Patched by scripts/myst-patches.mjs: the depth of the tree is bounded before any walk.";
const DEPTH_BUILD = [
  "        tree = state.closeNode();",
  "    } while (state.stack.length);",
  "",
].join("\n");
const DEPTH_WALK = [
  "    // Remove all redundant nodes marked for removal",
  "    remove(tree, '_remove');",
  "",
].join("\n");
const DEPTH_PATCHED_WALK = [
  `    ${DEPTH_MARKER}`,
  "    for (const pending = [[tree, 0]]; pending.length;) {",
  "        const [node, depth] = pending.pop();",
  "        if (!node.children) continue;",
  "        if (depth > 600) node.children = [];",
  "        else for (const child of node.children) pending.push([child, depth + 1]);",
  "    }",
  DEPTH_WALK,
].join("\n");

/** @type {readonly { name: string; version: string; file: string; apply: (source: string) => string | undefined }[]} */
export const MYST_PATCHES = [
  { name: "markdown-it-dollarmath", version: "0.5.0", file: "dist/index.js", apply: patchImport },
  { name: "myst-to-html", version: "1.8.1", file: "dist/utils.js", apply: patchImport },
  { name: "markdown-it-myst", version: "1.1.0", file: "dist/directives.js", apply: patchTightness },
  { name: "markdown-it-myst", version: "1.1.0", file: "dist/citations.js", apply: patchCitations },
  { name: "markdown-it", version: "14.3.3", file: "lib/rules_inline/strikethrough.mjs", apply: patchStrikethrough },
  { name: "markdown-it-footnote", version: "4.0.0", file: "index.mjs", apply: patchFootnotes },
  { name: "myst-parser", version: "1.8.1", file: "dist/tokensToMyst.js", apply: patchTreeDepth },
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

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-011
function patchCitations(source) {
  const replacements = [
    [CITATIONS_HEAD, CITATIONS_PATCHED_HEAD],
    [CITATIONS_PARTS, CITATIONS_PATCHED_PARTS],
    [CITATIONS_ADDRESS, CITATIONS_PATCHED_ADDRESS],
  ];
  if (replacements.every(([original]) => source.includes(original))) {
    // A function as the replacement: a `$` of the patched code stays as written.
    return replacements.reduce((patched, [original, replacement]) => patched.replace(original, () => replacement), source);
  }
  return source.includes(CITATIONS_MARKER) ? source : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-014
function patchStrikethrough(source) {
  if (source.includes(STRIKE_MARKER)) return source;
  return source.includes(STRIKE_ORIGINAL) && source.includes("strikethrough_tokenize") ? STRIKE_PATCHED : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-011
function patchFootnotes(source) {
  if (source.includes(FOOTNOTE_COPY)) return source.replace(FOOTNOTE_COPY, FOOTNOTE_APPEND);
  return source.includes(FOOTNOTE_APPEND) ? source : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-009
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-011
function patchTreeDepth(source) {
  if (source.includes(DEPTH_MARKER)) return source;
  const original = DEPTH_BUILD + DEPTH_WALK;
  return source.includes(original) ? source.replace(original, () => DEPTH_BUILD + DEPTH_PATCHED_WALK) : undefined;
}

const TARGET = /(?:^|[\\/])node_modules[\\/](markdown-it-dollarmath|myst-to-html|myst-parser|markdown-it-myst|markdown-it-footnote|markdown-it)[\\/](dist[\\/][^\\/]+\.js|lib[\\/]rules_inline[\\/]strikethrough\.mjs|index\.mjs)$/;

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

/** esbuild plugin: bundles the six packages with the patches applied in memory. */
export const mystPatchPlugin = {
  name: "myst-source-patches",
  setup(build) {
    build.onLoad({ filter: /[\\/]node_modules[\\/](?:(?:markdown-it-dollarmath|myst-to-html|myst-parser|markdown-it-myst)[\\/]dist[\\/][^\\/]+\.js|markdown-it[\\/]lib[\\/]rules_inline[\\/]strikethrough\.mjs|markdown-it-footnote[\\/]index\.mjs)$/ }, (args) => {
      const patched = patchMystSource(args.path, readFileSync(args.path, "utf8"));
      return patched === undefined ? undefined : { contents: patched, loader: "js" };
    });
  },
};
