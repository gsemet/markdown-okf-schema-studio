"""Reporting of the build tests.

`just release-tests` runs under `pytest -n auto`, where what a passing test prints is captured and never
shown. A line that a test records with `record_property("shown", line)` is written at the end of the run.
"""

from __future__ import annotations

import pytest


def pytest_terminal_summary(terminalreporter: pytest.TerminalReporter) -> None:
    for outcome in ("passed", "failed"):
        for report in terminalreporter.stats.get(outcome, []):
            lines = [value for name, value in report.user_properties if name == "shown"]
            if lines:
                terminalreporter.section(report.nodeid, sep="-")
                for line in lines:
                    terminalreporter.write_line(str(line))
