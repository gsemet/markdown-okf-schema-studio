# How we ship

Markdown OKF-Schema Studio is built by one owner and a team of AI agents running in Claude Code.
The owner decides; the agents do the work and prove it. This page describes the workflow as it
runs today, then the steps of a release, from the last change to the Marketplace.

In the two days before this page was written, the workflow landed 17 changes and 2 releases
(1.6.0 and 1.6.1), each one a reviewed, tested pull request.

## Who does what

The owner talks to one agent, the **Chief of Staff**. Everything else is delegated.

| Role | What it does |
| --- | --- |
| Owner | Files ideas, answers the grill, says "go", merges pull requests, decides releases. |
| Chief of Staff | Keeps the backlog, grills the owner (only the questions that change the result, each with a recommended answer), turns answers into a written specification, starts the run, reports. |
| Foreman | Runs a batch of changes in parallel: one CR driver per change, a heartbeat every 10 minutes, a cap on open pull requests. |
| CR driver | Owns one change request from its first round to a mergeable pull request. |
| Coder | Writes the tests first (they must fail on the old code), then the change. Never commits. |
| Inspector | Reviews each round's diff against the specification and the project rules; approves or sends it back. |
| Verifier | Starts fresh on the pushed commit and proves each claim of the specification with a command and its output, checks the before/after screenshots and the pull request text. |
| Stack driver | Orders, rebases and ships a stack of dependent pull requests. |
| Release driver | Runs a release from the notes to the archive (in small runs, the Chief of Staff takes this role). |

## A change request, from idea to merge

Each change is a folder that moves through stages: **inbox → backlog (P1 to P4) → request →
pull request → archive**. The owner acts at four points only: triage, the grill, the go, the
merge.

| Step | What happens |
| --- | --- |
| 1. Pick and grill | The Chief of Staff proposes the next item and asks the questions that change the result. |
| 2. Specify | The answers become a change specification: behaviour, files, requirements, tests, acceptance checks. |
| 3. Open | One branch and one worktree per change, from fresh `main`. |
| 4. Rounds | Coder, then Inspector. At most 3 rounds per change, all causes together; beyond that the owner decides. |
| 5. Pull request | Opened as a **draft**, with a fixed template: summary, deliverables, changes, impacts with before/after screenshots, blast radius, test plan, and the decisions the agents took alone. |
| 6. CI | Every check green at the pushed commit; a change to rendering or editing also runs the heavy jobs (real VS Code windows) on its branch. |
| 7. Verify | The Verifier proves the specification at that exact commit. |
| 8. Ready | Only then the pull request leaves draft: a non-draft pull request always means "you can merge". |
| 9. Land | The owner merges (rebase, linear history). The change is archived with a report and a retro. |

## The rules that keep it honest

- **Tests first.** A new test must fail on the code before the change.
- **Requirements are traced.** Each behaviour is a requirement anchored in the code and its tests;
  the [requirements report](https://gsemet.github.io/markdown-okf-schema-studio/requirements/) is generated from them;
  [How we test](how-we-test.md) shows which test proves which requirement.
- **Screenshots or it did not happen.** A visible change shows before and after, in light and dark
  when themes matter. No screenshot, not mergeable.
- **The heavy CI is the gate.** The real VS Code jobs (integration, acceptance, stress) run on
  every push to `main` and on demand on a branch. A release starts only from a green heavy run on
  `main`.
- **One commit per pull request.** Branches are rebased and amended; history stays linear.
- **Small fixes fix themselves.** When CI fails for a clear, small reason, the agent fixes it,
  reruns the failing tests locally, amends and pushes, and reports in one line.
- **Ask only on danger.** The agents decide routine steps alone. They ask before a merge, a
  release, a public post, discarding work or rewriting `main`, and when blocked.
- **Retro at the end.** Every landed change and every release records what cost time, its root
  cause and the process fix. The owner picks the fixes; each one becomes a change of its own.

## How a release ships

A release has two steps: the work is done with the Chief of Staff, then the owner approves and CI
does the rest. The figure shows the five boxes of the two steps and who acts in each.

![Five boxes in two steps. Step 1, work with the Chief of Staff: change requests land on main, then a release change request writes the release notes and shows them to the owner. Step 2, approve, release, monitor: the owner approves by merging the version pull request, CI releases to the Marketplace and the site, and the agent monitors the release run and its effect on the Marketplace](../images/how-we-ship/release-steps.svg)

1. The work is done with the Chief of Staff; at its end a release change request writes the
   release notes and presents them to the owner.
2. The owner approves; CI makes the release; the agent monitors it and watches its effect on the
   Marketplace.

## What the release taught us

After release 1.6.1, two remarks of the owner became two process changes, each one a small pull
request with the same workflow:

- The version pull request now shows the release notes and the announcement thread **rendered**
  in its description, so the owner reviews exactly what will be published, and comments on the
  delivered files.
- Every change and every release now ends with a **retro**: what cost time, why, and the fix to
  the process.

The workflow is described in full in the repository: [CONTRIBUTING.md](../CONTRIBUTING.md) for the
build and release mechanics, and the agent guidelines under `.agents/guidelines/`.
