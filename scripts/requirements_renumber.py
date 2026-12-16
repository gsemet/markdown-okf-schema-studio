"""Renumber the requirements of the bundle under the 13 product scopes (the 2026-12 clean start).

Usage:
  requirements_renumber.py [--dry-run] [--approved-at ISO] [--root DIR]
      Apply the restructure: keep the in-force requirements, delete the retired files, give each one
      its new scope and id (numbered from 001 per tier and scope), rewrite every id of every tracked
      file but the history files, write the mapping (``requirements/id-mapping-2026-12.csv`` and
      ``.md``) and the scopes of ``requirements/config.yml``.
  requirements_renumber.py --check BASE_TRACE HEAD_TRACE MAPPING_CSV [--base-ref REF]
      Prove that nothing is lost and that every citation follows the mapping (see "Checks").
  requirements_renumber.py --apply-mapping MAPPING_CSV [--root DIR]
      Rewrite the ids and markers of another branch with a committed mapping: a safety for a branch
      already in flight, not the plan.

The rules (scope of each requirement, the six splits) are data at the top of this file; the
specification is the change request ``req-restructure``. okfreq has no rename command and
``id_policy: scope-prefix-sequence`` puts the scope token in the id, so a change of scope is a
change of id: this script is the one-time exception recorded in ``.agents/constitution.md``.

Checks (``--check``): every in-force requirement of the base maps to exactly one new id (a split to
its parts) and every in-force requirement of the head has a source; per requirement the files that
implement, test and accept it, and the marker lines per verb and fragment, are equal under the
mapping; scenario ids are equal or mapped; every id of every file tracked at both the base and the
head, read through the mapping, equals the id found at the head, except the changes listed under
"Hand changes" of the mapping file.
"""

from __future__ import annotations

import argparse
import csv
import difflib
import json
import re
import subprocess
import sys
import uuid
from dataclasses import dataclass, field
from pathlib import Path

from ruamel.yaml import YAML

PREFIX = "MDOKFSTUDIO"
ID = rf"(?:StRS|SwRS)-{PREFIX}-[A-Z]+-\d+"
# An id with an optional scenario fragment, and an optional tier/folder path in front of it.
ID_RE = re.compile(rf"(?:(?P<tier>strs|swrs)/(?P<folder>[a-z-]+)/)?(?P<kind>StRS|SwRS)-{PREFIX}-(?P<token>[A-Z]+)-(?P<num>\d+)(?P<frag>#S\d+)?")
MARKER_RE = re.compile(rf"@(?P<verb>implements|tests|accepts)_req\s+(?P<id>{ID})(?P<frag>#S\d+)?")
LIFECYCLE_RETIRED = {"superseded", "deprecated"}
GENERATED_LISTS = ("derived_by", "supersedes", "implemented_in_files", "tested_in_files", "accepted_in_files")
RELATIONS = ("derives_from", "depends_on", "relates_to")
HISTORY = ("CHANGELOG.md", "docs/releases-notes/", "requirements/tiers/log.md", "requirements/id-mapping-2026-12.csv", "requirements/id-mapping-2026-12.md")
LINKS_START = "<!-- okf:links:start -->"
LINKS_END = "<!-- okf:links:end -->"

OLD_ORDER = ["rendering-core", "code-blocks", "gfm", "myst", "diagrams", "frontmatter-schema", "frontmatter-editing", "layout-width", "theme-zoom", "toolbar-navigation", "block-editing", "palette-slash", "table-editing", "review-annotations", "lifecycle-sync", "trust-security"]
DEFAULT_NEW = {
    "rendering-core": "preview", "code-blocks": "gfm", "gfm": "gfm", "myst": "myst", "diagrams": "diagrams",
    "frontmatter-schema": "frontmatter", "frontmatter-editing": "frontmatter", "layout-width": "preview",
    "theme-zoom": "preview", "toolbar-navigation": "preview", "block-editing": "editing", "palette-slash": "editing",
    "table-editing": "tables", "review-annotations": "review", "lifecycle-sync": "workspace", "trust-security": "trust",
}
TOKENS = {
    "gfm": "GFM", "markdown-extensions": "MDEXT", "myst": "MYST", "diagrams": "DIAG", "frontmatter": "FM", "preview": "PREVIEW",
    "editing": "EDIT", "tables": "TABLE", "review": "REVIEW", "workspace": "WORK", "trust": "TRUST", "embed": "EMBED", "delivery": "DELIV",
}


def _ids(tier: str, token: str, numbers: str) -> list[str]:
    """``"080-087,090"`` -> the ids ``<tier>-MDOKFSTUDIO-<token>-080`` ..."""
    out: list[str] = []
    for part in numbers.split(","):
        low, _, high = part.partition("-")
        for n in range(int(low), int(high or low) + 1):
            out.append(f"{tier}-{PREFIX}-{token}-{n:03d}")
    return out


def _moves() -> dict[str, tuple[str, str, str]]:
    moves: dict[str, tuple[str, str, str]] = {}

    def put(ids: list[str], scope: str, kind: str, sentence: str) -> None:
        for i in ids:
            moves[i] = (scope, kind, sentence)

    why_site = "a project requirement (the requirements site) is in delivery, never in a product scope"
    why_release = "a project requirement (release, CI, checks) is in delivery, never in a product scope"
    why_skill = "a project requirement (the writing skill, the agent plugin) is in delivery"
    put(_ids("StRS", "CORE", "006"), "delivery", "named move", why_skill)
    put(_ids("StRS", "CORE", "007"), "delivery", "named move", why_release)
    put(_ids("StRS", "CORE", "008"), "delivery", "named move", why_site)
    put(_ids("SwRS", "CORE", "069,080-087,091-093,095,096,098,100,101"), "delivery", "named move", why_site)
    put(_ids("SwRS", "CORE", "090"), "delivery", "named move", "the requirements lint is a project check that derives from StRS-TRUST-014 like CORE-087; the list of the specification omitted it, its rule (a process requirement is in delivery) names it")
    put(_ids("SwRS", "CORE", "075,076,078,094,097,099"), "delivery", "named move", why_release)
    put(_ids("SwRS", "CORE", "073,074"), "delivery", "named move", why_skill)
    put(_ids("SwRS", "TRUST", "074,075,092-095"), "delivery", "named move", "packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy")
    put(_ids("SwRS", "LIFE", "216,217"), "delivery", "named move", why_release)
    why_embed = "part of the Studio embedded in a web application: the host contract and what it shows"
    put(_ids("StRS", "LIFE", "025"), "embed", "named move", why_embed)
    put(_ids("SwRS", "CORE", "102-104"), "embed", "named move", why_embed)
    put(_ids("SwRS", "TRUST", "098-101"), "embed", "named move", why_embed)
    put(_ids("SwRS", "TOOLBAR", "139"), "embed", "named move", why_embed)
    put(_ids("SwRS", "BLOCK", "287-289"), "embed", "named move", why_embed)
    put(_ids("SwRS", "REVIEW", "256"), "embed", "named move", why_embed)
    put(_ids("SwRS", "LIFE", "204-215"), "embed", "named move", why_embed)
    mdext = "the Studio's own syntax, not valid GitHub Flavored Markdown: {}"
    put(_ids("SwRS", "GFM", "034"), "markdown-extensions", "named move", mdext.format("coloured spans"))
    put(_ids("SwRS", "GFM", "040"), "markdown-extensions", "named move", mdext.format("the radio list"))
    put(_ids("SwRS", "GFM", "041"), "markdown-extensions", "named move", mdext.format("choosing an option of a radio list"))
    put(_ids("StRS", "GFM", "005"), "markdown-extensions", "named move", mdext.format("the radio use case"))
    put(_ids("StRS", "GFM", "003"), "editing", "named move", "the use case of ticking a checkbox is what the Studio does with a GFM construct (an editing behaviour)")
    cm = "specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: {}"
    put(_ids("SwRS", "CORE", "088"), "gfm", "commonmark rendering", cm.format("CommonMark constructs in every palette mode and in a long document"))
    put(_ids("SwRS", "CORE", "077"), "gfm", "commonmark rendering", cm.format("the tints of a rendered table (kept in gfm with the pipe table it styles; a display style, read in the PR)"))
    put(_ids("SwRS", "CORE", "028"), "gfm", "commonmark rendering", cm.format("body text, headings, lists and block quotes"))
    put(_ids("SwRS", "CORE", "034"), "gfm", "commonmark rendering", cm.format("long words, URLs, identifiers and CJK text in the column"))
    put(_ids("SwRS", "CORE", "041"), "gfm", "commonmark rendering", cm.format("right-to-left text and the automatic direction of blocks"))
    put(_ids("SwRS", "CORE", "089"), "gfm", "commonmark rendering", cm.format("inline code"))
    put(_ids("SwRS", "CODE", "014"), "myst", "code construct", "the code directive (file name or caption) is MyST")
    for i in _ids("SwRS", "CODE", "001,007,008,017,019,040") + _ids("StRS", "CODE", "004"):
        put([i], "gfm", "code construct", "the rendering, highlighting or copy of a fenced code block: a GFM construct")
    return moves


# Splits (Q8, Q17, Q20, 25b, 26): old id -> the scope of each part, the first part first.
SPLIT_SCOPES = {
    f"StRS-{PREFIX}-GFM-002": ["gfm", "markdown-extensions"],
    f"SwRS-{PREFIX}-GFM-009": ["gfm", "markdown-extensions"],
    f"SwRS-{PREFIX}-GFM-016": ["gfm", "markdown-extensions"],
    f"SwRS-{PREFIX}-GFM-021": ["editing", "markdown-extensions"],
    f"StRS-{PREFIX}-CODE-001": ["gfm", "myst"],
    f"SwRS-{PREFIX}-CODE-039": ["preview", "myst"],
}
# Scenario routing of a split: old scenario -> [(part index, new scenario)]. A scenario absent from the table
# stays in the first part under its id. A scenario whose rows go to both parts is listed for both.
SPLIT_SCENARIOS: dict[str, dict[str, list[tuple[int, str]]]] = {
    f"StRS-{PREFIX}-GFM-002": {"S1": [(0, "S1")], "S2": [(0, "S2")]},
    f"SwRS-{PREFIX}-GFM-009": {"S1": [(0, "S1")], "S2": [(0, "S2")], "S3": [(0, "S3")], "S4": [(1, "S1")], "S5": [(1, "S2")],
                              "S6": [(0, "S6"), (1, "S3")], "S7": [(0, "S7")], "S8": [(0, "S8")], "S9": [(0, "S9"), (1, "S4")],
                              "S10": [(0, "S10")], "S11": [(0, "S11")]},
    f"SwRS-{PREFIX}-GFM-016": {"S1": [(0, "S1"), (1, "S1")], "S2": [(0, "S2"), (1, "S2")], "S3": [(0, "S3")], "S4": [(0, "S4"), (1, "S3")],
                              "S5": [(1, "S4")], "S6": [(0, "S6"), (1, "S5")]},
    f"SwRS-{PREFIX}-GFM-021": {"S1": [(0, "S1")], "S2": [(1, "S1")], "S3": [(0, "S3")], "S4": [(0, "S4")], "S5": [(0, "S5")],
                              "S6": [(0, "S6")], "S7": [(0, "S7")], "S8": [(0, "S8")]},
    f"StRS-{PREFIX}-CODE-001": {"S1": [(0, "S1")], "S2": [(0, "S2")]},
    f"SwRS-{PREFIX}-CODE-039": {"S1": [(0, "S1")], "S2": [(0, "S2")], "S3": [(0, "S3")], "S4": [(1, "S1")], "S5": [(1, "S2")], "S6": [(1, "S3")]},
}
# Relations decided by the specification: (old id, part) -> relation key -> ("replace", {old ref: (old ref, part)}) or ("add", [(old ref, part)]).
RELATION_RULES: dict[tuple[str, int], dict[str, tuple[str, object]]] = {
    (f"SwRS-{PREFIX}-GFM-016", 0): {"derives_from": ("replace", {f"StRS-{PREFIX}-GFM-003": (f"StRS-{PREFIX}-GFM-002", 0)}),
                                    "relates_to": ("add", [(f"SwRS-{PREFIX}-GFM-021", 0), (f"SwRS-{PREFIX}-GFM-021", 1)])},
    (f"SwRS-{PREFIX}-GFM-016", 1): {"derives_from": ("replace", {f"StRS-{PREFIX}-GFM-003": (f"StRS-{PREFIX}-GFM-003", 0)}),
                                    "relates_to": ("add", [(f"SwRS-{PREFIX}-GFM-016", 0), (f"SwRS-{PREFIX}-GFM-021", 0)])},
    (f"SwRS-{PREFIX}-GFM-021", 0): {"relates_to": ("add", [(f"SwRS-{PREFIX}-GFM-021", 1), (f"SwRS-{PREFIX}-GFM-016", 0)])},
    (f"SwRS-{PREFIX}-GFM-021", 1): {"depends_on": ("add", [(f"SwRS-{PREFIX}-GFM-021", 0)]),
                                    "relates_to": ("add", [(f"SwRS-{PREFIX}-GFM-021", 0), (f"SwRS-{PREFIX}-GFM-016", 0)])},
    (f"StRS-{PREFIX}-GFM-003", 0): {"depends_on": ("add", [(f"SwRS-{PREFIX}-GFM-016", 0)])},
    (f"SwRS-{PREFIX}-CODE-039", 0): {"relates_to": ("add", [(f"SwRS-{PREFIX}-CODE-039", 1)])},
    (f"SwRS-{PREFIX}-CODE-039", 1): {"relates_to": ("add", [(f"SwRS-{PREFIX}-CODE-039", 0)])},
}
# A citation of a retired id the script cannot resolve alone: old retired id -> old in-force id (chosen by hand).
HAND_RETIRED: dict[str, str] = {
    # Retired ids cited in prose whose successor list has several entries: the owner-visible
    # choice is listed under "Hand changes" in the mapping.
    "StRS-MDOKFSTUDIO-MYST-001": "StRS-MDOKFSTUDIO-MYST-015",
    "SwRS-MDOKFSTUDIO-BLOCK-258": "SwRS-MDOKFSTUDIO-BLOCK-260",
    "SwRS-MDOKFSTUDIO-BLOCK-012": "SwRS-MDOKFSTUDIO-BLOCK-260",
}


@dataclass
class Req:
    old_id: str
    path: Path
    text: str
    fm: dict
    lifecycle: str
    scope: str
    tier: str
    number: int
    uuid: str
    title: str


@dataclass
class Part:
    old_id: str
    index: int
    new_id: str
    new_scope: str
    kind: str
    sentence: str


@dataclass
class Mapping:
    parts: dict[str, list[Part]] = field(default_factory=dict)
    # (old id, old scenario) -> [(part index, new scenario)]
    scen: dict[tuple[str, str], list[tuple[int, str]]] = field(default_factory=dict)
    retired: dict[str, list[str]] = field(default_factory=dict)  # retired id -> its superseded_by
    folders: dict[str, str] = field(default_factory=dict)  # new scope -> folder
    old_folder: dict[str, str] = field(default_factory=dict)  # old id -> old folder

    def new_ids(self, old: str) -> list[str]:
        return [p.new_id for p in self.parts[old]]


def split_id(value: str) -> tuple[str, str, str]:
    m = re.fullmatch(rf"(StRS|SwRS)-{PREFIX}-([A-Z]+)-(\d+)", value)
    assert m, value
    return m.group(1), m.group(2), m.group(3)


def number_of(value: str) -> int:
    return int(split_id(value)[2])


def parse_text(text: str) -> tuple[str, str]:
    m = re.match(r"---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
    if not m:
        raise ValueError("no frontmatter")
    return m.group(1), text[m.end():]


def load_requirements(root: Path) -> dict[str, Req]:
    loader = YAML(typ="safe")
    reqs: dict[str, Req] = {}
    for path in sorted((root / "requirements/tiers").glob("*/*/*.md")):
        if PREFIX not in path.name:
            continue
        text = path.read_text(encoding="utf-8")
        fm_text, _ = parse_text(text)
        fm = loader.load(fm_text)
        tier, token, num = split_id(fm["id"])
        reqs[fm["id"]] = Req(fm["id"], path, text, fm, fm["req_lifecycle"], fm["scope"], tier, int(num), str(fm["uuid"]), str(fm["title"]))
    return reqs


def build_mapping(reqs: dict[str, Req], moves: dict[str, tuple[str, str, str]] | None = None, splits: dict[str, list[str]] | None = None) -> Mapping:
    moves = _moves() if moves is None else moves
    splits = SPLIT_SCOPES if splits is None else splits
    m = Mapping()
    counters: dict[tuple[str, str], int] = {}
    inforce = [r for r in reqs.values() if r.lifecycle not in LIFECYCLE_RETIRED]
    inforce.sort(key=lambda r: (OLD_ORDER.index(r.scope), r.tier != "StRS", r.number))
    for r in reqs.values():
        if r.lifecycle in LIFECYCLE_RETIRED:
            m.retired[r.old_id] = list(r.fm.get("superseded_by") or [])
    for r in inforce:
        m.old_folder[r.old_id] = r.scope
        if r.old_id in splits:
            scopes = splits[r.old_id]
            kinds = [("split", f"part {i + 1} of {len(scopes)} of a split requirement") for i in range(len(scopes))]
        else:
            new_scope, kind, sentence = moves.get(r.old_id, (DEFAULT_NEW[r.scope], "default", ""))
            scopes, kinds = [new_scope], [(kind, sentence)]
        m.parts[r.old_id] = []
        for i, scope in enumerate(scopes):
            key = (r.tier, scope)
            counters[key] = counters.get(key, 0) + 1
            new_id = f"{r.tier}-{PREFIX}-{TOKENS[scope]}-{counters[key]:03d}"
            m.parts[r.old_id].append(Part(r.old_id, i, new_id, scope, *kinds[i]))
            m.folders[scope] = scope
        declared = [s["id"] for s in (r.fm.get("scenarios") or [])]
        for s in declared:
            if r.old_id in splits:
                route = SPLIT_SCENARIOS.get(r.old_id, {}).get(s, [(0, s)])
            else:
                route = [(0, s)]
            m.scen[(r.old_id, s)] = route
    return m


def moves_missing(reqs: dict[str, Req]) -> list[str]:
    """Ids of the named moves that are not in force (a typo or a retired id in the rules)."""
    return sorted(i for i in _moves() if i not in reqs or reqs[i].lifecycle in LIFECYCLE_RETIRED)


# --------------------------------------------------------------------------------------- rewriting


@dataclass
class Event:
    kind: str  # retired | retired-unresolved | split-nofragment | split-multi | unknown
    path: str
    line: int
    old: str
    new: str = ""


def resolve_retired(m: Mapping, old: str) -> str | None:
    """The in-force id a retired id leads to by ``superseded_by``, when each step has exactly one."""
    if old in HAND_RETIRED:
        return HAND_RETIRED[old]
    seen = set()
    cur = old
    while cur in m.retired:
        if cur in seen:
            return None
        seen.add(cur)
        nxt = m.retired[cur]
        if len(nxt) != 1:
            return None
        cur = nxt[0]
    return cur if cur in m.parts else None


def rewrite_text(text: str, m: Mapping, path: str, events: list[Event]) -> str:
    """Replace every old id with its new id in one pass (the six reused tokens make a second pass wrong)."""

    def repl(mo: re.Match[str]) -> str:
        old = f"{mo.group('kind')}-{PREFIX}-{mo.group('token')}-{mo.group('num')}"
        frag = mo.group("frag") or ""
        line = text.count("\n", 0, mo.start()) + 1
        target = old
        if old not in m.parts:
            if old in m.retired:
                target = resolve_retired(m, old) or ""
                if not target:
                    events.append(Event("retired-unresolved", path, line, old))
                    return mo.group(0)
                events.append(Event("retired", path, line, old, target))
                frag = ""
            else:
                events.append(Event("unknown", path, line, old))
                return mo.group(0)
        parts = m.parts[target]
        if len(parts) == 1:
            part = parts[0]
            nfrag = frag
            if frag and (target, frag[1:]) in m.scen:
                nfrag = "#" + m.scen[(target, frag[1:])][0][1]
        else:
            if frag and (target, frag[1:]) in m.scen:
                routes = m.scen[(target, frag[1:])]
                part, nfrag = parts[routes[0][0]], "#" + routes[0][1]
                if len(routes) > 1:
                    events.append(Event("split-multi", path, line, old + frag, " + ".join(parts[i].new_id + "#" + s for i, s in routes)))
            else:
                part, nfrag = parts[0], ""
                events.append(Event("split-nofragment", path, line, old + frag, part.new_id))
        folder = m.folders[part.new_scope]
        prefix = f"{mo.group('tier')}/{folder}/" if mo.group("tier") else ""
        return f"{prefix}{part.new_id}{nfrag}"

    return ID_RE.sub(repl, text)


# ------------------------------------------------------------------------------ requirement files


def list_block(key: str, items: list[str]) -> str:
    return f"{key}: []\n" if not items else f"{key}:\n" + "".join(f"- {i}\n" for i in items)


def replace_key(fm_text: str, key: str, block: str, after: tuple[str, ...] = ()) -> str:
    """Replace the top-level ``key`` (its line and its continuation lines) by ``block``; add it when absent."""
    lines = fm_text.split("\n")
    out: list[str] = []
    i, done = 0, False
    while i < len(lines):
        line = lines[i]
        if re.match(rf"{re.escape(key)}:", line):
            j = i + 1
            while j < len(lines) and (lines[j].startswith(" ") or lines[j].startswith("- ")):
                j += 1
            if block.strip():
                out.extend(block.rstrip("\n").split("\n"))
            i, done = j, True
            continue
        out.append(line)
        i += 1
    if not done and block.strip():
        pos = len(out)
        for a in after:
            for k, line in enumerate(out):
                if re.match(rf"{re.escape(a)}:", line):
                    j = k + 1
                    while j < len(out) and (out[j].startswith(" ") or out[j].startswith("- ")):
                        j += 1
                    pos = j
                    break
            else:
                continue
            break
        out[pos:pos] = block.rstrip("\n").split("\n")
    return "\n".join(out)


def scenario_entries(fm_text: str) -> list[list[str]]:
    lines = fm_text.split("\n")
    out: list[list[str]] = []
    inside = False
    for line in lines:
        if line.startswith("scenarios:"):
            inside = True
            continue
        if inside:
            if line.startswith("- id:"):
                out.append([line])
            elif line.startswith("  ") and out:
                out[-1].append(line)
            else:
                inside = False
    return out


def filter_blocks(body: str, tier: str, keep: list[tuple[str, str]], renumber: bool = True) -> str:
    """Keep the scenario (SwRS) or path (StRS) blocks listed in ``keep`` as (old id, new id), in body order."""
    head_re = re.compile(r"^### Scenario (S\d+)\b" if tier == "SwRS" else r"^#### Path (S\d+)\b", re.M)
    end_re = re.compile(r"^(### |#### |<!-- okf:links:start -->)" if tier == "StRS" else r"^(### |<!-- okf:links:start -->)", re.M)
    matches = list(head_re.finditer(body))
    if not matches:
        return body
    blocks: list[tuple[str, str]] = []
    last_end = matches[0].start()
    for k, mo in enumerate(matches):
        nxt = end_re.search(body, mo.end())
        end = nxt.start() if nxt else len(body)
        blocks.append((mo.group(1), body[mo.start():end]))
        last_end = max(last_end, end)
    wanted = {old: new for old, new in keep}
    chosen = []
    for old, block in blocks:
        if old in wanted:
            new = wanted[old]
            chosen.append(re.sub(rf"^({'### Scenario' if tier == 'SwRS' else '#### Path'}) {old}\b", rf"\1 {new}", block, count=1, flags=re.M) if renumber else block)
    return body[: matches[0].start()] + "".join(chosen) + body[last_end:]


def build_file(r: Req, part: Part, m: Mapping, events: list[Event], approved_at: str | None, strip_links: bool = True) -> str:
    fm_text, body = parse_text(r.text)
    for key in GENERATED_LISTS:  # regenerated by okfreq: drop them, they would cite retired ids
        if key in r.fm:
            fm_text = replace_key(fm_text, key, f"{key}: []\n")
    fm_text = replace_key(fm_text, "verified", "") if "verified" in r.fm else fm_text
    fm_text = rewrite_text(fm_text, m, r.path.as_posix(), [])  # ids in free text; the relations are rebuilt below
    n_parts = len(m.parts[r.old_id])
    path = f"{r.path.as_posix()}"
    # relations (scope-aware for a parent that is itself split)
    rules = RELATION_RULES.get((r.old_id, part.index), {})
    for key in RELATIONS:
        refs = list(r.fm.get(key) or [])
        rule = rules.get(key)
        resolved: list[str] = []
        replace = rule[1] if rule and rule[0] == "replace" else {}
        for ref in refs:
            if ref in replace:
                ref_old, idx = replace[ref]
                resolved.append(m.parts[ref_old][idx].new_id)
                continue
            target = ref
            if ref not in m.parts:
                target = resolve_retired(m, ref) or ""
                if not target:
                    events.append(Event("retired-unresolved", path, 0, ref))
                    continue
                events.append(Event("retired", path, 0, ref, target))
            parts = m.parts[target]
            pick = next((p for p in parts if p.new_scope == part.new_scope), parts[0])
            resolved.append(pick.new_id)
        if rule and rule[0] == "add":
            for ref_old, idx in rule[1]:
                resolved.append(m.parts[ref_old][idx].new_id)
        resolved = list(dict.fromkeys(resolved))
        if key in r.fm or resolved:
            fm_text = replace_key(fm_text, key, list_block(key, resolved), after=("depends_on", "derives_from") if key == "relates_to" else ())
    fm_text = re.sub(r"^id: .*$", f"id: {part.new_id}", fm_text, count=1, flags=re.M)
    fm_text = re.sub(r"^scope: .*$", f"scope: {part.new_scope}", fm_text, count=1, flags=re.M)
    if part.index > 0:
        new_uuid = str(uuid.uuid5(uuid.NAMESPACE_URL, f"markdown-okf-schema-studio/requirements-2026-12/{r.uuid}/{part.index}"))
        fm_text = re.sub(r"^uuid: .*$", f"uuid: {new_uuid}", fm_text, count=1, flags=re.M)
    if r.lifecycle == "approved" and approved_at:
        fm_text = re.sub(r"^approved_at: .*$", f"approved_at: '{approved_at}'", fm_text, count=1, flags=re.M)
    # scenarios and paths of a split
    if n_parts > 1:
        keep: list[tuple[str, str]] = []
        for (old, scen), route in m.scen.items():
            if old != r.old_id:
                continue
            keep += [(scen, ns) for pi, ns in route if pi == part.index]
        entries = scenario_entries(fm_text)
        new_entries = []
        for entry in entries:
            old_s = entry[0].split(":", 1)[1].strip()
            for old, new in keep:
                if old == old_s:
                    new_entries.append("\n".join([f"- id: {new}"] + entry[1:]))
        block = "scenarios:\n" + "\n".join(new_entries) + "\n" if new_entries else "scenarios: []\n"
        fm_text = replace_key(fm_text, "scenarios", block)
        body = filter_blocks(body, r.tier, keep)
    if strip_links and LINKS_START in body:
        body = body[: body.index(LINKS_START)].rstrip("\n") + "\n"
    new_body = rewrite_text(body, m, path, events)
    return f"---\n{fm_text}\n---\n{new_body}"


# ------------------------------------------------------------------------------------------ files


def git(root: Path, *args: str) -> str:
    out = subprocess.run(["git", "-C", str(root), *args], capture_output=True, check=True)
    return out.stdout.decode("utf-8", "replace")


def tracked_with_ids(root: Path) -> list[str]:
    res = subprocess.run(["git", "-C", str(root), "grep", "-lE", f"(StRS|SwRS)-{PREFIX}-", "--", "."], capture_output=True)
    return [p for p in res.stdout.decode().splitlines() if p]


def is_history(path: str) -> bool:
    return any(path == h or (h.endswith("/") and path.startswith(h)) for h in HISTORY)


def is_requirement_file(path: str) -> bool:
    return bool(re.match(r"requirements/tiers/(strs|swrs)/", path))  # the folder indexes are regenerated by okfreq


def other_files(root: Path) -> list[str]:
    return [p for p in tracked_with_ids(root) if not is_history(p) and not is_requirement_file(p)]


def apply_to_other_files(root: Path, m: Mapping, events: list[Event], dry: bool) -> int:
    changed = 0
    for rel in other_files(root):
        path = root / rel
        raw = path.read_bytes()
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            continue
        new = rewrite_text(text, m, rel, events)
        if new != text:
            changed += 1
            if not dry:
                path.write_bytes(new.encode("utf-8"))
    return changed


def scope_dirs(root: Path, m: Mapping, reqs: dict[str, Req]) -> dict[str, tuple[list[str], list[str]]]:
    loader = YAML(typ="safe")
    cfg = loader.load((root / "requirements/config.yml").read_text(encoding="utf-8"))
    old = cfg["scopes"]
    out: dict[str, tuple[list[str], list[str]]] = {}
    for old_id, parts in m.parts.items():
        for p in parts:
            src, tst = out.setdefault(p.new_scope, ([], []))
            o = old[reqs[old_id].scope]
            for d in o["source_dirs"]:
                if d not in src:
                    src.append(d)
            for d in o["test_dirs"]:
                if d not in tst:
                    tst.append(d)
    return out


def write_config(root: Path, dirs: dict[str, tuple[list[str], list[str]]]) -> None:
    path = root / "requirements/config.yml"
    text = path.read_text(encoding="utf-8")
    head = text[: text.index("scopes:")]
    lines = ["scopes:"]
    for scope in TOKENS:
        src, tst = dirs.get(scope, (["src", "sphinx"], ["test", "sphinx/tests"]))
        lines.append(f"  {scope}:")
        lines.append(f"    id_token: {TOKENS[scope]}")
        lines.append(f"    folder: {scope}")
        lines.append("    source_dirs:")
        lines += [f"      - {d}" for d in src]
        lines.append("    test_dirs:")
        lines += [f"      - {d}" for d in tst]
    path.write_text(head + "\n".join(lines) + "\n", encoding="utf-8", newline="\n")


# ----------------------------------------------------------------------------------------- mapping


def csv_rows(m: Mapping, reqs: dict[str, Req]) -> list[list[str]]:
    rows: list[list[str]] = []
    for old_id, parts in m.parts.items():
        r = reqs[old_id]
        for p in parts:
            reason = p.kind if not p.sentence else f"{p.kind}: {p.sentence}"
            rows.append([old_id, "", p.new_id, "", r.scope, p.new_scope, reason])
        if len(parts) > 1:
            for (old, scen), route in m.scen.items():
                if old != old_id:
                    continue
                for pi, ns in route:
                    p = parts[pi]
                    rows.append([old_id, scen, p.new_id, ns, r.scope, p.new_scope, "split"])
    return rows


def write_mapping(root: Path, m: Mapping, reqs: dict[str, Req], events: list[Event], hand_text: str) -> None:
    rows = csv_rows(m, reqs)
    with (root / "requirements/id-mapping-2026-12.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["old_id", "old_scenario", "new_id", "new_scenario", "old_scope", "new_scope", "reason"])
        w.writerows(rows)

    def short(i: str) -> str:
        return i.replace(f"-{PREFIX}-", "-")

    out = ["# Requirement id mapping, December 2026", "",
           "The one-time clean start of the requirements: the retired requirement files were deleted, the in-force ones were",
           "moved to 13 product scopes and renumbered from 001 per tier and scope (the old tokens GFM, MYST, DIAG, TABLE, REVIEW and",
           "TRUST are reused, so an old id such as `SwRS-MDOKFSTUDIO-GFM-001` may now name another requirement).",
           "Read an old id of the log, the changelog, the release notes, an issue or a pull request through the table below.",
           "The machine-readable twin is [id-mapping-2026-12.csv](id-mapping-2026-12.csv). Ids are shortened here: read",
           f"`StRS-GFM-002` as `StRS-{PREFIX}-GFM-002`.", "",
           "## Requirements", "",
           "| Old id | Title | Old scope | New id | New scope | Reason |", "| --- | --- | --- | --- | --- | --- |"]
    for old_id, parts in m.parts.items():
        r = reqs[old_id]
        for p in parts:
            reason = p.kind if not p.sentence else f"{p.kind}: {p.sentence}"
            out.append(f"| {short(old_id)} | {r.title.replace('|', '/')} | {r.scope} | {short(p.new_id)} | {p.new_scope} | {reason} |")
    out += ["", "## Scenarios of the split requirements", "",
            "| Old id | Old scenario | New id | New scenario |", "| --- | --- | --- | --- |"]
    for old_id, parts in m.parts.items():
        if len(parts) > 1:
            for (old, scen), route in m.scen.items():
                if old == old_id:
                    for pi, ns in route:
                        out.append(f"| {short(old_id)} | {scen} | {short(parts[pi].new_id)} | {ns} |")
    out += ["", "## Moves out of rendering-core and code-blocks", "",
            "Every `rendering-core` requirement read under the CommonMark rule and every `code-blocks` requirement read under the code construct rule:", "",
            "| Old id | New scope | Reason |", "| --- | --- | --- |"]
    for old_id, parts in m.parts.items():
        r = reqs[old_id]
        if r.scope in ("code-blocks",) or (r.scope == "rendering-core" and parts[0].new_scope == "gfm"):
            for p in parts:
                out.append(f"| {short(old_id)} | {p.new_scope} | {p.kind}: {p.sentence}" + " |")
    out += ["", "The 35 `table-editing` requirements were read, one by one: none specifies how a pipe table, a list-table or a `{table}` directive renders (each one edits a table, converts it or moves around in it), so none moved to `gfm` or `myst`.", ""]
    out += ["## Open points for the owner", "", "- SwRS-GFM-004 (the table tints) is now in `gfm`, and the dark background of a code block by setting (old SwRS-GFM-012 and SwRS-CODE-040) is in `gfm` too: both conflict with the rule \"`gfm` holds no display setting\". They are kept where the specification names them; the owner decides whether they move to `preview`.", "- StRS-MDEXT-001 was reworded to the Studio-only additions it derives (legacy bold alert markers, coloured spans with safe colours); it is approved and needs the owner's re-approval at the merge.", "- SwRS-CORE-090 moved to `delivery`, a move the specification list does not name.", ""]
    out += ["## Hand changes", ""]
    out.append(hand_text.strip("\n") if hand_text else "_Filled after the run._")
    out.append("")
    (root / "requirements/id-mapping-2026-12.md").write_text("\n".join(out), encoding="utf-8", newline="\n")


def read_hand(root: Path) -> str:
    p = root / "requirements/id-mapping-2026-12.md"
    if not p.exists():
        return ""
    text = p.read_text(encoding="utf-8")
    i = text.find("## Hand changes")
    return text[i + len("## Hand changes"):].strip("\n") if i >= 0 else ""


def read_mapping_csv(path: Path) -> Mapping:
    m = Mapping()
    with path.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    for row in rows:
        if row["old_scenario"] == "" and row["new_scenario"] == "":
            m.parts.setdefault(row["old_id"], []).append(Part(row["old_id"], len(m.parts.get(row["old_id"], [])), row["new_id"], row["new_scope"], row["reason"].split(":")[0], ""))
            m.folders[row["new_scope"]] = row["new_scope"]
    index = {(old, p.new_id): p.index for old, ps in m.parts.items() for p in ps}
    for row in rows:
        if row["old_scenario"]:
            m.scen.setdefault((row["old_id"], row["old_scenario"]), []).append((index[(row["old_id"], row["new_id"])], row["new_scenario"]))
        elif row["new_scenario"]:
            m.scen.setdefault((row["old_id"], ""), []).append((index[(row["old_id"], row["new_id"])], row["new_scenario"]))
    return m


# -------------------------------------------------------------------------------------- the modes


def run_apply(root: Path, dry: bool, approved_at: str) -> int:
    reqs = load_requirements(root)
    missing = moves_missing(reqs)
    if missing:
        print("named moves that are not in force:", ", ".join(missing), file=sys.stderr)
    m = build_mapping(reqs)
    events: list[Event] = []
    new_files: dict[Path, str] = {}
    for old_id, parts in m.parts.items():
        r = reqs[old_id]
        for p in parts:
            target = root / "requirements/tiers" / ("strs" if r.tier == "StRS" else "swrs") / p.new_scope / f"{p.new_id}.md"
            new_files[target] = build_file(r, p, m, events, approved_at)
    changed = apply_to_other_files(root, m, events, dry)
    unresolved = [e for e in events if e.kind in ("retired-unresolved", "unknown")]
    print(f"{len(new_files)} requirement files, {changed} other files rewritten, {sum(1 for r in reqs.values() if r.lifecycle in LIFECYCLE_RETIRED)} retired files deleted")
    for kind in ("retired", "retired-unresolved", "unknown", "split-nofragment", "split-multi"):
        sel = [e for e in events if e.kind == kind]
        print(f"{kind}: {len(sel)}")
    out = root / "out/reports/requirements"
    out.mkdir(parents=True, exist_ok=True)
    (out / "renumber-events.json").write_text(json.dumps([e.__dict__ for e in events], indent=1), encoding="utf-8")
    if dry:
        return 1 if unresolved else 0
    tiers = root / "requirements/tiers"
    for r in reqs.values():
        r.path.unlink()
    for tier in ("strs", "swrs"):
        for d in (tiers / tier).iterdir():
            if d.is_dir():
                for f in d.glob("index.md"):
                    f.unlink()
                if not any(d.iterdir()):
                    d.rmdir()
    for path, text in new_files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="")
    write_config(root, scope_dirs(root, m, reqs))
    write_mapping(root, m, reqs, events, read_hand(root))
    return 1 if unresolved else 0


def run_apply_mapping(root: Path, csv_path: Path) -> int:
    m = read_mapping_csv(csv_path)
    events: list[Event] = []
    changed = 0
    for rel in tracked_with_ids(root):
        if is_history(rel):
            continue
        p = root / rel
        try:
            text = p.read_bytes().decode("utf-8")
        except UnicodeDecodeError:
            continue
        new = rewrite_text(text, m, rel, events)
        if new != text:
            p.write_bytes(new.encode("utf-8"))
            changed += 1
    print(f"{changed} files rewritten")
    for e in events:
        print(f"{e.path}:{e.line}: {e.kind}: {e.old} {e.new}".rstrip())
    return 0


# ------------------------------------------------------------------------------------------ check


def blob_reader(root: Path, ref: str):
    def read(path: str) -> str | None:
        res = subprocess.run(["git", "-C", str(root), "show", f"{ref}:{path}"], capture_output=True)
        if res.returncode != 0:
            return None
        try:
            return res.stdout.decode("utf-8")
        except UnicodeDecodeError:
            return None

    return read


def base_requirements(root: Path, ref: str) -> dict[str, tuple[str, str, str]]:
    """Base requirement files: id -> (path, lifecycle, uuid)."""
    loader = YAML(typ="safe")
    names = [p for p in git(root, "ls-tree", "-r", "--name-only", ref, "requirements/tiers").splitlines() if PREFIX in p and p.endswith(".md")]
    read = blob_reader(root, ref)
    out = {}
    for name in names:
        text = read(name) or ""
        try:
            fm = loader.load(parse_text(text)[0])
        except Exception:
            continue
        out[fm["id"]] = (name, fm["req_lifecycle"], str(fm["uuid"]))
    return out


def head_requirements(root: Path) -> dict[str, Req]:
    return load_requirements(root)


def strip_generated(text: str) -> str:
    """A requirement file without its generated fields and Links block (the authored text)."""
    fm_text, body = parse_text(text)
    for key in GENERATED_LISTS + ("verified", "status"):
        fm_text = replace_key(fm_text, key, "")
    if LINKS_START in body:
        body = body[: body.index(LINKS_START)]
    return fm_text + "\n" + body


def marker_counts(text: str) -> dict[tuple[str, str, str], int]:
    out: dict[tuple[str, str, str], int] = {}
    for line in text.splitlines():
        for mo in MARKER_RE.finditer(line):
            k = (mo.group("verb"), mo.group("id"), (mo.group("frag") or "")[1:])
            out[k] = out.get(k, 0) + 1
    return out


def check(root: Path, base_trace: Path, head_trace: Path, csv_path: Path, base_ref: str) -> int:
    m = read_mapping_csv(csv_path)
    failures: list[str] = []
    base = base_requirements(root, base_ref)
    head = head_requirements(root)
    inforce_base = {i for i, (_, lc, _) in base.items() if lc not in LIFECYCLE_RETIRED}
    inforce_head = {i for i, r in head.items() if r.lifecycle not in LIFECYCLE_RETIRED}
    if inforce_base != set(m.parts):
        failures.append(f"mapping covers {len(m.parts)} requirements, the base has {len(inforce_base)} in force; missing {sorted(inforce_base - set(m.parts))[:5]} extra {sorted(set(m.parts) - inforce_base)[:5]}")
    new_ids = [p.new_id for ps in m.parts.values() for p in ps]
    if len(set(new_ids)) != len(new_ids):
        failures.append("a new id is used twice in the mapping")
    if set(new_ids) != inforce_head:
        failures.append(f"head requirements without a source {sorted(inforce_head - set(new_ids))[:5]}; mapped ids missing at the head {sorted(set(new_ids) - inforce_head)[:5]}")
    reverse = {p.new_id: (old, p.index) for old, ps in m.parts.items() for p in ps}
    rev_scen = {(old, m.parts[old][pi].new_id, ns): s for (old, s), route in m.scen.items() for pi, ns in route}
    bt = json.loads(base_trace.read_text(encoding="utf-8"))
    ht = json.loads(head_trace.read_text(encoding="utf-8"))
    # files per requirement
    for table in ("implemented", "tested", "accepted", "validation_tests"):
        for old, ps in m.parts.items():
            want = set(bt.get(table, {}).get(old, []))
            got: set[str] = set()
            for p in ps:
                got |= set(ht.get(table, {}).get(p.new_id, []))
            if want != got:
                failures.append(f"{table} files of {old} differ under the mapping: only base {sorted(want - got)[:3]}, only head {sorted(got - want)[:3]}")
    # marker lines per verb and fragment, scanned in the files that carry markers
    files = sorted({f for table in ("implemented", "tested", "accepted", "validation_tests") for v in bt.get(table, {}).values() for f in v})
    read = blob_reader(root, base_ref)
    base_counts: dict[tuple[str, str, str], int] = {}
    head_counts: dict[tuple[str, str, str], int] = {}
    for f in files:
        for k, n in marker_counts(read(f) or "").items():
            base_counts[k] = base_counts.get(k, 0) + n
    head_files = sorted({f for table in ("implemented", "tested", "accepted", "validation_tests") for v in ht.get(table, {}).values() for f in v})
    for f in head_files:
        p = root / f
        if p.exists():
            for k, n in marker_counts(p.read_text(encoding="utf-8", errors="replace")).items():
                head_counts[k] = head_counts.get(k, 0) + n
    folded: dict[tuple[str, str, str], int] = {}
    for (verb, hid, frag), n in head_counts.items():
        if hid not in reverse:
            failures.append(f"a head marker names {hid}, which is not a requirement of the head")
            continue
        old, _ = reverse[hid]
        ofrag = rev_scen.get((old, hid, frag), frag) if frag else ""
        if not frag and len(m.parts[old]) > 1:
            ofrag = ""
        k = (verb, old, ofrag)
        folded[k] = folded.get(k, 0) + n
    split_old = {o for o, ps in m.parts.items() if len(ps) > 1}
    for k in sorted(set(base_counts) | set(folded)):
        b, h = base_counts.get(k, 0), folded.get(k, 0)
        if k[1] in split_old:
            if h < b:
                failures.append(f"marker lines of {k} fell from {b} to {h}")
        elif b != h:
            failures.append(f"marker lines of {k} differ: base {b}, head {h}")
    # scenario ids
    for (old, s), route in m.scen.items():
        for pi, ns in route:
            nid = m.parts[old][pi].new_id
            declared = [x["id"] for x in (head[nid].fm.get("scenarios") or [])] if nid in head else []
            if ns and ns not in declared:
                failures.append(f"{nid} does not declare scenario {ns} (from {old}#{s})")
    print(f"requirements: {len(inforce_base)} in force at the base, {len(inforce_head)} at the head, {len(new_ids) - len(m.parts)} part(s) of splits")
    print(f"marker lines compared: {sum(base_counts.values())} at the base, {sum(head_counts.values())} at the head")
    failures += check_citations(root, m, reverse, rev_scen, base, head, base_ref)
    for f in failures:
        print("FAIL:", f)
    print("requirements renumber check:", "FAILED" if failures else "passed")
    return 1 if failures else 0


def tokens(text: str) -> list[str]:
    return [mo.group(0)[mo.start("kind") - mo.start():] for mo in ID_RE.finditer(text)]


def check_citations(root: Path, m: Mapping, reverse, rev_scen, base, head, base_ref: str) -> list[str]:
    failures: list[str] = []
    hand = read_hand(root)
    hand_lines = hand.splitlines()
    read = blob_reader(root, base_ref)
    base_tracked = set(git(root, "ls-tree", "-r", "--name-only", base_ref).splitlines())
    head_tracked = set(git(root, "ls-files").splitlines())
    base_by_uuid = {u: p for _, (p, lc, u) in base.items()}
    head_by_uuid = {r.uuid: r.path.relative_to(root).as_posix() for r in head.values()}
    pairs: list[tuple[str, str]] = []
    for path in sorted(base_tracked & head_tracked):
        if is_history(path) or is_requirement_file(path):
            continue
        pairs.append((path, path))
    for u, bp in base_by_uuid.items():
        if u in head_by_uuid and bp in base_tracked:
            pairs.append((bp, head_by_uuid[u]))
    compared_files = compared_occurrences = matched = 0
    for bpath, hpath in pairs:
        btext, htext = read(bpath), (root / hpath).read_text(encoding="utf-8", errors="replace") if (root / hpath).exists() else None
        if btext is None or htext is None:
            continue
        if is_requirement_file(bpath):
            btext, htext = strip_generated(btext), strip_generated(htext)
        bt = [t for t in tokens(btext)]
        ht_raw = tokens(htext)
        if not bt and not ht_raw:
            continue
        compared_files += 1
        ht = []
        for t in ht_raw:
            bare, _, frag = t.partition("#")
            if bare in reverse:
                old = reverse[bare][0]
                ht.append(old + ("#" + rev_scen.get((old, bare, frag[0:]), frag) if frag else ""))
            else:
                ht.append(t)
        compared_occurrences += len(bt)
        if bt == ht:
            continue
        sm = difflib.SequenceMatcher(None, bt, ht, autojunk=False)
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag == "equal":
                continue
            wanted = [ht_raw[j] for j in range(j1, j2)]
            covered = any(hpath in line and all(w in line for w in wanted) for line in hand_lines) or (not wanted and any(hpath in line for line in hand_lines))
            if covered:
                matched += 1
            else:
                failures.append(f"{hpath}: base {bt[i1:i2]} -> head {ht_raw[j1:j2]} is not a mapping result nor listed under Hand changes")
    print(f"citations: {compared_files} files, {compared_occurrences} occurrences compared, {matched} hand change(s) matched")
    return failures


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--approved-at", default=None)
    ap.add_argument("--check", nargs=3, metavar=("BASE_TRACE", "HEAD_TRACE", "MAPPING_CSV"))
    ap.add_argument("--base-ref", default="origin/main")
    ap.add_argument("--apply-mapping", metavar="MAPPING_CSV")
    args = ap.parse_args(argv)
    if args.check:
        return check(args.root, Path(args.check[0]), Path(args.check[1]), Path(args.check[2]), args.base_ref)
    if args.apply_mapping:
        return run_apply_mapping(args.root, Path(args.apply_mapping))
    if not args.approved_at:
        print("--approved-at is required (ISO 8601 with offset)", file=sys.stderr)
        return 2
    return run_apply(args.root, args.dry_run, args.approved_at)


if __name__ == "__main__":
    sys.exit(main())
