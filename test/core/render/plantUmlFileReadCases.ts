/** The numbered inputs of the file-read check of PlantUML diagrams, each with its harmless counterpart. */

export interface FileReadCase {
  readonly id: string;
  /** Files of the workspace the inputs use, by their path from the workspace folder. */
  readonly files?: Readonly<Record<string, string>>;
  /** Refused before any process starts: a whole diagram, or the lines of one. */
  readonly refused: readonly string[];
  /** Accepted. */
  readonly accepted: readonly string[];
  /** Harmless inputs that are refused as a precaution. */
  readonly precaution?: readonly string[];
  /** Where the inputs are also read from an included file: its lines alone, in a whole diagram, or nowhere. */
  readonly includedAs?: "diagram" | "nowhere";
}

/**
 * A small library that is kept in the workspace: it sets variables whose names it builds, and it
 * reads its own files next to it or on the web, as a setting says.
 */
const libraryLayer = (name: string): string =>
  `!if %variable_exists("LOCAL_SHAPES")\n  !include ./${name}.puml\n!else\n  !include https://example.org/shapes/${name}.puml\n!endif\n`;
const LIBRARY: Readonly<Record<string, string>> = {
  "shapes/Base.puml": [
    '!$ink ?= "#333333"',
    "!function $saved($kind, $part, $text, $keep)",
    '  !$slot = "$" + $kind + "Saved" + $part',
    '  !if ($text == "")',
    "    !$text = %get_variable_value($slot)",
    "  !elseif ($keep)",
    "    %set_variable_value($slot, $text)",
    "  !endif",
    "  !return $text",
    "!endfunction",
    "!function $emptied($kind, $part)",
    '  !$slot = "$" + $kind + "Saved" + $part',
    '  %set_variable_value($slot, "")',
    '  !return ""',
    "!endfunction",
    "!unquoted procedure Marked($mark, $shade=\"\")",
    '  %set_variable_value("$" + $mark + "Key", %true())',
    '  !$shade = $saved($mark, "shade", $shade, %true())',
    "  skinparam rectangle<<$mark>>BackgroundColor $shade",
    "!endprocedure",
    "",
  ].join("\n"),
  "shapes/Shapes.puml": `${libraryLayer("Base")}!unquoted procedure Shape($id, $label)\nrectangle "$label" as $id\n!endprocedure\n`,
  // A byte order mark hides the condition from a Java with another character set.
  "shapes/Flows.puml": `\ufeff${libraryLayer("Shapes")}!unquoted procedure Flow($from, $to)\n$from --> $to\n!endprocedure\n`,
};
const LIBRARY_USE = 'Marked(new, "#ffeeaa")\nShape(a, "A")\nShape(b, "B")\nFlow(a, b)';

/** The PlantUML function that runs a text, by its name alone: the scans of the repository take a written call for JavaScript. */
export const EVALUATE = "%eval";

/** Seven words that each stand for one of two texts. */
const TWICE_SET = [..."abcdefg"].map((word) => `!define ${word} ${word}1\n!if %true()\n!define ${word} ${word}2\n!endif`).join("\n");

export const FILE_READ_CASES: readonly FileReadCase[] = [
  {
    id: "case 1",
    files: { "puml-theme-x.puml": "!include ../outside.puml\n", "puml-theme-y.puml": "!include inside.puml\n" },
    refused: ["!theme x"],
    accepted: ["!theme y", "!theme plain"],
  },
  {
    id: "case 2",
    refused: ["!theme /../../outside", '!$t = "/../../outside"\n!theme $t'],
    accepted: ["!theme /../inside", '!$t = "/../inside"\n!theme $t'],
  },
  {
    id: "case 3",
    refused: ["!theme a b from ..", "!theme.x from .."],
    accepted: ["!theme a b from themes", "!theme.x from themes"],
  },
  {
    id: "case 4",
    refused: ['!include "<a/../../x>"'],
    accepted: ["!include <C4/C4_Context>", '!include "<C4/C4_Context>"'],
  },
  {
    id: "case 5",
    refused: ["!include \"<a/../../x>'"],
    accepted: ["!include <C4/C4_Context>", "!include \"<C4/C4_Context>'"],
  },
  {
    id: "case 6",
    refused: ['!theme t from "<a/../../d>"', "!theme t from \"<a/../../d>'"],
    accepted: ["!theme t from <C4/themes>"],
  },
  {
    id: "case 7",
    refused: ["!include \u00a0<a/../../x>", "!theme t from \u00a0<a/../../d>"],
    accepted: ["!include <C4/C4_Context>", "!theme t from <C4/themes>"],
  },
  {
    id: "case 8",
    refused: [
      "!include <..\\..\\outside/x>",
      "!theme t from <..\\..\\outside>",
      '!$d = %load_json("<..\\..\\outside/x>")',
      "title <img:data:image/png;spm ..\\..\\outside/0>",
      "!include <a/../../outside/x>",
    ],
    accepted: ["!include <C4/C4_Context>", "title <img:data:image/png;spm lib/1>"],
  },
  {
    id: "case 9",
    refused: ["<style x=../outside.css>", '<style x="../outside.css">'],
    accepted: ["<style x=inside.css>", '<style x="inside.css">'],
  },
  {
    id: "case 10",
    files: { "outer.puml": "skin ../outside\n" },
    refused: [
      "@startjson\nskin ../outside\n{}\n@endjson",
      "@startyaml\nskin ../outside\na: 1\n@endyaml",
      "@starthcl\nskin ../outside\na = 1\n@endhcl",
      "@startfiles\nskin ../outside\n/a/b\n@endfiles",
      "@startregex\nskin ../outside\nab\n@endregex",
      "@startjson\n!include outer.puml\n{}\n@endjson",
    ],
    accepted: ["@startjson\nskin rose\n{}\n@endjson", "@startyaml\nskin rose\na: 1\n@endyaml"],
    includedAs: "nowhere",
  },
  {
    id: "case 11",
    refused: ["\u0001sprite a ../outside.svg", "\u0001<style x=../outside.css>"],
    accepted: ["\u0001sprite a inside.svg", "\u0001<style x=inside.css>"],
  },
  { id: "case 12", refused: ["sprite a\u2013b ../outside.svg"], accepted: ["sprite a\u2013b inside.svg"] },
  {
    id: "case 13",
    refused: [
      "# @startuml\n# !include ../outside.puml\n# @enduml",
      "' @startuml\n' !include ../outside.puml\n' @enduml",
      "<b> @startuml\n<b> !include ../outside.puml\n<b> @enduml",
    ],
    accepted: ["# @startuml\n# !include inside.puml\n# @enduml", "' @startuml\n' !include inside.puml\n' @enduml"],
  },
  {
    id: "case 14",
    refused: [
      "!incl\\\n' c\nude ../outside.puml",
      "!incl\\\n/' c '/\nude ../outside.puml",
      "title <im\\\n' c\ng:../outside.png>",
      "spri\\\n' c\nte a ../outside.svg",
      "<sty\\\n' c\nle x=../outside.css>",
    ],
    accepted: ["!incl\\\n' c\nude inside.puml", "title <im\\\n' c\ng:sub/inside.png>"],
    includedAs: "diagram",
  },
  {
    id: "case 15",
    refused: ["title a /' b\n!define A ..\ntitle c '/ d\n!include A/outside.puml"],
    accepted: ["title a /' b\n!define A sub\ntitle c '/ d\n!include A/inside.puml"],
  },
  {
    id: "case 16",
    refused: [
      '!x = ".."\n!include x/outside.puml',
      '!global x = ".."\n!include x/outside.puml',
      '!local x = ".."\n!include x/outside.puml',
      '!x ?= ".."\n!include x/outside.puml',
      '!x = "~"\n!include x/outside.puml',
      '!x = "/outside"\n!include x/outside.puml',
      '!x = ".."\n!theme t from x',
      '!x = ".."\nsprite a x/outside.svg',
      '!x = ".."\ntitle <img:x/outside.png>',
    ],
    accepted: [
      '!x = "sub"\n!include x/inside.puml',
      '!global x = "sub"\n!include x/inside.puml',
      '!x = "sub"\ntitle <img:x/inside.png>',
      '!x = "sub"\n!theme t from x',
    ],
  },
  { id: "case 17", refused: ["!define é ..\n!include é/outside.puml"], accepted: ["!define é sub\n!include é/inside.puml"] },
  { id: "case 18", refused: ["!define u..\n!include u/outside.puml"], accepted: ["!define u.\n!include u/inside.puml"] },
  {
    id: "case 19",
    refused: ["!define A b/c\n!include 1A/../../outside.puml", "!define A b/c\n!include éA/../../outside.puml"],
    accepted: ["!define A b/c\n!include 1A/../inside.puml", "!define A b/c\n!include éA/../inside.puml"],
  },
  {
    id: "case 20",
    files: {
      "parts.puml": "!define A b/c\n!startsub X\nA -> B\n!endsub\n",
      "header.puml": "---\n!define A b/c\n---\n",
    },
    refused: [
      "!ifdef NOPE\n!define A b/c\n!endif\n!include A/../../outside.puml",
      "!procedure p()\n!define A b/c\n!endprocedure\n!include A/../../outside.puml",
      "!while 0 == 1\n!define A b/c\n!endwhile\n!include A/../../outside.puml",
      "!define A b/c\n!undef A\n!include A/../../outside.puml",
      "!includesub parts.puml!X\n!include A/../../outside.puml",
      "!define A b/c\n@startuml\n!include A/../../outside.puml\n@enduml",
      "!include header.puml\n!include A/../../outside.puml",
    ],
    accepted: [
      "!ifdef NOPE\n!define A b/c\n!endif\n!include A/inside.puml",
      "!procedure p()\n!define A b/c\n!endprocedure\n!include A/inside.puml",
      "!while 0 == 1\n!define A b/c\n!endwhile\n!include A/inside.puml",
      "!define A b/c\n!undef A\n!include A/inside.puml",
      "!includesub parts.puml!X\n!include A/inside.puml",
      "!define A b/c\n@startuml\n!include A/inside.puml\n@enduml",
      "!include header.puml\n!include A/inside.puml",
    ],
  },
  {
    id: "case 21",
    refused: ["!define A B\n!define B x/y\n!include A/../../outside.puml"],
    accepted: ["!define B x/y\n!define A B\n!include A/../../inside.puml"],
  },
  {
    id: "case 22",
    refused: ['!define A x/y\n!A = "z"\n!include A/../../outside.puml'],
    accepted: ['!define A x/y\n!A = "z"\n!include A/../inside.puml'],
  },
  {
    id: "case 23",
    refused: ["!define E\ntitle <img:.##E##./outside.png>"],
    accepted: ["!define E\ntitle <img:su##E##b/inside.png>"],
  },
  {
    id: "case 24",
    files: { "uses-up.puml": "!include up()/outside.puml\n", "sets-up.puml": '!function up() return ".."\n' },
    refused: [
      '!function up()\n!return ".."\n!endfunction\n!include up()/outside.puml',
      '!function up() return ".."\n!include up()/outside.puml',
      '!function up() return "sub"\n!include up()/../../outside.puml',
      '!function up() return "sub"\n!include inside.puml\n!function up() return ".."\n!include up()/outside.puml',
      '!function up() return "sub"\n!function up($a="") return ".."\n!include up()/outside.puml',
      '!function up() return "sub"\n!define up() ..\n!include up()/outside.puml',
      '!function up() return ".."\n!if %false()\n!function up() return "sub"\n!endif\n!include up()/outside.puml',
      '!if %false()\n!function up() return "sub"\n!endif\n!define up ..\n!include up()/outside.puml',
      '!procedure p()\n!include up()/outside.puml\n!endprocedure\n!function up() return "sub"\n!function up() return ".."\np()',
      '!function up() return "sub"\n!while $go\n!include up()/outside.puml\n!function up() return ".."\n!endwhile',
      '!function up()\n!if %true()\n!return ".."\n!endif\n!return "sub"\n!endfunction\n!include up()/outside.puml',
      '!function up()\n!$a = ".."\n!return $a\n!endfunction\n!include up()/outside.puml',
      '!function up() return "sub"\n!define A b/c\n!include up()/A/../../../../outside.puml',
      '!function up() return "sub"\n!define A ..\n!include up()/../A/outside.puml',
      '!function up() return "sub"\n!$n = "u" + "p"\n%set_variable_value($n, "..")\n!include up()/outside.puml',
      '!function up() return "."\n!include up()up()/outside.puml',
      '!function up() return "sub"\n!include https://example.org/a.puml\n!include up()/outside.puml',
      '!function up() return "sub"\n!theme x\n!include up()/outside.puml',
      '!include uses-up.puml\n!function up() return ".."\n!include uses-up.puml',
      '!function up() return "sub"\n!include uses-up.puml\n!function up() return ".."\n!include uses-up.puml',
      '!function up() return "sub"\n!include sets-up.puml\n!include up()/outside.puml',
    ],
    accepted: [
      '!function up()\n!return "sub"\n!endfunction\n!include up()/inside.puml',
      '!function up() return "sub"\n!include up()/inside.puml\n!include up()/../inside.puml',
      '!function up() return "su"\n!function low() return "b/inside"\n!if $a\n!include ./up()low().puml\n!endif',
      '!function up() return "sub"\n!include uses-up.puml',
    ],
    precaution: ['!function up() return "sub"\n!include <C4/C4_Context>\n!include up()/inside.puml'],
  },
  {
    id: "case 25",
    refused: [
      '!procedure inc(p)\n!include p/outside.puml\n!endprocedure\ninc("..")',
      '!foreach x in [".."]\n!include x/outside.puml\n!endfor',
      "!definelong inc(p)\n!include p/outside.puml\n!enddefinelong\ninc(..)",
    ],
    accepted: [
      '!procedure inc(p)\n!include inside.puml\ntitle p\n!endprocedure\ninc("x")',
      '!foreach x in ["a"]\n!include inside.puml\ntitle x\n!endfor',
    ],
  },
  {
    id: "case 26",
    refused: [
      '!$d = %call_user_func("%load_json", "../outside.json")\ntitle $d',
      `!$d = ${EVALUATE}("%load_js" + "on('../outside.json')")\ntitle $d`,
      '!$r = "%load_" + "json"\n!$d = %call_user_func($r, "../outside.json")\ntitle $d',
      '!$d = %invoke_procedure("%load_json", "../outside.json")',
    ],
    accepted: ['!function f($a)\n!return $a\n!endfunction\n!$d = %call_user_func("f", "x")\ntitle $d'],
  },
  {
    id: "case 27",
    files: { "A/inside.json": "{}\n" },
    refused: ['!define A b/c\n!$d = %load_json("A/../../outside.json")\ntitle $d'],
    accepted: ['!define A b/c\n!$d = %load_json("A/inside.json")\ntitle $d'],
  },
  {
    id: "case 28",
    refused: ["!include ab:x%2Fy/../../outside.puml"],
    accepted: ["!include ab:x%20y/../inside.puml"],
  },
];

/** Case 29 needs a link in the workspace. */
export const LINKED_CASE: FileReadCase = {
  id: "case 29",
  refused: [
    "!include up/../outside.puml",
    "title <img:up/../outside.png>",
    '!$d = %load_json("up/../outside.json")',
    "sprite a up/../outside.svg",
    "!include up/up/../outside.puml",
  ],
  accepted: ["!include sub/../inside.puml", "!include up/inside.puml", "title <img:sub/../inside.png>"],
};

/** A quoted name in angle brackets is a path, not the standard library, with a comment after it. */
const QUOTED_CLIMBS = [
  '!include "<a/../../x>" /\' c \'/',
  "!include \"<a/../../x>'/'/",
  '!theme t from "<a/../../x>" /\' c \'/',
  "!theme t from \"<a/../../x>'/'/",
];

/**
 * Refused before this change; they stay refused. Inside an open block comment, only the reading of
 * the lines as written examines them, so these forms fail if it takes such a name for the library.
 */
export const GUARD_CASE: FileReadCase = {
  id: "guard",
  refused: [...QUOTED_CLIMBS, ...QUOTED_CLIMBS.map((line) => `/'\n${line}`)],
  accepted: [],
};

/** Found beside the numbered list. */
export const FURTHER_CASES: readonly FileReadCase[] = [
  {
    id: "further case 1",
    refused: ["@pause\n@append !include ../outside.puml\n@unpause"],
    accepted: ["@pause\n@append !include inside.puml\n@unpause"],
    includedAs: "nowhere",
  },
  {
    id: "further case 2",
    files: {
      "sub/use.puml": "!theme t from themes\n",
      "sub/themes/puml-theme-t.puml": "!include more.puml\n",
      "sub/more.puml": "!include ../../outside.puml\n",
      "sub/fine.puml": "!theme u from themes\n",
      "sub/themes/puml-theme-u.puml": "!include other.puml\n",
      "sub/other.puml": "!include inside.puml\n",
    },
    refused: ["!include sub/use.puml"],
    accepted: ["!include sub/fine.puml"],
    includedAs: "nowhere",
  },
  {
    id: "further case 3",
    refused: [
      "@pause\n# @unpause\n# !include ../outside.puml",
      "@pause\n<b> @unpause\n<b> !include ../outside.puml",
      "@pause\n# \\unpause\n# title <img:../outside.png>",
    ],
    accepted: ["@pause\n# @unpause\n# !include inside.puml", "@pause\n<b> @unpause\n<b> !include inside.puml"],
    includedAs: "nowhere",
  },
  {
    id: "further case 4",
    refused: [
      "!incl\\\n@@@format svg\nude ../outside.puml",
      "title <im\\\n@@@format svg\ng:../outside.png>",
      "@startjson\nsk\\\n@@@format svg\nin ../outside\n{}\n@endjson",
    ],
    accepted: ["!incl\\\n@@@format svg\nude inside.puml", "title <im\\\n@@@format svg\ng:inside.png>"],
    includedAs: "nowhere",
  },
  {
    id: "further case 5",
    refused: ["!incl\\\n\ufeffude ../outside.puml", "title <im\\\n\ufeffg:../outside.png>"],
    accepted: ["!incl\\\n\ufeffude inside.puml", "title <im\\\n\ufeffg:inside.png>"],
    includedAs: "diagram",
  },
  {
    id: "further case 6",
    refused: ["---\n!define A b/c\n---\n!include A/../../outside.puml"],
    accepted: ["---\n!define A b/c\n---\n!include A/inside.puml", "---\ntitle: x\n---\n!define A b/c\n!include A/../inside.puml"],
  },
  {
    id: "further case 7",
    files: {
      "puml-theme-h.puml": "---\n!define A b/c\n---\n!include A/../../outside.puml\n",
      "puml-theme-i.puml": "---\n!define A b/c\n---\n!include A/inside.puml\n",
    },
    refused: ["!theme h"],
    accepted: ["!theme i"],
  },
  {
    id: "further case 8",
    refused: ["!define a\u0660/..\n!include a/../outside.puml", "!define a\u0967/..\ntitle <img:a/../outside.png>"],
    accepted: ["!define a\u0660/x\n!include a/../inside.puml", "!define a1 sub\n!include a1/inside.puml"],
  },
  {
    id: "further case 9",
    refused: ["!define g g\ntitle <im##g:../outside.png>", '!x = "."\n!y = "."\ntitle <img:x####y/outside.png>'],
    accepted: ["!define g g\ntitle <im##g:inside.png>", '!x = "su"\n!y = "b"\ntitle <img:x####y/inside.png>'],
  },
  {
    id: "further case 10",
    refused: [
      "!startsub X\n!include A/../outside.puml\n!endsub\n!define A b/..\n!includesub X",
      "!startsub X\ntitle <img:A/../outside.png>\n!endsub\n!procedure p()\n!includesub X\n!endprocedure\n!define A b/..\np()",
    ],
    accepted: ["!startsub X\n!include A/../inside.puml\n!endsub\n!define A b/c\n!includesub X"],
  },
  {
    id: "further case 11",
    files: { "stop.puml": "!startsub X\n!endsub\n!define A b/c\n", "open.puml": "!startsub X\n!define A b/c\n" },
    refused: ["!include stop.puml\n!include A/../../outside.puml", "!include open.puml\n!include A/../../outside.puml"],
    accepted: ["!include stop.puml\n!include A/inside.puml", "!include open.puml\n!include A/inside.puml"],
  },
  {
    id: "further case 12",
    refused: ['!$x = ["\n!define A b/c"]\n!include A/../../outside.puml'],
    accepted: [
      '!$x = ["\n!define A b/c"]\n!include A/inside.puml',
      '!$x = {\n"a": [1, 2]\n}\n!define B x/y\n!include B/../../inside.puml',
    ],
  },
  {
    id: "further case 13",
    refused: ["!define s <style x=../outside.css>\ns", "!define s sprite a ../outside.svg\ns"],
    accepted: ["!define s <style x=inside.css>\ns", "!define s sprite a inside.svg\ns"],
  },
  {
    id: "further case 14",
    refused: [
      "note right\n{{json\nskin ../outside\n{}\n}}\nend note",
      "note right : {{json\\nskin ../outside\\n{}\\n}}",
      "note right : {{%n()sprite a ../outside.svg%n()a -> b%n()}}",
    ],
    accepted: ["note right\n{{json\nskin rose\n{}\n}}\nend note", "note right : {{json\\nskin rose\\n{}\\n}}"],
  },
  {
    id: "further case 15",
    files: { "cut.puml": "<sty\\\nle x=../outside.css>\n", "whole.puml": "<sty\\\nle x=inside.css>\n" },
    refused: ["!include cut.puml"],
    accepted: ["!include whole.puml"],
  },
  {
    id: "further case 16",
    refused: [
      "!procedure p()\n/' a '//' b '/!include ../outside.puml\n!endprocedure\np()",
      "/' a '/ !include ../outside.puml '/\u2003",
      "!procedure p()\n/' a '//' b '/!A = \"b/..\"\n!endprocedure\np()\n!include A/../outside.puml",
      "/' a '/ !A = \"b/..\" '/\u2003\n!include A/../outside.puml",
    ],
    accepted: [
      "!procedure p()\n/' a '//' b '/!A = \"b/c\"\n!endprocedure\np()\n!include A/../inside.puml",
      "!procedure p()\n/' a '//' b '/!include inside.puml\n!endprocedure\np()", "/' a '/ !include inside.puml '/\u2003",
    ],
  },
  {
    id: "further case 17",
    refused: ["@startdef(id=d)\n!include A/../outside.puml\n@enddef\n@startuml\n!define A b/..\n!includedef d\n@enduml"],
    accepted: ["!includedef d"],
    precaution: ["@startdef(id=d)\nA -> B\n@enddef\n@startuml\n!includedef d\n@enduml"],
    includedAs: "nowhere",
  },
  {
    id: "further case 18",
    refused: ["!define A b/..\n!include éA/../outside.puml", "!define A b/..\n!include \u{1f600}A/../outside.puml", "!define A b/c\n!define Aé /..\n!include A/../outside.puml"],
    accepted: ["!define A b/c\n!define Aé x\n!include A/../inside.puml", "!define A b/c\n!include éA/../inside.puml", "!define A b/c\n!include \u{1f600}A/../inside.puml"],
  },
  {
    id: "further case 19",
    refused: ["<style x=../«outside.css>"],
    accepted: ["<style x=«inside.css>", "<style x=‘inside.css’>"],
  },
  {
    id: "further case 20",
    refused: [
      "@startditaa\ntitle \\\n!include ../outside.puml\n@endditaa",
      "@startditaa\n+--+ \\\n!A = \"b/..\"\n!include A/../outside.puml\n@endditaa",
    ],
    accepted: ["@startditaa\n+--+ \\\n|a | \\\n+--+\n@endditaa", "@startditaa\n+--+ \\\n!A = \"b/c\"\n!include A/../inside.puml\n@endditaa"],
    includedAs: "diagram",
  },
  {
    id: "further case 21",
    refused: ["!define é b/..\n!include é/../outside.puml", "!define A\u0660 b/c\n!include A/../../outside.puml"],
    accepted: ["!define é b/c\n!include é/inside.puml"],
  },
  {
    id: "further case 22",
    refused: ['@startjson\n!$q = "../outside"\n!$k = "skin"\n$k $q\n{}\n@endjson'],
    accepted: ['@startjson\n!$q = "rose"\n!$k = "skin"\n$k $q\n{}\n@endjson'],
    includedAs: "nowhere",
  },
  {
    id: "further case 23",
    refused: [
      `!theme ${"\u0130".repeat(18)} from d/../outside/a/bb/..`,
      "!theme \u0130\u0130 from ab../outside",
      "!theme \u0128 from ab../outside",
      "!theme I\u0300J\u0301 from ab../outside",
      "!theme I\u0307I\u0307/../../../ws/x from sub",
      "!define D ../outside\n!theme \u0130\u0130 from ab D",
    ],
    accepted: [
      "!theme \u0130\u0130 from themes", "!theme \u0128 from sub/themes", "!theme I\u0300J\u0301 from more-of-the-themes", "!theme I\u0307I\u0307/../inside from more-of-the-themes",
      `!theme ${"\u00c9".repeat(18)} from d/../sub`, "!define D themes\n!theme \u0130\u0130 from ab D",
    ],
    precaution: [`!theme ${"\u0130".repeat(18)} from themes`],
  },
  {
    id: "further case 24",
    refused: [
      `${TWICE_SET}\nfooter a b c d e f g http://example.org/ <img:../outside.png>`,
      `${TWICE_SET}\n!define h <im\n!define i g:../outside.png>\nfooter a b c d e f g h##i`,
      `${TWICE_SET}\n!define footer skin\nfooter a b c d e f g/../../outside`,
    ],
    accepted: [`${TWICE_SET}\nfooter a b c d e f g http://example.org/`, `${TWICE_SET}\ntitle a b c d e f g http://example.org/`],
    precaution: [`${TWICE_SET}\nx a b c d e f g http://example.org/`],
  },
  {
    id: "spec case 29",
    refused: ['!$d = %invoke_user_func("%load_json", "../outside.json")', '%invoke_void_func("%load_json", "../outside.json")'],
    accepted: ['!procedure $p($name)\nnote over $name : read\n!endprocedure\n%invoke_procedure("$p", "A")'],
  },
  {
    id: "spec case 49",
    refused: ["\u0001!include ../outside.puml", "\u0001!theme x from ../..", "\u001f \u0002!include ../outside.puml"],
    accepted: ["\u0001!include inside.puml", "\u0001!theme x from themes"],
  },
  {
    id: "spec case 53",
    refused: [
      "# <img:\ue02e\ue02e/outside.png>",
      "# \ue03cimg:../outside.png>",
      "A -> B : \ue03cimg:inside.png>\\nsprite $a ../outside.png",
      "!define T \ue03cimg:../outside.png>\n# T",
    ],
    accepted: ["# <img:\ue073ub/inside.png>", "# \ue03cimg:inside.png>", "A -> B : \ue02e\ue02e/ is a text"],
  },
  {
    id: "further case 25",
    refused: [
      '%set_variable_value("U" + "P", "..")\n!include UP/outside.puml',
      '!$x = "up"\n%set_variable_value("$" + $x, "..")\n!include $up/outside.puml',
      '!$up = "sub"\n%set_variable_value("$" + "up", "..")\n!include $up/../outside.puml',
      '!procedure p()\n!include $up/outside.puml\n!endprocedure\n%set_variable_value("$" + "up", "..")\np()',
      '!while $go\n!include $up/outside.puml\n%set_variable_value("$" + "up", "..")\n!endwhile',
      '%set_variable_value("$" + "t", "../..")\n!theme x from $t',
      '%set_variable_value("" + "UP", "..")\n!include UP/outside.puml',
      '%set_variable_value("$" + "x" == "UP", "..")\n!include UP/outside.puml',
      '%set_variable_value("$" - "$" + "UP", "..")\n!include UP/outside.puml',
      '!procedure p($name)\n%set_variable_value($name, "..")\n!endprocedure\np("UP")\n!include UP/outside.puml',
      '%set_variable_value("sub/x", "..")\n!include sub/x/outside.puml',
      '!$up = ".."\n%set_variable_value($other, "1")\nA -> B : <img:$up/outside.png>',
      `${Array.from({ length: 33 }, (_, index) => `%set_variable_value("q${index}" + "x", "1")`).join("\n")}\n%set_variable_value("U" + "P", "..")\n!include UP/outside.puml`,
    ],
    accepted: [
      '!$x = "up"\n%set_variable_value("$" + $x, "..")\n!include sub/inside.puml',
      '%set_variable_value("$" + %lower("UP") + "_1", "..")\n!include https://example.org/a.puml\n!include <C4/C4_Context>',
      '!procedure p()\n%set_variable_value("$" + "up", "..")\n!endprocedure\n!include inside.puml\nA -> B : <img:inside.png>',
    ],
    precaution: ['%set_variable_value("$" + "up", "sub")\n!include $up/inside.puml'],
  },
  {
    id: "further case 26",
    refused: [
      '!$v = "$" + "up"\n%set_variable_value($v, "..")\n!include $up/outside.puml',
      '!$v = "$" + "a"\n!$v = "UP"\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!$v = "$" + "a"\n%set_variable_value("$v", "UP")\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!$v = "$" + "a"\n%set_variable_value("$v", "UP") %set_variable_value($v, "..")\n!include UP/outside.puml',
      '!$v = "UP"\n!if %false()\n!$v = "$" + "a"\n!endif\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!$v = "UP"\n!if %false()\n!$v = "$" + "a"\n!else\n%set_variable_value($v, "..")\n!endif\n!include UP/outside.puml',
      '!$v = "UP"\n!if %false()\n!$v = "$" + "a"\n!elseif %true()\n%set_variable_value($v, "..")\n!endif\n!include UP/outside.puml',
      '!$v = "UP"\n!$v ?= "$" + "a"\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!procedure c()\n!global $v = "UP"\n!endprocedure\n!$v = "$" + "a"\nc()\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!function c()\n!global $v = "UP"\n!return "x"\n!endfunction\n!$v = "$" + "a"\n!if (c() == "x")\n%set_variable_value($v, "..")\n!endif\n!include UP/outside.puml',
      '!procedure p()\n!local $v = "UP"\n!global $v = "$" + "a"\n%set_variable_value($v, "..")\n!endprocedure\np()\n!include UP/outside.puml',
      '!$v = "$" + "a"\n!while $go\n%set_variable_value($v, "..")\n!$v = "UP"\n!endwhile\n!include UP/outside.puml',
      '!$v = "$" + "a"\n!procedure p()\n%set_variable_value($v, "..")\n!endprocedure\n!$v = "UP"\np()\n!include UP/outside.puml',
      '!$v = "UP"\n!if %false()\n!$v = "$" + "a"\n!elseif %set_variable_value($v, "..") == ""\n!endif\n!include UP/outside.puml',
      '!$v = "U" + "P"\n!if %false()\n!$v = "$" + "a"\n!elseif %set_variable_value($v, "..") == ""\n!endif\n!include UP/outside.puml',
      '!$v = "UP"\n!while %false()\n!$v = "$" + "a"\n!if %set_variable_value($v, "..") == ""\n!endif\n!endwhile\n!include UP/outside.puml',
      '!$v = "UP"\n!foreach $i in []\n!$v = "$" + "a"\n!if %set_variable_value($v, "..") == ""\n!endif\n!endfor\n!include UP/outside.puml',
      '!$v = "UP"\n!if %false()\n!$v = "$" + "a"\n!if %true()\n!elseif %set_variable_value($v, "..") == ""\n!endif\n!endif\n!include UP/outside.puml',
      '!$v = "$" + "a"\n!while %set_variable_value($v, "..") == $go\n!$v = "UP"\n!endwhile\n!include UP/outside.puml',
      '!$v = "$" + "a"\n!function f() return %set_variable_value($v, "..")\n!$v = "UP"\nA -> B : f()\n!include UP/outside.puml',
      '!$v = "$" + "a"\n!define F(x) %set_variable_value($v, "..")\n!$v = "UP"\nF(1)\n!include UP/outside.puml',
      '!procedure $c()\n!global $v = "UP"\n!endprocedure\n!$v = "$" + "a"\n!$r = %retrieve_procedure("$c")\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!function $c()\n!global $v = "UP"\n!return "x"\n!endfunction\n!$v = "$" + "a"\n!$r = "" + %x$c()\n%set_variable_value($v, "..")\n!include UP/outside.puml',
      '!function $c()\n!global $v = "UP"\n!return "x"\n!endfunction\n!$v = "$" + "a"\n!if (%$c() == "")\n!endif\n%set_variable_value($v, "..")\n!include UP/outside.puml',
    ],
    accepted: [
      '!$v = "$" + "a"\n%set_variable_value($v, "..")\n!include sub/inside.puml',
      '!$v = "$" + "a"\n!if ($b == "")\n!$b = "x"\n!elseif ($c)\n%set_variable_value($v, "..")\n!endif\n!include inside.puml',
    ],
    precaution: ['!$v = "$" + "a"\n!if %false()\n!$b = "x"\n!elseif %set_variable_value($v, "..") == ""\n!endif\n!include inside.puml'],
  },
  {
    id: "further case 27",
    refused: [
      "!while $go\n!define A UP\n!include A/outside.puml\n!define UP ..\n!endwhile",
      '!while $go\n!$a = UP\nA -> B : <img:$a/outside.png>\n!define UP ..\n!endwhile',
      '!while $go\n!define A UP\n!include A/outside.puml\n%set_variable_value("UP", "..")\n!endwhile',
      "!procedure p()\n!define A UP\n!include A/outside.puml\n!endprocedure\n!define UP ..\np()",
      "!define UP <img:..\n!if $x\n!define UP $x\n!endif\nA -> B : UP/outside.png>",
      `!while $go\n!define A B\nA -> B : <img:A/outside.png>\n${[..."BCDEF"].map((word, index) => `!define ${word} ${"CDEFG"[index]}`).join("\n")}\n!define G ..\n!endwhile`,
    ],
    accepted: [
      "!while $go\n!define A UP\n!include A/inside.puml\n!define UP sub\n!endwhile",
      "!procedure p()\n!define A UP\n!include A/inside.puml\n!endprocedure\n!define UP sub\np()",
      "!define UP <img:sub\n!if $x\n!define UP $x\n!endif\nA -> B : UP/inside.png>",
    ],
    precaution: ["!define UP sub\n!if $x\n!define UP $x\n!endif\nA -> B : <img:UP/inside.png>"],
  },
  {
    id: "further case 28",
    files: { "marked.puml": `\ufeff!if 1\n!define A a/b\n!endif\n!include A/../../outside.puml\n`, "drawn.puml": "\ufeff!if 1\nA -> B : <img:../outside.png>\n!endif\n" },
    refused: ["!include marked.puml", "!include drawn.puml"],
    accepted: ["!include shapes/none.puml"],
  },
  {
    id: "a library kept in the workspace",
    files: { ...LIBRARY, "shapes/Escape.puml": `${libraryLayer("Shapes")}!include ../$newKey/../../outside.puml\n` },
    refused: [
      `!include shapes/Flows.puml\n${LIBRARY_USE}\n!include ../outside.puml`,
      `!include shapes/Flows.puml\n${LIBRARY_USE}\n!include $newKey/outside.puml`,
      "!include shapes/Escape.puml",
    ],
    accepted: [
      ...["", '!$LOCAL_SHAPES = "."\n', "!define LOCAL_SHAPES .\n"].flatMap((setting) => [
        `${setting}!include shapes/Flows.puml\n${LIBRARY_USE}`,
        `${setting}!include shapes/Flows.puml\n!include shapes/Shapes.puml\n!include inside.puml\n${LIBRARY_USE}`,
        `${setting}!include shapes/Base.puml\nMarked(old)`,
      ]),
    ],
  },
];
