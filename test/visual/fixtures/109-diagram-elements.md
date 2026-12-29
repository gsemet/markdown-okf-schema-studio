# Elements of diagrams

## Sequence

<!-- COMMENT:t_visual_sequence:start -->

```mermaid
sequenceDiagram
  participant Reader
  participant Studio
  participant Git
  Reader->>Git: Ask for the history of the page
```

<!-- COMMENT:t_visual_sequence:end -->

## Class

<!-- COMMENT:t_visual_class:start -->

```mermaid
classDiagram
  Document --> Thread : holds
```

<!-- COMMENT:t_visual_class:end -->

## State

<!-- COMMENT:t_visual_state:start -->

```mermaid
stateDiagram-v2
  Open --> Resolved : resolve
```

<!-- COMMENT:t_visual_state:end -->

## Entity relationship

<!-- COMMENT:t_visual_er:start -->

```mermaid
erDiagram
  THREAD ||--o{ REPLY : receives
```

<!-- COMMENT:t_visual_er:end -->
