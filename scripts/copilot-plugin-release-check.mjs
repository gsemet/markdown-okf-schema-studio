#!/usr/bin/env node
/** Print the plugin tag to verify when the version or catalog source differs from the base. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const catalogPath = ".github/plugin/marketplace.json";
const name = "markdown-okf-schema-studio";
// @implements_req SwRS-MDOKFSTUDIO-DELIV-042
const base = process.argv[2];
if (!base || process.argv.length !== 3) throw new Error("Expected a base ref");

function fromBase(file) {
  return JSON.parse(execFileSync("git", ["show", `${base}:${file}`], { encoding: "utf8" }));
}

function entry(catalog) {
  const entries = catalog.plugins.filter((plugin) => plugin.name === name);
  if (entries.length !== 1) throw new Error(`Expected exactly one ${name} catalog entry`);
  return entries[0];
}

const currentPackage = JSON.parse(readFileSync("package.json", "utf8"));
const current = entry(JSON.parse(readFileSync(catalogPath, "utf8")));
const previous = entry(fromBase(catalogPath));
if (currentPackage.version !== fromBase("package.json").version
    || JSON.stringify(current.source) !== JSON.stringify(previous.source)) {
  if (typeof current.source?.ref !== "string" || !current.source.ref.startsWith("copilot-plugin-")) {
    throw new Error("A changed release must reference a plugin publication tag");
  }
  console.log(current.source.ref.slice("copilot-plugin-".length));
}
