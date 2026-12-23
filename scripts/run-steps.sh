#!/usr/bin/env bash
# Runs steps (`just <step>`) at the same time and names the result of each one.
#
#   scripts/run-steps.sh [--label NAME] [--log-dir DIR] STEP[:PREREQUISITE[,PREREQUISITE...]]...
#
# - A step starts when every prerequisite it names has passed, so the steps without prerequisite
#   all start together. A prerequisite is a step listed before it.
# - Each step writes its stdout and stderr to DIR/<step>.log (default out/reports/check), so
#   nothing is interleaved on the console. The console gets one line per step as it finishes, and
#   the whole log of a failed step between two marker lines.
# - No early stop: every started step runs to its end, so one run reports every failure. A step
#   whose prerequisite failed is not run and is reported as such.
# - The end is a summary (one row per step, the total wall time) and `NAME: passed` (exit 0) or
#   `NAME: FAILED (<failed steps>)` (exit 1).
# - STUDIO_STEPS_SKIP (step names separated by spaces) leaves those steps out of the run, as if they
#   were not listed (`just ci-static windows` leaves out `requirements-lint` this way, so the list
#   of steps stays in the `check` recipe only). A step that needs a skipped step is refused.
# - STUDIO_STEPS_ONLY (step names separated by spaces) keeps those steps and their prerequisites,
#   and leaves every other step out (`just ci-static unit` runs `unit` this way). A name that is not
#   a step of the run (unknown, renamed or skipped) is refused before any step starts, so that a run
#   never passes without the step it was asked for.
# - On INT or TERM the runner stops the process tree of each step it started itself, then exits
#   non-zero (130 and 143). A step is `just`, which starts npm, node, uv and python, so stopping only
#   the child would leave its descendants running. Windows (Git Bash): `taskkill //T //F //PID` on
#   the Windows pid of the child (/proc/<pid>/winpid). Elsewhere: each child leads its own process
#   group (`setsid`) and the group gets the signal. Only the pids recorded at the start are used,
#   never a name or a pattern.
#
# @implements_req SwRS-MDOKFSTUDIO-DELIV-024

set -u

label=check
log_dir=out/reports/check

usage() {
    echo "usage: run-steps.sh [--label NAME] [--log-dir DIR] STEP[:PREREQUISITE[,PREREQUISITE...]]..." >&2
    exit 2
}

while (($#)); do
    case "$1" in
        --label)
            (($# >= 2)) || usage
            label=$2
            shift 2
            ;;
        --log-dir)
            (($# >= 2)) || usage
            log_dir=$2
            shift 2
            ;;
        --)
            shift
            break
            ;;
        -*) usage ;;
        *) break ;;
    esac
done
(($#)) || usage

if [[ -n ${STUDIO_STEPS_ONLY:-} ]]; then
    specs=("$@")
    wanted=" $STUDIO_STEPS_ONLY "
    listed=" "
    kept=()
    # A prerequisite is listed before the step that needs it: one pass from the end reaches them all.
    for ((i = ${#specs[@]} - 1; i >= 0; i--)); do
        name=${specs[i]%%:*}
        case " ${STUDIO_STEPS_SKIP:-} " in
            *" $name "*) continue ;;
        esac
        listed+="$name "
        case "$wanted" in
            *" $name "*) ;;
            *) continue ;;
        esac
        kept=("${specs[i]}" ${kept[@]+"${kept[@]}"})
        if [[ ${specs[i]} == *:* ]]; then
            after=${specs[i]#*:}
            wanted+="${after//,/ } "
        fi
    done
    read -r -a asked <<<"$STUDIO_STEPS_ONLY"
    for name in ${asked[@]+"${asked[@]}"}; do
        case "$listed" in
            *" $name "*) ;;
            *) echo "$label: STUDIO_STEPS_ONLY names '$name', which is not a step of this run" >&2; exit 2 ;;
        esac
    done
    ((${#kept[@]})) || { echo "$label: STUDIO_STEPS_ONLY names no step" >&2; exit 2; }
    set -- "${kept[@]}"
fi

case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*) windows=true ;;
    *) windows=false ;;
esac

names=()
prerequisites=()
statuses=() # waiting, running, passed, FAILED or not run
pids=()
starts=()
durations=()
causes=() # for a step that was not run: the failed step at the root
for spec in "$@"; do
    name=${spec%%:*}
    case " ${STUDIO_STEPS_SKIP:-} " in
        *" $name "*) continue ;;
    esac
    after=""
    if [[ $spec == *:* ]]; then
        after=${spec#*:}
        after=${after//,/ }
    fi
    if [[ ! $name =~ ^[A-Za-z0-9_-]+$ ]]; then
        echo "$label: invalid step name '$name'" >&2
        exit 2
    fi
    for earlier in $after; do
        known=false
        for known_name in "${names[@]+"${names[@]}"}"; do
            [[ $known_name == "$earlier" ]] && known=true
        done
        if ! $known; then
            echo "$label: step '$name' needs '$earlier', which must be listed before it" >&2
            exit 2
        fi
    done
    names+=("$name")
    prerequisites+=("$after")
    statuses+=(waiting)
    pids+=("")
    starts+=(0)
    durations+=("")
    causes+=("")
done
count=${#names[@]}

mkdir -p "$log_dir" || exit 1

now_ms() {
    echo $(($(date +%s%N) / 1000000))
}

seconds() { # a duration in milliseconds as seconds with one decimal
    printf '%d.%d' $(($1 / 1000)) $((($1 % 1000) / 100))
}

index_of() {
    local i
    for ((i = 0; i < count; i++)); do
        if [[ ${names[i]} == "$1" ]]; then
            echo "$i"
            return
        fi
    done
}

run_started=$(now_ms)

start_step() {
    local i=$1 log="$log_dir/${names[$1]}.log"
    : >"$log"
    starts[i]=$(now_ms)
    statuses[i]=running
    if $windows; then
        just "${names[i]}" <"/dev/null" >"$log" 2>&1 &
    else
        setsid just "${names[i]}" <"/dev/null" >"$log" 2>&1 &
    fi
    pids[i]=$!
}

# Stops the process tree of a child this runner started, by the pid it recorded at the start.
stop_tree() {
    local pid=${pids[$1]}
    if $windows; then
        local winpid
        winpid=$(cat "/proc/$pid/winpid" 2>/dev/null) || return 0
        taskkill //T //F //PID "$winpid" >/dev/null 2>&1
    else
        kill -TERM -- "-$pid" 2>/dev/null
    fi
    return 0
}

finish_step() { # index, exit code
    local i=$1 name=${names[$1]} log="$log_dir/${names[$1]}.log"
    durations[i]=$(($(now_ms) - starts[i]))
    if (($2 == 0)); then
        statuses[i]=passed
        printf '%s: %s passed (%s s)\n' "$label" "$name" "$(seconds "${durations[i]}")"
        return
    fi
    statuses[i]=FAILED
    printf '%s: %s FAILED (%s s), log: %s\n' "$label" "$name" "$(seconds "${durations[i]}")" "$log"
    printf '%s: ---- begin %s log ----\n' "$label" "$name"
    cat "$log"
    if [[ -s $log && -n "$(tail -c 1 "$log")" ]]; then
        echo
    fi
    printf '%s: ---- end %s log ----\n' "$label" "$name"
}

interrupted() { # signal name, exit code
    trap '' INT TERM
    local i running=()
    printf '%s: %s received; stopping the running steps\n' "$label" "$1"
    for ((i = 0; i < count; i++)); do
        if [[ ${statuses[i]} == running ]]; then
            running+=("$i")
            stop_tree "$i"
        fi
    done
    if ! $windows && ((${#running[@]})); then
        local waited=0
        while ((waited < 50)); do # up to 5 s for the groups to end after TERM
            local alive=false
            for i in "${running[@]}"; do
                kill -0 "${pids[i]}" 2>/dev/null && alive=true
            done
            $alive || break
            sleep 0.1
            waited=$((waited + 1))
        done
        for i in "${running[@]}"; do
            kill -KILL -- "-${pids[i]}" 2>/dev/null
        done
    fi
    for i in "${running[@]+"${running[@]}"}"; do
        wait "${pids[i]}" 2>/dev/null
        printf '%s: %s stopped\n' "$label" "${names[i]}"
    done
    printf '%s: interrupted\n' "$label"
    exit "$2"
}
trap 'interrupted INT 130' INT
trap 'interrupted TERM 143' TERM

while true; do
    open=0
    for ((i = 0; i < count; i++)); do
        case "${statuses[i]}" in
            waiting)
                ready=true
                for earlier in ${prerequisites[i]}; do
                    p=$(index_of "$earlier")
                    case "${statuses[p]}" in
                        passed) ;;
                        FAILED | "not run")
                            ready=false
                            statuses[i]="not run"
                            if [[ ${statuses[p]} == FAILED ]]; then
                                causes[i]=$earlier
                            else
                                causes[i]=${causes[p]}
                            fi
                            printf '%s: %s not run (%s failed)\n' "$label" "${names[i]}" "${causes[i]}"
                            break
                            ;;
                        *) ready=false ;;
                    esac
                done
                if [[ ${statuses[i]} == waiting ]]; then
                    if $ready; then
                        start_step "$i"
                        open=$((open + 1))
                    else
                        open=$((open + 1))
                    fi
                fi
                ;;
            running) open=$((open + 1)) ;;
        esac
    done
    ((open)) || break
    sleep 0.2
    for ((i = 0; i < count; i++)); do
        if [[ ${statuses[i]} == running ]] && ! kill -0 "${pids[i]}" 2>/dev/null; then
            wait "${pids[i]}"
            finish_step "$i" $?
        fi
    done
done

total=$(($(now_ms) - run_started))
failed=()
printf '%s: summary\n' "$label"
for ((i = 0; i < count; i++)); do
    case "${statuses[i]}" in
        passed) printf '%s:   %-22s passed   %s s\n' "$label" "${names[i]}" "$(seconds "${durations[i]}")" ;;
        FAILED)
            printf '%s:   %-22s FAILED   %s s\n' "$label" "${names[i]}" "$(seconds "${durations[i]}")"
            failed+=("${names[i]}")
            ;;
        *) printf '%s:   %-22s not run (%s failed)\n' "$label" "${names[i]}" "${causes[i]}" ;;
    esac
done
printf '%s: total wall time %s s\n' "$label" "$(seconds "$total")"
if ((${#failed[@]})); then
    list=$(printf '%s, ' "${failed[@]}")
    printf '%s: FAILED (%s)\n' "$label" "${list%, }"
    exit 1
fi
printf '%s: passed\n' "$label"
