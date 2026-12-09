# Compact Mermaid diagrams

A Mermaid diagram is drawn larger and shown scaled down, so its text reads at 14px and the picture is
smaller; its node text is centred, and its edge labels sit on the page background.

```mermaid
stateDiagram-v2
  [*] --> Disabled
  Disabled --> NeedsLogin: enable
  Disabled --> Ready: enable, no sign-in needed
  NeedsLogin --> Disabled: disable
  NeedsLogin --> Ready: sign-in succeeds
  Ready --> NeedsLogin: token rejected or refresh fails
  Ready --> Disabled: disable
```

```mermaid
flowchart TD
  A[A connector needs sign-in] --> B{Running as a relay?}
  B -->|yes| C[Ask the desktop router: sign-in]
  B -->|no| D{Browser available?}
  D -->|yes| E[Open the browser sign-in]
  D -->|no| F[Use the device code flow]
  C --> G[Connector signed in]
  E --> G
  F --> G
```

The same flowchart, whose author sets the label size to 28px, keeps that size:

```mermaid
%%{init: {'themeVariables': {'fontSize': '28px'}}}%%
flowchart TD
  A[A connector needs sign-in] --> B{Running as a relay?}
  B -->|yes| C[Ask the desktop router: sign-in]
  B -->|no| D{Browser available?}
  D -->|yes| E[Open the browser sign-in]
  D -->|no| F[Use the device code flow]
  C --> G[Connector signed in]
  E --> G
  F --> G
```

Text after the diagrams stays readable.
