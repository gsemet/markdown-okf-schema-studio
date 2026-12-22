"""Stand-ins for the sphinx-design directives the placement matrix uses.

The lock files hold no sphinx-design, so Studio's readers are given directives that parse their title
and their body like sphinx-design's do: a dropdown, a grid of items and cards, a set of tabs. The
matrix compares a document with and without the thread markers; what it needs of these directives is
that they nest the Markdown blocks of their body and show their title.
"""

from __future__ import annotations

from docutils import nodes
from docutils.parsers.rst import Directive, directives

TITLED = ("dropdown", "grid-item-card", "tab-item")
UNTITLED = ("grid", "grid-item", "tab-set")


class Box(Directive):
    """A container with an optional title paragraph and a body of nested blocks."""

    optional_arguments = 1
    final_argument_whitespace = True
    has_content = True
    option_spec = {"class": directives.unchanged, "open": directives.flag}

    def run(self) -> list[nodes.Node]:
        box = nodes.container(classes=["stub-" + self.name])
        if self.name in TITLED and self.arguments:
            title = nodes.paragraph("", "", classes=["stub-title"])
            title += self.state.inline_text(self.arguments[0], self.lineno)[0]
            box += title
        self.state.nested_parse(self.content, self.content_offset, box)
        return [box]


def register() -> None:
    """Make the directives known to docutils (MyST-Parser's own reader)."""
    for name in (*TITLED, *UNTITLED):
        directives.register_directive(name, Box)


def setup(app) -> dict[str, bool]:  # noqa: ANN001 - Sphinx's application object
    """The Sphinx extension entry point: the same directives in a Sphinx build."""
    for name in (*TITLED, *UNTITLED):
        app.add_directive(name, Box)
    return {"parallel_read_safe": True, "parallel_write_safe": True}
