# From the cart to the parcel

```mermaid
flowchart LR
  cart[Cart] --> order[Check order]
  order -->|valid| pay[Check and pay]
  order -->|not valid| cancel[Cancel order]
  pay --> ok{Payment OK?}
  ok -->|paid| parcel[Prepare parcel]
  ok -->|refused| cancel
  parcel --> ship[Ship]
  parcel --> notify[Notify buyer]
```
