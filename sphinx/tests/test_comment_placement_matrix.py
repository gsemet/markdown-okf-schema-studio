"""CR 653: the placement matrix in the Python readers.

`test/core/comments/placementMatrix.cases.json` lists, for each kind of line, the words a passage may
start on and the document the planner writes for each. The JavaScript part of the matrix
(`test/core/comments/placementMatrix.test.ts`) checks that the planner writes exactly these documents and
that the readers of the lock files show them as they show the document without markers. This part
sends the same documents, LF and CRLF, to the readers of the Python lock files: markdown-it-py,
MyST-Parser and Sphinx (one build for all). A page that differs fails the case and prints the case, the
reader and both pages. The only allowed differences are the case's own `allowed` entries, each with its
reason: `raw` for a reader that knows no MyST directive (markdown-it-py), `docutils` for MyST-Parser's
HTML and Sphinx, which share the docutils writer.

`PLACEMENT_MATRIX_CASES` names another case list (the proof that the matrix fails on an unsafe place).
"""

from __future__ import annotations

import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[2]
CASES_FILE = Path(os.environ.get("PLACEMENT_MATRIX_CASES", ROOT / "test/core/comments/placementMatrix.cases.json"))
STUB_DIRECTORY = Path(__file__).resolve().parent / "fixtures" / "placement-matrix"

sys.path.insert(0, str(STUB_DIRECTORY))
import stub_design  # noqa: E402


def _eol(text: str, eol: str) -> str:
    return text.replace("\n", eol)


def _documents() -> list[dict]:
    """Every document of the matrix: the source of each case, and each written text, in LF and CRLF."""
    matrix = json.loads(CASES_FILE.read_text(encoding="utf8"))
    cases = matrix["cases"]
    documents = []
    for case in cases:
        for name, eol in (("LF", "\n"), ("CRLF", "\r\n")):
            documents.append({"case": case, "eol": name, "pass": None, "text": _eol(case["source"], eol)})
            for one in case["passes"]:
                text = _eol(one["written"] + "\n" + matrix["thread"] + one.get("rest", ""), eol)
                documents.append({"case": case, "eol": name, "pass": one, "text": text})
    return documents


def _enabled_extensions() -> list[str]:
    """The MyST extensions of Studio's own Sphinx configuration."""
    spec = importlib.util.spec_from_file_location("studio_sphinx_conf", ROOT / "sphinx" / "conf.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return list(module.myst_enable_extensions)


def _normalised(html: str) -> str:
    """A page as a reader's user sees it: the markers' comments and the space between and inside tags do not count."""
    html = re.sub(r"<!-- COMMENT:.*?-->", "", html, flags=re.S)
    html = re.sub(r"\s+", " ", html)
    html = re.sub(
        r"\s*(</?(?:p|ul|ol|li|div|table|thead|tbody|tr|t[hd]|blockquote|section|aside|h\d|dl|dt|dd|details|summary|label|input|img)\b[^>]*>)\s*",
        r"\1",
        html,
    )
    html = re.sub(r"(?:id|href|for|name)=\"(?:id\d+|footnote-\d+|#id\d+)\"", "", html)
    return html.strip()


def _parser_pages(texts: list[str]) -> dict[str, list[str]]:
    """The pages of markdown-it-py and of MyST-Parser (through docutils), by reader."""
    from docutils.core import publish_parts
    from markdown_it import MarkdownIt
    from myst_parser.parsers.docutils_ import Parser

    stub_design.register()
    commonmark = MarkdownIt("commonmark", {"html": True}).enable("table")
    default = MarkdownIt("default", {"html": True})
    extensions = _enabled_extensions()

    def myst(text: str) -> str:
        return publish_parts(
            text,
            parser=Parser(),
            writer="html5",
            settings_overrides={"report_level": 5, "myst_enable_extensions": extensions},
        )["body"]

    return {
        "markdown-it-py commonmark": [commonmark.render(text) for text in texts],
        "markdown-it-py default": [default.render(text) for text in texts],
        "MyST-Parser": [myst(text) for text in texts],
    }


def _sphinx_pages(texts: list[str], work: Path) -> list[str]:
    """The pages of Sphinx and MyST-Parser, one build of every document."""
    source = work / "source"
    source.mkdir(parents=True)
    (source / "conf.py").write_text(
        "import sys\n"
        f"sys.path.insert(0, {str(STUB_DIRECTORY)!r})\n"
        "extensions = ['myst_parser', 'stub_design']\n"
        f"myst_enable_extensions = {_enabled_extensions()!r}\n"
        "html_theme = 'basic'\n"
        "master_doc = 'index'\n",
        encoding="utf8",
    )
    (source / "index.md").write_text("# Index\n", encoding="utf8")
    for index, text in enumerate(texts):
        (source / f"d{index}.md").write_text(text, encoding="utf8", newline="")
    result = subprocess.run(
        [sys.executable, "-m", "sphinx", "-q", "-b", "html", str(source), str(work / "out")],
        capture_output=True,
        text=True,
        encoding="utf8",
        check=False,
    )
    assert result.returncode == 0, result.stderr
    pages = []
    for index in range(len(texts)):
        html = (work / "out" / f"d{index}.html").read_text(encoding="utf8")
        body = html.split('<div class="body" role="main">')[1].split('<div class="clearer">')[0]
        pages.append(body.replace(f"d{index}", "DOC"))
    return pages


@pytest.fixture(scope="module")
def pages(tmp_path_factory: pytest.TempPathFactory) -> dict[str, list[str]]:
    """Every reader's page of every document, computed once."""
    texts = [document["text"] for document in _documents()]
    found = _parser_pages(texts)
    found["Sphinx"] = _sphinx_pages(texts, tmp_path_factory.mktemp("matrix"))
    return found


def _allowed(case: dict, reader: str) -> str | None:
    entries = case.get("allowed", {})
    if reader.startswith("markdown-it-py"):
        return entries.get(reader) or entries.get("raw")
    return entries.get("docutils") or entries.get(reader)


DOCUMENTS = _documents()
INDEX = {id(document): position for position, document in enumerate(DOCUMENTS)}
WITH_MARKERS = [document for document in DOCUMENTS if document["pass"] is not None]
BASES = {(document["case"]["id"], document["eol"]): document for document in DOCUMENTS if document["pass"] is None}


@pytest.mark.parametrize(
    "document",
    WITH_MARKERS,
    ids=[f"{d['case']['id']}-{d['pass']['word'].split()[0]}-{d['pass']['place']}-{d['eol']}" for d in WITH_MARKERS],
)
def test_markers_change_no_page(document: dict, pages: dict[str, list[str]]) -> None:
    """Each reader shows the document with the markers as it shows the document without them."""
    case = document["case"]
    base = BASES[(case["id"], document["eol"])]
    differences = []
    for reader, shown in pages.items():
        if _allowed(case, reader) is not None:
            continue
        with_markers = _normalised(shown[INDEX[id(document)]])
        without = _normalised(shown[INDEX[id(base)]])
        if with_markers != without:
            differences.append(
                f"{case['id']}, {document['pass']['word']!r}, {document['eol']}, {reader}:\n"
                f"  with markers:    {with_markers}\n  without markers: {without}"
            )
    assert not differences, "\n".join(differences)
