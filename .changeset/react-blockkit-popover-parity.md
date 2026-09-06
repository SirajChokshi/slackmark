---
"react-blockkit": minor
---

Open Slack's popovers. Selects are now search-selects like the Block Kit Builder's: a combobox input over the painted pill, token field or summary button, and a listbox popover (4px into the control, 12px past its start, at least 322px wide) that opens on click or focus, filters as you type, follows the keyboard, marks selected rows with a check, and — for multi selects — tints the active row and shows the Enter keycap. Time pickers open the same list over the 24 hours of the day and accept a typed time. Overflow buttons open Slack's 250px action menu, whose items fill link-blue on hover and focus; picking one dispatches `onAction` with the item's `value`. Every box, colour and shadow was measured in the Builder in both themes. The native `<select>` elements are gone, so hosts that queried them should use the `combobox`/`listbox` roles.
