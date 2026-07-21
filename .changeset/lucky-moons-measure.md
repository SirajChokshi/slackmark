---
"gfm-to-slack-react": minor
---

Match measured Slack Block Kit Builder rendering for charts, tables, and block spacing. data_visualization charts are rebuilt as width-responsive SVG with Slack's measured plot geometry, series palette, gridlines, ticks, axis labels, and legend; data_table gains the measured header bar (title, filter, icon buttons), banded grid, and pagination chrome; table blocks use the measured hairline grid, content sizing, and cell metrics; header levels, list indentation and bullet glyphs, blockquote bars, preformatted chrome, context text, and the dark message surface are corrected to measured values. Visual output changes intentionally across these blocks.
