/**
 * The sample application's full document drawn by the packed package, built by Vite and served under
 * the desktop application's CSP with no CORS header (and, for scenario 13, with no CSP): the engines,
 * the image from another origin, the schema-validated properties, an image whose first address is
 * expired and a comments sidecar that is neither shown nor read. Scenarios 3, 6, 9, 13 and 15 of the proof
 * (`just ci-embed`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { parseSidecar } from "../../src/core/comments/commentModel";
import { assertDrawnByPlugins, PLUGIN_DOCUMENT } from "../shared/mermaidPluginDrawings";
import {
  fixtureText, launchSample, openSample, type Session, TIMEOUT_MS, unexpectedProblems, waitForFullDocument,
} from "./sampleHarness";

const FIGURE = "images/figure.svg";
const count = (names: readonly string[], prefix: string): number => names.filter((name) => name.startsWith(`${prefix}-`)).length;

/** The figure of the document is drawn from `src`, loaded across origins. */
async function figureLoaded(session: Session, expectedOrigin: string | undefined): Promise<void> {
  const frame = await session.frame();
  await frame.waitForFunction(() => {
    const image = document.querySelector("img");
    return image !== null && image.complete && image.naturalWidth > 0;
  }, undefined, { timeout: TIMEOUT_MS });
  const src = await frame.getAttribute("img", "src");
  assert.ok(src !== null && (expectedOrigin === undefined ? src.startsWith("data:") : src.startsWith(`${expectedOrigin}/`)), `the figure's address: ${src?.slice(0, 60)}`);
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-043#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S3
test("scenario 3: every engine draws once, the image comes from the other origin, and the frame asks for images only", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S1
  // @tests_req SwRS-MDOKFSTUDIO-MYST-026#S1
  // @tests_req SwRS-MDOKFSTUDIO-EMBED-018#S1
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "03-full-document", { http: [FIGURE] });
    try {
      const frame = await session.create();
      await waitForFullDocument(frame);
      await figureLoaded(session, session.assets);
      await session.shot("full document drawn");

      const names = session.chunksRequested();
      for (const chunk of ["katex", "mermaid", "plantuml", "drawio", "excalidraw"]) {
        assert.equal(count(names, chunk), 1, `${chunk} is requested once: ${names.join(", ")}`);
      }
      assert.equal(count(names, "vega"), 0, "the document has no Vega figure, so its chunk is not requested");

      // The image is a request of the frame to the second origin, which sends no Access-Control header.
      const images = session.hits.filter((hit) => hit.url === `${session.assets}/${FIGURE}`);
      assert.ok(images.length >= 1 && images.every((hit) => hit.type === "image" && hit.status === 200), "the image loaded across origins");
      const headers = await (await session.page.request.get(`${session.assets}/${FIGURE}`)).headersArray();
      assert.deepEqual(headers.filter(({ name }) => name.toLowerCase().startsWith("access-control-")), [], "no CORS header on the assets origin");
      const asks = (await session.calls()).filter((call) => call.method === "url" && call.path === FIGURE);
      assert.equal(asks.length, 1, "the application is asked once for the address of the image");

      // @tests_req SwRS-MDOKFSTUDIO-EMBED-019#S3
      // @tests_req SwRS-MDOKFSTUDIO-EMBED-020#S1
      const frameRequests = session.hits.filter((hit) => hit.fromFrame);
      assert.ok(frameRequests.length > 0);
      assert.deepEqual(frameRequests.filter((hit) => hit.type !== "image" && hit.type !== "media").map((hit) => `${hit.type} ${hit.url}`), [],
        "the frame makes no request other than image and media requests");

      await frame.waitForSelector("[data-okf-badge]", { timeout: TIMEOUT_MS });
      // No policy violation while each engine draws and the schema validator runs.
      assert.deepEqual(unexpectedProblems(session.problems()), [], "no policy violation in the console");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// The schema validator of the core is an interpreter that evaluates no string, so the policy without the
// unsafe evaluation keyword does not stop it: the properties table shows the one error.
// @tests_req SwRS-MDOKFSTUDIO-EMBED-020#S3
test("scenario 3: the properties are validated against the schema under the CSP", {
  timeout: 8 * TIMEOUT_MS,
}, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "03-schema-and-policy", { http: [FIGURE] });
    try {
      const frame = await session.create();
      await waitForFullDocument(frame);
      await frame.waitForSelector("[data-okf-badge]", { timeout: TIMEOUT_MS });
      await session.shot("properties table validated");
      assert.equal(await frame.getAttribute("[data-okf-badge]", "data-okf-errors"), "1", "one error, from the value of `status`");
      assert.doesNotMatch(await frame.innerText("body"), /Schema validation failed to run/u);
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S3
test("scenario 6: an image whose address expired is asked for again and then shows", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "06-expired-image", { expired: [FIGURE] });
    try {
      const frame = await session.create();
      await figureLoaded(session, session.assets);
      await session.shot("image shown after the second address");

      const expired = session.hits.filter((hit) => hit.url.includes("/expired/"));
      assert.deepEqual(expired.map((hit) => hit.status), [410], "the first address failed once");
      assert.ok(!(await frame.getAttribute("img", "src"))!.includes("/expired/"), "the image shows the fresh address");
      const asks = (await session.calls()).filter((call) => call.method === "url" && call.path === FIGURE);
      assert.equal(asks.length, 2, "the Studio asked url() again, once");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-008#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S2
test("scenario 9: a comments sidecar next to the document shows no thread and is never read", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    // The fixture is a sidecar the Studio would show: the core accepts it, with one thread.
    const sidecar = parseSidecar(fixtureText("full.comments.json"));
    assert.deepEqual(sidecar.errors, []);
    assert.equal(sidecar.threads.length, 1);

    const session = await openSample(browser, "09-comments-sidecar", { http: [FIGURE] });
    try {
      const frame = await session.create();
      await waitForFullDocument(frame);
      await session.page.waitForTimeout(1500);
      await session.shot("document with a sidecar beside it");
      assert.equal(await frame.locator("[data-okf-comment-thread], [data-okf-comment-badge], [data-okf-comment-start]").count(), 0, "no thread is shown");
      assert.doesNotMatch(await frame.innerText("body"), /This thread lives in the sidecar/u);
      const calls = await session.calls();
      assert.ok(calls.some((call) => call.method === "read" && call.path === "_schema/note.schema.json"), "the Studio read the schema through the application's files (the text itself comes in the options)");
      assert.deepEqual(calls.filter((call) => call.path.endsWith(".comments.json")), [], "the sidecar is never asked for");
      assert.equal((await session.log()).filter((entry) => entry.kind === "change").length, 0, "nothing was written");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-020#S2
test("scenario 13: with no CSP (the web version) the same document renders the same", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "13-no-csp", { csp: false, http: [FIGURE] });
    try {
      const served = await session.page.request.get(`${session.origin}/`);
      assert.equal(served.headers()["content-security-policy"], undefined, "the server sent no policy");
      const frame = await session.create();
      await waitForFullDocument(frame);
      await figureLoaded(session, session.assets);
      await frame.waitForSelector("[data-okf-badge]", { timeout: TIMEOUT_MS });
      await session.shot("full document with no CSP");
      assert.equal(await frame.getAttribute("[data-okf-badge]", "data-okf-errors"), "1", "the properties are validated: one error");
      assert.match(await frame.innerText("body"), /status/u);
      assert.doesNotMatch(await frame.innerText("body"), /Schema validation failed to run/u, "the one error is the value of `status`, not a failed validation");
      const names = session.chunksRequested();
      for (const chunk of ["katex", "mermaid", "plantuml", "drawio", "excalidraw"]) assert.equal(count(names, chunk), 1, `${chunk} once`);
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S5
// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S5
test("scenario 15: the comments that start with a prefix the application gives stay hidden, and the list changes later", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const chipsOf = async (session: Session): Promise<number> => (await session.frame()).locator(".okf-comment").count();
    const without = await openSample(browser, "15-comments-shown");
    try {
      await without.page.selectOption("#document", "comments.md");
      await without.create();
      assert.equal(await chipsOf(without), 4, "with no list every ordinary comment has its chip");
      await without.shot("no list");
    } finally {
      await without.close();
    }
    const session = await openSample(browser, "15-hidden-comments", { hiddenComments: ["markspec:"] });
    try {
      await session.page.selectOption("#document", "comments.md");
      const frame = await session.create();
      assert.equal(await chipsOf(session), 1, "only the ordinary comment keeps its chip");
      assert.match(await frame.innerText("body"), /A paragraph between the markers\./u);
      await session.shot("created with the list");

      const chips = (wanted: number) => frame.waitForFunction((count) => document.querySelectorAll(".okf-comment").length === count, wanted, { timeout: TIMEOUT_MS });
      await session.page.fill("#hidden-comments", "");
      await session.page.click("#set-hidden-comments");
      await chips(4);
      await session.shot("empty list");
      await session.page.fill("#hidden-comments", "markspec:,a note");
      await session.page.click("#set-hidden-comments");
      await chips(0);
      await session.shot("both prefixes");
      assert.equal((await session.log()).filter((entry) => entry.kind === "change").length, 0, "nothing was written");
      assert.deepEqual(unexpectedProblems(session.problems()), [], "no policy violation in the console");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S7
test("the packed package draws with the ELK layouts and the two Mermaid plugins", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "mermaid-plugins", { http: [FIGURE] });
    try {
      const frame = await session.create();
      await waitForFullDocument(frame);
      await session.page.evaluate(async (text) => {
        const sample = (window as unknown as { __sample: { instance(name: string): { setText(text: string): Promise<void> } } }).__sample;
        await sample.instance("a").setText(text);
      }, PLUGIN_DOCUMENT);
      await assertDrawnByPlugins(frame);
      await session.shot("diagrams of the layout engine and the plugins");
      assert.deepEqual(unexpectedProblems(session.problems()), [], "no policy violation in the console");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});
