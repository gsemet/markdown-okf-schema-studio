# Elements of PlantUML diagrams

## Sequence

<!-- COMMENT:t_visual_puml_sequence:start -->

```plantuml
@startuml
participant Reader
participant Studio
Reader -> Studio: Open
@enduml
```

<!-- COMMENT:t_visual_puml_sequence:end -->

## Class

<!-- COMMENT:t_visual_puml_class:start -->

```plantuml
@startuml
class Document
class Thread
Document --> Thread
@enduml
```

<!-- COMMENT:t_visual_puml_class:end -->

## State

<!-- COMMENT:t_visual_puml_state:start -->

```plantuml
@startuml
state Open
state Resolved
Open --> Resolved
@enduml
```

<!-- COMMENT:t_visual_puml_state:end -->

## Component

<!-- COMMENT:t_visual_puml_component:start -->

```plantuml
@startuml
[Preview] --> [Renderer]
@enduml
```

<!-- COMMENT:t_visual_puml_component:end -->

## Use case

<!-- COMMENT:t_visual_puml_usecase:start -->

```plantuml
@startuml
actor Reader
usecase Comment
Reader -----> Comment
@enduml
```

<!-- COMMENT:t_visual_puml_usecase:end -->

## Deployment

<!-- COMMENT:t_visual_puml_deployment:start -->

```plantuml
@startuml
node Server
database Files
Server --> Files
@enduml
```

<!-- COMMENT:t_visual_puml_deployment:end -->
