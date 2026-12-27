# PlantUML the built-in engine does not draw

```plantuml
@startuml
!include <C4/C4_Context>
Person(user, "User")
@enduml
```

```plantuml
@startuml
!include https://example.invalid/shared.puml
Alice -> Bob: from a URL
@enduml
```

```{uml} huge.puml
```

```plantuml
@startuml
Alice -> Bob: <:smile:>
@enduml
```

The text after the diagrams stays readable.
