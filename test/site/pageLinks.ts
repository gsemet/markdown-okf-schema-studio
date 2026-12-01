import * as fs from "node:fs";
import * as path from "node:path";

import { isAbsoluteUrl } from "./siteLinks";

/** The relative links and images of a Markdown page that point at no file, read from `folder`: `line N: target`. */
export function brokenLinks(page: string, folder: string): string[] {
  const broken: string[] = [];
  for (const match of page.matchAll(/\]\(\s*<?([^()\s<>]+)>?(?:\s+"[^"]*")?\s*\)/gu)) {
    const target = match[1];
    if (isAbsoluteUrl(target)) continue;
    const file = target.replace(/[?#].*$/u, "");
    if (file && !fs.existsSync(path.resolve(folder, file))) broken.push(`line ${page.slice(0, match.index).split("\n").length}: ${target}`);
  }
  return broken;
}
