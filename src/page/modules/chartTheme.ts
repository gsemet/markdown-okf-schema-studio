/** The page colours a chart follows. */
export interface ChartTheme {
  readonly dark: boolean;
  readonly foreground: string;
  /** The page background, always `#rrggbb` (a light or dark fallback when the page gives none). */
  readonly background: string;
  readonly muted: string;
  readonly grid: string;
  readonly accent: string;
  readonly fontFamily: string;
  /** The body font size in px; the chart text sizes are ratios of it. */
  readonly fontSize: number;
}

const LIGHT_CATEGORIES = ["#2f6db5", "#d9822b", "#3f9a68", "#b6455f", "#7a5ab8", "#2e9aa6", "#a08a1f", "#6b7280"];
const DARK_CATEGORIES = ["#6aa7e8", "#f0a85c", "#6fcf97", "#e57a93", "#a78bda", "#5cc8d4", "#d8c35a", "#9ca3af"];

/** The share of the accent in the low end of a colour ramp (the rest is the page background). */
const RAMP_LOW_ACCENT_SHARE = 0.1;
/** The low end of a colour ramp when the background or the accent cannot be read. */
const RAMP_LOW_FALLBACK = { light: "#eef3fa", dark: "#262c35" } as const;
const BACKGROUND_FALLBACK = { light: "#ffffff", dark: "#1e1e1e" } as const;

interface Rgba {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly alpha: number;
}

/** A CSS colour as `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()` or `rgba()`; null for anything else. */
function parseColour(colour: string): Rgba | null {
  const text = colour.trim().toLowerCase();
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/u.exec(text)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
    const [red, green, blue, alpha] = [0, 2, 4, 6].map((at) => full.slice(at, at + 2))
      .map((pair) => (pair ? Number.parseInt(pair, 16) : 255));
    return { red: red!, green: green!, blue: blue!, alpha: alpha! / 255 };
  }
  const body = /^rgba?\(([^)]*)\)$/u.exec(text)?.[1];
  if (body === undefined) return null;
  const parts = body.split(/[\s,/]+/u).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return null;
  const channels = parts.map((part) => (part.endsWith("%") ? Number.parseFloat(part) * 2.55 : Number.parseFloat(part)));
  if (channels.some((value) => !Number.isFinite(value))) return null;
  const alphaPart = parts[3];
  const alpha = alphaPart === undefined ? 1 : alphaPart.endsWith("%") ? Number.parseFloat(alphaPart) / 100 : channels[3]!;
  const clamp = (value: number): number => Math.min(255, Math.max(0, value));
  return { red: clamp(channels[0]!), green: clamp(channels[1]!), blue: clamp(channels[2]!), alpha: Math.min(1, Math.max(0, alpha)) };
}

function toHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

/** `#rrggbb` of a colour that parses and is not fully transparent; null otherwise. */
function opaqueHex(colour: string): string | null {
  const parsed = parseColour(colour);
  return parsed && parsed.alpha > 0 ? toHex(parsed.red, parsed.green, parsed.blue) : null;
}

/** WCAG relative luminance, in 0..1, of a colour given as three channels in 0..255. */
function luminanceOf(red: number, green: number, blue: number): number {
  const [r, g, b] = [red, green, blue].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** True for an opaque, dark CSS colour (`rgb()`/`rgba()` as `getComputedStyle` reports it). */
function isDarkColor(color: string): boolean {
  const channels = (color.match(/[\d.]+/gu) ?? []).map(Number);
  if (channels.length < 3 || (channels.length >= 4 && channels[3] === 0)) return false;
  return luminanceOf(channels[0]!, channels[1]!, channels[2]!) < 0.18;
}

/** The body font size in px from a computed `font-size`; 13 when it is not a number above 0. */
function bodyFontSize(computed: string): number {
  const size = Number.parseFloat(computed);
  return Number.isFinite(size) && size > 0 ? size : 13;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-022
/** The chart theme of a page from the value of its CSS variables (`read` returns "" when unset). */
export function chartThemeFrom(read: (name: string) => string, backgroundColor: string, fontSize = ""): ChartTheme {
  const value = (name: string, fallback: string): string => read(name) || fallback;
  const dark = isDarkColor(backgroundColor);
  return {
    dark,
    foreground: value("--studio-editor-foreground", dark ? "#e6e6e6" : "#1f1f1f"),
    background: opaqueHex(backgroundColor) ?? (dark ? BACKGROUND_FALLBACK.dark : BACKGROUND_FALLBACK.light),
    muted: value("--studio-descriptionForeground", dark ? "#a0a0a0" : "#6b6b6b"),
    grid: value("--sphinx-preview-border", dark ? "#3c3c3c" : "#d4d4d4"),
    accent: value("--studio-textLink-foreground", dark ? "#6aa7e8" : "#2f6db5"),
    fontFamily: value("--sphinx-preview-font", "sans-serif"),
    fontSize: bodyFontSize(fontSize),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-022
/** The categorical colours of a chart: the accent of the page, then the rest of the palette. */
export function chartCategories(theme: ChartTheme): string[] {
  return [theme.accent, ...(theme.dark ? DARK_CATEGORIES : LIGHT_CATEGORIES).slice(1)];
}

/** `from` with the share `share` of `to` mixed in (`#rrggbb`); null when either cannot be read or is transparent. */
function mixColours(from: string, to: string, share: number): string | null {
  const first = parseColour(from);
  const second = parseColour(to);
  if (!first || first.alpha === 0 || !second || second.alpha === 0) return null;
  const mix = (a: number, b: number): number => a * (1 - share) + b * share;
  return toHex(mix(first.red, second.red), mix(first.green, second.green), mix(first.blue, second.blue));
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * A fill the theme's own text reads on: the background with up to `share` of `tint` mixed in, the
 * share lowered until the foreground has a contrast of 4.5:1 on the fill; the background when no
 * share does, or a colour cannot be read.
 */
export function readableTint(theme: ChartTheme, tint: string, share: number): string {
  for (let part = share; part > 0; part -= 0.05) {
    const fill = mixColours(theme.background, tint, part);
    if (fill !== null && contrastRatio(theme.foreground, fill) >= 4.5) return fill;
  }
  return theme.background;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-022
/**
 * The low end of a colour ramp: the page background mixed with the accent (`#rrggbb`). When either
 * colour cannot be read, the constant of the light or dark theme.
 */
export function rampLow(theme: ChartTheme): string {
  return mixColours(theme.background, theme.accent, RAMP_LOW_ACCENT_SHARE)
    ?? (theme.dark ? RAMP_LOW_FALLBACK.dark : RAMP_LOW_FALLBACK.light);
}

/** The WCAG contrast ratio of two colours (1 to 21); 0 when either cannot be read. */
export function contrastRatio(a: string, b: string): number {
  const first = parseColour(a);
  const second = parseColour(b);
  if (!first || !second) return 0;
  const [light, dark] = [luminanceOf(first.red, first.green, first.blue), luminanceOf(second.red, second.green, second.blue)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * The text colour (`#rrggbb`) for text drawn on `colour`: the one of white, the foreground and the
 * background of the theme with the highest contrast. A candidate that cannot be read is not one.
 */
export function labelColourOn(colour: string, theme: ChartTheme): string {
  let best = "#ffffff";
  let bestRatio = contrastRatio("#ffffff", colour);
  for (const candidate of [theme.foreground, theme.background]) {
    const hex = opaqueHex(candidate);
    const ratio = hex === null ? 0 : contrastRatio(hex, colour);
    if (ratio > bestRatio) {
      best = hex!;
      bestRatio = ratio;
    }
  }
  return best;
}
