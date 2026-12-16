"""Unit tests for the one-time renumbering of the requirements bundle (December 2026)."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("requirements_renumber", ROOT / "scripts/requirements_renumber.py")
assert spec and spec.loader
rr = importlib.util.module_from_spec(spec)
sys.modules["requirements_renumber"] = rr
spec.loader.exec_module(rr)

P = "MDOKFSTUDIO"


def req(tier: str, scope: str, number: int, token: str, lifecycle: str = "proposed", **fm) -> "rr.Req":
    ident = f"{tier}-{P}-{token}-{number:03d}"
    data = {"id": ident, "scope": scope, "req_lifecycle": lifecycle, **fm}
    return rr.Req(ident, Path(f"{ident}.md"), "", data, lifecycle, scope, tier, number, f"uuid-{ident}", "T")


def bundle() -> dict:
    items = [
        req("SwRS", "rendering-core", 1, "CORE"),
        req("SwRS", "rendering-core", 2, "CORE"),
        req("SwRS", "rendering-core", 3, "CORE", "superseded", superseded_by=[f"SwRS-{P}-CORE-001"]),
        req("SwRS", "code-blocks", 1, "CODE"),
        req("SwRS", "code-blocks", 2, "CODE"),
        req("StRS", "gfm", 1, "GFM", scenarios=[{"id": "S1"}, {"id": "S2"}]),
        req("SwRS", "gfm", 1, "GFM"),
    ]
    return {r.old_id: r for r in items}


def test_numbering_follows_the_old_scope_order_per_tier_and_new_scope() -> None:
    m = rr.build_mapping(bundle(), moves={}, splits={})
    # rendering-core -> preview, code-blocks and gfm -> gfm: numbers 001.. in the old scope order
    new = {old: parts[0].new_id for old, parts in m.parts.items()}
    assert new[f"SwRS-{P}-CORE-001"] == f"SwRS-{P}-PREVIEW-001"
    assert new[f"SwRS-{P}-CORE-002"] == f"SwRS-{P}-PREVIEW-002"
    assert new[f"SwRS-{P}-CODE-001"] == f"SwRS-{P}-GFM-001"
    assert new[f"SwRS-{P}-CODE-002"] == f"SwRS-{P}-GFM-002"
    assert new[f"SwRS-{P}-GFM-001"] == f"SwRS-{P}-GFM-003"
    assert new[f"StRS-{P}-GFM-001"] == f"StRS-{P}-GFM-001"
    assert f"SwRS-{P}-CORE-003" not in m.parts
    assert m.retired == {f"SwRS-{P}-CORE-003": [f"SwRS-{P}-CORE-001"]}


def test_a_named_move_changes_the_scope_and_the_number() -> None:
    moves = {f"SwRS-{P}-CODE-002": ("myst", "code directive", "a MyST directive")}
    m = rr.build_mapping(bundle(), moves=moves, splits={})
    part = m.parts[f"SwRS-{P}-CODE-002"][0]
    assert (part.new_scope, part.kind) == ("myst", "code directive")
    assert part.new_id == f"SwRS-{P}-MYST-001"
    # the move leaves no gap in the numbering of the scope it left
    assert m.parts[f"SwRS-{P}-GFM-001"][0].new_id == f"SwRS-{P}-GFM-002"


def test_a_split_gives_each_part_its_own_id_and_routes_the_scenarios() -> None:
    old = f"StRS-{P}-GFM-001"
    m = rr.build_mapping(bundle(), moves={}, splits={old: ["gfm", "markdown-extensions"]})
    first, second = m.parts[old]
    assert (first.new_id, second.new_id) == (f"StRS-{P}-GFM-001", f"StRS-{P}-MDEXT-001")
    assert m.scen[(old, "S1")] == [(0, "S1")]


def test_rewrite_is_one_pass_so_reused_tokens_swap_correctly() -> None:
    reqs = bundle()
    m = rr.build_mapping(reqs, moves={}, splits={})
    # CODE-001 becomes GFM-001 and GFM-001 becomes GFM-003: a second pass would rewrite the first result again
    events: list = []
    out = rr.rewrite_text(f"SwRS-{P}-CODE-001 and SwRS-{P}-GFM-001", m, "x.md", events)
    assert out == f"SwRS-{P}-GFM-001 and SwRS-{P}-GFM-003"
    assert events == []


def test_rewrite_keeps_fragments_and_path_prefixes() -> None:
    m = rr.build_mapping(bundle(), moves={}, splits={})
    out = rr.rewrite_text(f"../swrs/rendering-core/SwRS-{P}-CORE-002#S3", m, "x.md", [])
    assert out == f"../swrs/preview/SwRS-{P}-PREVIEW-002#S3"


def test_a_retired_id_is_replaced_by_its_single_successor() -> None:
    m = rr.build_mapping(bundle(), moves={}, splits={})
    events: list = []
    out = rr.rewrite_text(f"see SwRS-{P}-CORE-003#S1", m, "x.md", events)
    assert out == f"see SwRS-{P}-PREVIEW-001"
    assert [e.kind for e in events] == ["retired"]


def test_a_retired_id_with_two_successors_is_reported_not_guessed() -> None:
    reqs = bundle()
    reqs[f"SwRS-{P}-CORE-003"].fm["superseded_by"] = [f"SwRS-{P}-CORE-001", f"SwRS-{P}-CORE-002"]
    m = rr.build_mapping(reqs, moves={}, splits={})
    events: list = []
    text = f"SwRS-{P}-CORE-003"
    assert rr.rewrite_text(text, m, "x.md", events) == text
    assert [e.kind for e in events] == ["retired-unresolved"]
    assert rr.resolve_retired(m, f"SwRS-{P}-CORE-003") is None


def test_an_unknown_id_is_left_alone_and_reported() -> None:
    m = rr.build_mapping(bundle(), moves={}, splits={})
    events: list = []
    text = f"SwRS-{P}-DIAG-999"
    assert rr.rewrite_text(text, m, "x.md", events) == text
    assert [e.kind for e in events] == ["unknown"]


def test_a_split_id_cited_without_a_fragment_goes_to_the_first_part_and_is_reported() -> None:
    old = f"StRS-{P}-GFM-001"
    m = rr.build_mapping(bundle(), moves={}, splits={old: ["gfm", "markdown-extensions"]})
    events: list = []
    assert rr.rewrite_text(old, m, "x.md", events) == f"StRS-{P}-GFM-001"
    assert [e.kind for e in events] == ["split-nofragment"]


def test_history_files_are_not_rewritten() -> None:
    assert rr.is_history("CHANGELOG.md")
    assert rr.is_history("docs/releases-notes/1.0.0.md")
    assert rr.is_history("requirements/tiers/log.md")
    assert not rr.is_history("src/core/render/highlight.ts")


def test_the_marker_pattern_reads_the_three_verbs_and_the_fragment() -> None:
    line = f"// @tests_req SwRS-{P}-CORE-002#S4 and @accepts_req StRS-{P}-GFM-001"
    found = [(m.group("verb"), m.group("id"), m.group("frag")) for m in rr.MARKER_RE.finditer(line)]
    assert found == [("tests", f"SwRS-{P}-CORE-002", "#S4"), ("accepts", f"StRS-{P}-GFM-001", None)]


def test_the_mapping_csv_round_trips(tmp_path: Path) -> None:
    reqs = bundle()
    old = f"StRS-{P}-GFM-001"
    m = rr.build_mapping(reqs, moves={}, splits={old: ["gfm", "markdown-extensions"]})
    rows = rr.csv_rows(m, reqs)
    path = tmp_path / "map.csv"
    import csv

    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["old_id", "old_scenario", "new_id", "new_scenario", "old_scope", "new_scope", "reason"])
        w.writerows(rows)
    back = rr.read_mapping_csv(path)
    assert {k: [p.new_id for p in v] for k, v in back.parts.items()} == {k: [p.new_id for p in v] for k, v in m.parts.items()}
    assert back.scen[(old, "S1")] == m.scen[(old, "S1")]
