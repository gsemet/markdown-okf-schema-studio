---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-003
uuid: 51fda375-eb0d-4561-b727-a26695371468
title: A reviewer reads the published site and its requirements
description: "Markdown OKF Studio SHALL publish a site on GitHub Pages where a reviewer
  browses use cases, behaviours, coverage, the e2e gallery and the videos without
  building anything."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Find a use case and read it
user_need: "A reviewer needs to browse the use cases, behaviours, coverage, gallery
  and videos on a published site, so that the review needs no build."
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-001
- SwRS-MDOKFSTUDIO-DELIV-007
- SwRS-MDOKFSTUDIO-DELIV-008
- SwRS-MDOKFSTUDIO-DELIV-009
- SwRS-MDOKFSTUDIO-DELIV-010
- SwRS-MDOKFSTUDIO-DELIV-011
- SwRS-MDOKFSTUDIO-DELIV-012
- SwRS-MDOKFSTUDIO-DELIV-013
- SwRS-MDOKFSTUDIO-DELIV-016
- SwRS-MDOKFSTUDIO-DELIV-017
- SwRS-MDOKFSTUDIO-DELIV-018
- SwRS-MDOKFSTUDIO-DELIV-020
- SwRS-MDOKFSTUDIO-DELIV-021
- SwRS-MDOKFSTUDIO-DELIV-023
- SwRS-MDOKFSTUDIO-DELIV-025
- SwRS-MDOKFSTUDIO-DELIV-026
- SwRS-MDOKFSTUDIO-DELIV-036
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/site/siteLayout.browser.test.ts
accepted_in_files:
- test/site/siteLayout.browser.test.ts
---

## A reviewer reads the published site and its requirements

### Normative behavior

Markdown OKF Studio SHALL publish a site on GitHub Pages where a reviewer browses use cases,
behaviours, coverage, the e2e gallery and the videos without building anything.

### Preserved stakeholder intent

A reviewer needs to browse the use cases, behaviours, coverage, gallery and videos on a published
site, so that the review needs no build.

### Rationale and constraints

- The site is generated from the requirement bundle and published by the release process; the reviewer needs no build.
- Retired requirements stay reachable behind a History section.
- Every page and picture of the site keeps one look.

### Use case diagram

```mermaid
flowchart LR
    V[Reviewer] -->|opens| H[Site home]
    H --> A[Area page]
    A --> U[Use case page with its map]
    U --> B[Behaviour page]
    V -->|searches| X[Search index]
    X --> U
    X --> B
    B -.->|retired ones| Y[History]
```

### Main paths

#### Path S1: Find a use case and read it

1. The reviewer opens the site
   - SwRS-MDOKFSTUDIO-DELIV-001: the home shows the requirements chain and the report
2. The reviewer picks an area
   - SwRS-MDOKFSTUDIO-DELIV-007: the area page lists its use cases
   - Option SwRS-MDOKFSTUDIO-DELIV-011 (nominal): the search index finds a use case or a behaviour
3. The reviewer reads a use case
   - SwRS-MDOKFSTUDIO-DELIV-008: the map of the use case is drawn from its Main paths
4. The reviewer reads a behaviour
   - SwRS-MDOKFSTUDIO-DELIV-009: each behaviour has its page
   - Option SwRS-MDOKFSTUDIO-DELIV-010 (nominal): retired requirements stay behind History

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-001](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-001.md): The site Requirements home shows the chain and the report figures
  - [SwRS-MDOKFSTUDIO-DELIV-007](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-007.md): The site viewer has an area page and a use case list
  - [SwRS-MDOKFSTUDIO-DELIV-008](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-008.md): The site viewer draws the map of a use case from its Main paths
  - [SwRS-MDOKFSTUDIO-DELIV-009](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-009.md): The site requirements viewer has a page for each behaviour
  - [SwRS-MDOKFSTUDIO-DELIV-010](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-010.md): The site requirements viewer keeps retired requirements behind History
  - [SwRS-MDOKFSTUDIO-DELIV-011](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-011.md): The site requirements viewer has a search index
  - [SwRS-MDOKFSTUDIO-DELIV-012](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-012.md): The site requirements viewer has a social card for each page
  - [SwRS-MDOKFSTUDIO-DELIV-013](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-013.md): The published site has one cream look on every page and picture
  - [SwRS-MDOKFSTUDIO-DELIV-016](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-016.md): The site requirements viewer plays a path of a use case map
  - [SwRS-MDOKFSTUDIO-DELIV-017](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-017.md): The site requirements viewer finds a requirement by its ID
  - [SwRS-MDOKFSTUDIO-DELIV-018](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-018.md): The site requirements viewer names every requirement by its full ID
  - [SwRS-MDOKFSTUDIO-DELIV-020](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-020.md): The published site plays a feature clip as a looping video
  - [SwRS-MDOKFSTUDIO-DELIV-021](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-021.md): Each screenshot of the site gallery has its own stable link
  - [SwRS-MDOKFSTUDIO-DELIV-023](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-023.md): The published site has a video gallery
  - [SwRS-MDOKFSTUDIO-DELIV-025](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-025.md): The published site shows the performance KPI scores of its heavy run
  - [SwRS-MDOKFSTUDIO-DELIV-026](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-026.md): The published site renders no performance report
  - [SwRS-MDOKFSTUDIO-DELIV-036](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-036.md): The site viewer lists the paths of a use case with their tests
<!-- okf:links:end -->
