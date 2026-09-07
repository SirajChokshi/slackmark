---
"react-blockkit": minor
---

Open Slack's date pickers. `datepicker` fields (and the `datetimepicker`'s date half) are now search-select fields with a caret trigger that drop the Block Kit Builder's calendar: a 349px popover hanging 4px into the field (flipped above it when the viewport has no room), a 32px header with year and month chevrons around the bold month title, and a collapsed grid of 44×42 day buttons whose borders form Slack's single hairline grid, with the picked day filled link-blue, today ringed, and hovered days tinted. Arrow keys move the cursor, PageUp/PageDown change month, Enter picks (or accepts a typed MM/DD/YYYY), Escape closes. The `datetimepicker` keeps the other half of its instant when a date or time is picked, and gains Slack's "Clear selection" footer and time-list row. Every box, colour and shadow was measured in the Builder in both themes.
