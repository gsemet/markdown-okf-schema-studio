import { SITE_CSS, SITE_FONTS, SITE_TOKENS } from "../siteTheme";

/**
 * The cream look of the requirements site: the settings `--okfreq-*` of the okfreq page bodies, taken from the site tokens, then the frame
 * around the bodies (header controls, breadcrumb, footer, History). The stylesheet of the chunks, `viewer.css`, is linked before this one;
 * its rules weigh less than a rule with one class, so these settings win in either load order.
 */

/** Colours of the product scopes, in the order of the scopes of `requirements/config.yml`: `--okfreq-area-1` to `--okfreq-area-12`. */
export const AREA_COLOURS: readonly string[] = [
  "#c2410c", "#be185d", "#7c3aed", "#4338ca", "#1d4ed8", "#0369a1", "#0f766e", "#047857", "#4d7c0f", "#a16207", "#b45309", "#b91c1c",
];

/** Colour of the scope shown apart from the product scopes: `--okfreq-area-apart`. */
export const APART_COLOUR = "#475569";

/** The setting `--okfreq-<name>` of each site token `--<name>`, and of each font. */
function settings(): string[] {
  const named = (table: Readonly<Record<string, string>>): string[] => Object.entries(table).map(([name, value]) => `--okfreq-${name.slice(2)}:${value}`);
  return [
    ...named(SITE_TOKENS),
    ...named(SITE_FONTS),
    ...AREA_COLOURS.map((colour, index) => `--okfreq-area-${index + 1}:${colour}`),
    `--okfreq-area-apart:${APART_COLOUR}`,
    // The marker line of a code excerpt: the site's code background in place of okfreq's grey.
    // @implements_req SwRS-MDOKFSTUDIO-DELIV-001
    `--okfreq-code-mark:${SITE_TOKENS["--code-bg"]}`,
  ];
}

/** The settings of the page bodies and of the search box (an element of the class `okfreq-report` too), generated from `SITE_TOKENS` and `SITE_FONTS`, never copied by hand. They also set the width, the colours and the fonts of the use case map, its diagram and Play, which okfreq draws. */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-008
// @implements_req SwRS-MDOKFSTUDIO-DELIV-014
// @implements_req SwRS-MDOKFSTUDIO-DELIV-016
export const OKFREQ_SETTINGS_CSS = `.okfreq-report{${settings().join(";")}}`;

/** The frame: the page around a body. The old viewer's header, breadcrumb, footer and History rules, scoped to the frame. */
export const FRAME_CSS = `:root{--max:1080px}
.in,main{max-width:var(--max);margin:0 auto;padding:0 24px}
main{padding-top:36px;padding-bottom:64px}
.crumbs{order:5;flex:1 1 100%;min-width:0;display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center;padding-bottom:8px;font:13px var(--sans);color:var(--soft)}
.top .in:has(.crumbs){flex-wrap:wrap}
.crumbs a{color:inherit;text-decoration:none}.crumbs a:hover{color:var(--ink);text-decoration:underline}
.crumbs .sep{color:var(--faint)}
.crumbs [aria-current]{color:var(--ink)}
.top .btn{border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:8px;padding:6px 11px;font:13px var(--sans);cursor:pointer;white-space:nowrap}
.top .btn:hover{border-color:var(--soft)}
.top kbd{font:11px var(--mono);color:var(--soft);border:1px solid var(--line);border-radius:4px;padding:0 4px;margin-left:4px}
footer{border-top:1px solid var(--line);color:var(--soft);font-size:12.5px;padding:18px 0 28px}
/* history: the checkbox is hidden, its label is the button; retired requirements are in the page, shown by the stylesheet of the chunks once it is checked */
.hist{position:absolute;opacity:0;pointer-events:none}
.top:has(.hist:focus-visible) .hist-label{outline:2px solid var(--focus);outline-offset:2px}
.top:has(.hist:checked) .hist-label{background:var(--ink);color:var(--paper)}
.hist-label{display:inline-flex;align-items:center}
@media print{.top,footer .noprint{display:none}main{padding-top:0}}`;

/** The one stylesheet of the requirements pages after `viewer.css`: the shared site stylesheet, the settings of the bodies, the frame. */
export function requirementsSiteCss(): string {
  return `${SITE_CSS}\n${OKFREQ_SETTINGS_CSS}\n${FRAME_CSS}\n`;
}
