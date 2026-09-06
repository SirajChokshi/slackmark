---
"react-blockkit": minor
---

Render blocks the way Slack does on each surface (measured in the Block Kit Builder's modal and home views, 2026-09-06). `surface="modal"` now spaces blocks 12px apart (4px before context and divider blocks), lays `actions` out as a stretched two-column grid, sizes `input` controls medium (36px), widens section accessories (120px buttons, 195px selects) and stacks checkbox and radio accessories under the text, and centres `image` blocks under their title. `surface="home"` renders medium controls everywhere. On every surface an `actions` block now shows its first five elements and folds the rest behind a "+ N more" button, text inputs fall back to Slack's default placeholders, and input-block pickers stretch to the block width. Medium variants are added for buttons, overflow menus, selects, text fields, and pickers.
