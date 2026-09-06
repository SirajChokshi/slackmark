---
"react-blockkit": patch
---

Draw `table` blocks (and markdown tables) with the Block Kit Builder's per-cell hairlines (measured 2026-09-05): the table pads `4px 0` without a border of its own, every cell draws its end and bottom lines, header cells the top line, first-column cells the start line, the four corner cells round to 4px, every row is 28px, and wrapped cells break between words only.
