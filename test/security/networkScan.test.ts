import * as assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALLOWED_MODULES,
  disallowedModules,
  NETWORK_MODULES,
  networkFindings,
  networkGlobalCalls,
  pythonNetworkImports,
} from "./networkScan";

// The check of builtPackage.test.ts is not empty: each network use below fails it, with a message that
// names the file and the module or call.
// @tests_req SwRS-MDOKFSTUDIO-TRUST-103#S2
test("a host bundle that requires a network module or calls a network API fails the check", () => {
  for (const name of NETWORK_MODULES) {
    for (const specifier of [name, `node:${name}`]) {
      assert.deepEqual(disallowedModules(`var a=require("${specifier}");`), [specifier]);
    }
  }
  assert.deepEqual(disallowedModules(`const https = require("node:https");`), ["node:https"]);
  assert.deepEqual(disallowedModules(`await import("undici")`), ["undici"]);
  assert.match(networkFindings("extension.js", `var h=require("node:https");`).join("\n"),
    /extension\.js requires the module node:https/u);

  assert.deepEqual(networkGlobalCalls(`fetch("https://example.invalid")`), ["fetch"]);
  assert.deepEqual(networkGlobalCalls(`a=1;await fetch(url,{})`), ["fetch"]);
  assert.deepEqual(networkGlobalCalls(`globalThis.fetch(url)`), ["fetch"]);
  assert.deepEqual(networkGlobalCalls(`const s=new WebSocket(u)`), ["WebSocket"]);
  assert.deepEqual(networkGlobalCalls(`const x=new XMLHttpRequest()`), ["XMLHttpRequest"]);
  assert.match(networkFindings("renderWorker.js", `fetch(u)`).join("\n"), /renderWorker\.js calls the network API fetch/u);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-103#S2
test("a shipped Python file that imports a network module fails the check", () => {
  for (const text of [
    "import urllib.request\n",
    "import os, socket\n",
    "from http.client import HTTPSConnection\n",
    "from urllib.request import urlopen\n",
    "  import requests as r\n",
    "import xmlrpc.client\n",
  ]) {
    assert.notDeepEqual(pythonNetworkImports(text), [], text);
  }
  assert.match(networkFindings("sphinx/conf.py", "import urllib.request\n").join("\n"),
    /sphinx\/conf\.py imports the network module urllib\.request/u);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-103#S1
test("the check accepts what the shipped code does: local modules and methods named fetch", () => {
  assert.deepEqual(disallowedModules(`require("node:fs");require("vscode");require("ajv/dist/runtime/equal")`), []);
  assert.deepEqual(networkGlobalCalls(`class P{consume(){this.t=null}fetch(){return 1}}parser.fetch();this.fetch(a)`), []);
  assert.deepEqual(networkGlobalCalls(`"row|federated|fetch|field"`), []);
  assert.deepEqual(pythonNetworkImports("import argparse\nimport urllib.parse\nfrom pathlib import Path\nfrom docutils import nodes\n"), []);
  for (const name of NETWORK_MODULES) {
    assert.ok(!ALLOWED_MODULES.includes(name) && !ALLOWED_MODULES.includes(`node:${name}`), `${name} is on the allowlist`);
  }
});
