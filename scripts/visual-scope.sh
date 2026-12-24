#!/usr/bin/env bash
# Decides whether the visual stage (CI jobs "visual", "visual-2", "visual-3" and "visual-4": `just ci-visual 1`
# to `4`) runs, and whether the edit equality tests (job "equality": `just ci-equality 1` to `4`) run:
# `just ci-visual-scope`.
#
#   scripts/visual-scope.sh BASE
#
# - Stdout holds two lines, `visual=true` or `visual=false`, then `equality=true` or
#   `equality=false`, so a CI job can append it to $GITHUB_OUTPUT. Every explanation goes to stderr;
#   its last line is the two verdicts (`ci-visual-scope: visual=<v> equality=<e>`), or the error when
#   there is no verdict.
# - GITHUB_EVENT_NAME set to anything but `pull_request` (a push to main, a dispatch) is always
#   `true` for both, with no diff. Unset, the run is a local pull request run.
# - On a pull request it lists the paths that differ between the merge base of BASE and HEAD
#   (`git diff --name-only --no-renames`, so both the old and the new path of a rename count).
#   `visual` is `true` when one of them is read by the visual stage: an entry of
#   scripts/visual-scope-paths.txt. `equality` is `true` when `visual` is, or when one of them is an
#   entry of scripts/equality-scope-paths.txt (the shipped documents the equality tests edit). In both
#   lists, an entry that ends with `/` is a folder, any other entry is one exact file; `#` starts a
#   comment; no glob.
# - No merge base (a shallow checkout, an unknown base), or a list that is missing or empty, is an
#   error: exit 1, nothing on stdout. It never falls back to `true` or `false`.
#
# @implements_req SwRS-MDOKFSTUDIO-DELIV-035

set -uo pipefail

name="ci-visual-scope"
base="${1:-}"
event="${GITHUB_EVENT_NAME:-pull_request}"

verdicts() {
    echo "visual=$1"
    echo "equality=$2"
    echo "$name: visual=$1 equality=$2" >&2
}

if [ "$event" != "pull_request" ]; then
    echo "$name: $event, the visual stage and the equality tests run on every run that is not a pull request" >&2
    verdicts true true
    exit 0
fi

# The merge base comes first (the spec's order); an empty BASE has none to look up and is a usage
# error once the lists are read.
merge_base=""
if [ -n "$base" ]; then
    if ! merge_base="$(git merge-base "$base" HEAD 2>/dev/null)" || [ -z "$merge_base" ]; then
        echo "$name: cannot find the merge base of $base and HEAD; fetch the base" >&2
        exit 1
    fi
fi

# Sets `entries` to the entries of the scope list $1, or ends the script when it has none.
read_list() {
    local list="$1" line
    if [ ! -f "$list" ]; then
        echo "$name: cannot read the scope list $list" >&2
        exit 1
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
}

read_list "$(dirname "${BASH_SOURCE[0]}")/visual-scope-paths.txt"
visual_entries=("${entries[@]}")
read_list "$(dirname "${BASH_SOURCE[0]}")/equality-scope-paths.txt"
equality_entries=("${entries[@]}")

if [ -z "$base" ]; then
    echo "usage: visual-scope.sh BASE" >&2
    exit 2
fi

diff_file="$(mktemp)"
trap 'rm -f "$diff_file"' EXIT
if ! git diff --name-only --no-renames -z "$merge_base" HEAD > "$diff_file"; then
    echo "$name: cannot list the paths changed since $merge_base" >&2
    exit 1
fi

changed=0
visual_matches=()
equality_matches=()
# Whether the path $1 is covered by one of the entries given after it.
covered() {
    local path="$1" entry
    shift
    for entry in "$@"; do
        if { [ "${entry%/}" != "$entry" ] && [[ "$path" == "$entry"* ]]; } || [ "$path" = "$entry" ]; then
            return 0
        fi
    done
    return 1
}
while IFS= read -r -d '' path; do
    changed=$((changed + 1))
    if covered "$path" "${visual_entries[@]}"; then visual_matches+=("$path"); fi
    if covered "$path" "${equality_entries[@]}"; then equality_matches+=("$path"); fi
done < "$diff_file"

# The first twenty of the paths given, then how many more there are.
list_paths() {
    local path
    for path in "${@:1:20}"; do
        echo "  $path" >&2
    done
    if [ "$#" -gt 20 ]; then
        echo "  ... and $(($# - 20)) more" >&2
    fi
}

if [ "${#visual_matches[@]}" -eq 0 ]; then
    visual=false
    echo "$name: no changed path is read by the visual stage ($changed files changed)" >&2
else
    visual=true
    echo "$name: ${#visual_matches[@]} of $changed changed paths are read by the visual stage:" >&2
    list_paths "${visual_matches[@]}"
fi
equality="$visual"
if [ "${#equality_matches[@]}" -gt 0 ]; then
    equality=true
    echo "$name: ${#equality_matches[@]} of $changed changed paths are on the list of the equality tests:" >&2
    list_paths "${equality_matches[@]}"
fi
verdicts "$visual" "$equality"
