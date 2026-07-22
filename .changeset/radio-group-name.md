---
"react-blockkit": patch
---

Radio button groups now stay mutually exclusive. The radio `name` attribute came from the optional `action_id`, so radios without one were unnamed (multiple options selectable at once, broken arrow-key navigation) and two blocks legally reusing the same `action_id` captured each other's selection. Each choice group now uses a per-instance `useId()` name.
