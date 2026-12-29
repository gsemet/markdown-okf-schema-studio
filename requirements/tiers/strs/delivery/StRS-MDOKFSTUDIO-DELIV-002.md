---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-002
uuid: abf10eb3-4973-4c80-aca7-a5bba4616dd4
title: "A maintainer ships a version after green checks and reviewed notes"
description: "When a maintainer tags a version, Markdown OKF Studio SHALL proceed
  with the release only after the heavy CI run is green, with manifests that carry
  the package version and reviewed release notes."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Ship a version
user_need: "A maintainer needs a version to ship only after green checks and reviewed
  release notes, so that a published release is neither broken nor undocumented."
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-004
- SwRS-MDOKFSTUDIO-DELIV-005
- SwRS-MDOKFSTUDIO-DELIV-006
- SwRS-MDOKFSTUDIO-DELIV-019
- SwRS-MDOKFSTUDIO-DELIV-022
- SwRS-MDOKFSTUDIO-DELIV-024
- SwRS-MDOKFSTUDIO-DELIV-035
- SwRS-MDOKFSTUDIO-DELIV-037
- SwRS-MDOKFSTUDIO-DELIV-047
- SwRS-MDOKFSTUDIO-DELIV-048
- SwRS-MDOKFSTUDIO-DELIV-049
- SwRS-MDOKFSTUDIO-DELIV-053
- SwRS-MDOKFSTUDIO-DELIV-054
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/build/test_release_walk.py
accepted_in_files:
- test/build/test_release_walk.py
---

## A maintainer ships a version after green checks and reviewed notes

### Normative behavior

When a maintainer tags a version, Markdown OKF Studio SHALL proceed with the release only after the
heavy CI run is green, with manifests that carry the package version and reviewed release notes.

### Preserved stakeholder intent

A maintainer needs a version to ship only after green checks and reviewed release notes, so that a
published release is neither broken nor undocumented.

### Rationale and constraints

- The version commit writes one version to every manifest, and the repository check fails on drift.
- CI tags the version change only after the green heavy run of that commit.
- A version without its reviewed release notes does not ship.

### Use case diagram

```mermaid
sequenceDiagram
    actor M as Maintainer
    participant R as Repository
    participant C as CI
    M->>R: version commit, every manifest at one version
    R->>C: heavy run on the version commit
    C-->>R: green
    C->>R: tag the version
    M->>R: reviews the release notes
    R-->>M: the version ships with its release notes
```

### Main paths

#### Path S1: Ship a version

1. A maintainer sets a release version
   - SwRS-MDOKFSTUDIO-DELIV-004: every manifest holds the package version in one version commit
2. The version commit has a green heavy run
   - SwRS-MDOKFSTUDIO-DELIV-005: CI tags the version change only after that run
3. The tagged version has release notes
   - SwRS-MDOKFSTUDIO-DELIV-006: the version ships only with its reviewed release notes

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-004](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-004.md): Plugin manifest versions equal the package version
  - [SwRS-MDOKFSTUDIO-DELIV-005](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-005.md): CI tags a version change only after a green heavy run
  - [SwRS-MDOKFSTUDIO-DELIV-006](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-006.md): A version ships only with its reviewed release notes
  - [SwRS-MDOKFSTUDIO-DELIV-019](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-019.md): The release adds the commit and pull request of each changelog line
  - [SwRS-MDOKFSTUDIO-DELIV-022](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-022.md): The marker check refuses a marker naming no scenario or a wrong bench
  - [SwRS-MDOKFSTUDIO-DELIV-024](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-024.md): The repository check runs its steps in parallel and names each result
  - [SwRS-MDOKFSTUDIO-DELIV-035](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-035.md): Markdown OKF Studio splits its long CI jobs into shards and parts
  - [SwRS-MDOKFSTUDIO-DELIV-037](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-037.md): The requirements lint refuses a statement of the wrong form
  - [SwRS-MDOKFSTUDIO-DELIV-047](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-047.md): The release comments on the issues it closes
  - [SwRS-MDOKFSTUDIO-DELIV-048](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-048.md): A test file that does not end is stopped with its processes and named
  - [SwRS-MDOKFSTUDIO-DELIV-049](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-049.md): A release is built by a job that cannot publish
  - [SwRS-MDOKFSTUDIO-DELIV-053](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-053.md): The requirements lint refuses a path or a scenario with no test
  - [SwRS-MDOKFSTUDIO-DELIV-054](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-054.md): A test suite with a pattern that matches no file is refused
<!-- okf:links:end -->
