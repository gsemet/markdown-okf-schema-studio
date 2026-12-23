#!/usr/bin/env bash
# Decides whether the visual stage (CI jobs "visual", "visual-2", "visual-3", "visual-4" and "equality": `just ci-visual 1` to `4`,
# `just ci-equality 1` to `4`) runs: `just ci-visual-scope`.
#
#   scripts/visual-scope.sh BASE
#
# - Stdout holds one line, `visual=true` or `visual=false`, so a CI job can append it to
#   $GITHUB_OUTPUT. Every explanation goes to stderr; its last line is the verdict
#   (`ci-visual-scope: visual=<v>`), or the error when there is no verdict.
# - GITHUB_EVENT_NAME set to anything but `pull_request` (a push to main, a dispatch) is always
#   `visual=true`, with no diff. Unset, the run is a local pull request run.
# - On a pull request it lists the paths that differ between the merge base of BASE and HEAD
#   (`git diff --name-only --no-renames`, so both the old and the new path of a rename count) and
#   answers `true` when one of them is read by the visual stage: an entry of
#   scripts/visual-scope-paths.txt (an entry that ends with `/` is a folder, any other entry is one
#   exact file; `#` starts a comment; no glob).
# - No merge base (a shallow checkout, an unknown base) is an error: exit 1, nothing on stdout. It
#   never falls back to `true` or `false`.
#
# @implements_req SwRS-MDOKFSTUDIO-DELIV-035

set -uo pipefail

name="ci-visual-scope"
base="${1:-}"
event="${GITHUB_EVENT_NAME:-pull_request}"

if [ "$event" != "pull_request" ]; then
    echo "$name: $event, the visual stage runs on every run that is not a pull request" >&2
    echo "visual=true"
    echo "$name: visual=true" >&2
    exit 0
fi

# The merge base comes first (the spec's order); an empty BASE has none to look up and is a usage
# error once the list is read.
merge_base=""
if [ -n "$base" ]; then
    if ! merge_base="$(git merge-base "$base" HEAD 2>/dev/null)" || [ -z "$merge_base" ]; then
        echo "$name: cannot find the merge base of $base and HEAD; fetch the base" >&2
        exit 1
    fi
fi

list="$(dirname "${BASH_SOURCE[0]}")/visual-scope-paths.txt"
if [ ! -f "$list" ]; then
    echo "$name: cannot read the scope list $list" >&2
    exit 1
fi

if [ -z "$base" ]; then
    echo "usage: visual-scope.sh BASE" >&2
    exit 2
fi

entries=()
while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    line="${line#"${line%%[![:space:]]*}"}"
    line="${line%"${line##*[![:space:]]}"}"
    case "$line" in "" | "#"*) continue ;; esac
    entries+=("$line")
done < "$list"
if [ "${#entries[@]}" -eq 0 ]; then
    echo "$name: the scope list $list holds no entry" >&2
    exit 1
fi

diff_file="$(mktemp)"
trap 'rm -f "$diff_file"' EXIT
if ! git diff --name-only --no-renames -z "$merge_base" HEAD > "$diff_file"; then
    echo "$name: cannot list the paths changed since $merge_base" >&2
    exit 1
fi

changed=0
matches=()
while IFS= read -r -d '' path; do
    changed=$((changed + 1))
    for entry in "${entries[@]}"; do
        if { [ "${entry%/}" != "$entry" ] && [[ "$path" == "$entry"* ]]; } || [ "$path" = "$entry" ]; then
            matches+=("$path")
            break
        fi
    done
done < "$diff_file"

if [ "${#matches[@]}" -eq 0 ]; then
    visual=false
    echo "$name: no changed path is read by the visual stage ($changed files changed)" >&2
else
    visual=true
    echo "$name: ${#matches[@]} of $changed changed paths are read by the visual stage:" >&2
    for path in "${matches[@]:0:20}"; do
        echo "  $path" >&2
    done
    if [ "${#matches[@]}" -gt 20 ]; then
        echo "  ... and $((${#matches[@]} - 20)) more" >&2
    fi
fi
echo "visual=$visual"
echo "$name: visual=$visual" >&2
