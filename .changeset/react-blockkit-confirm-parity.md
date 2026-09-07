---
"react-blockkit": minor
---

Open Slack's confirmation dialogs. An element's `confirm` object — on buttons, icon buttons, overflow items, selects, date/time pickers, checkboxes and radio buttons — now opens the Block Kit Builder's dialog before `onAction` fires: the 520px card with the title, the text as written, and the deny and confirm buttons (outline and primary, or danger), falling back to Slack's "Cancel"/"OK" labels. Medium buttons gain the Builder's 12px insets, and 36px date fields in input blocks print the long date with a "Clear selection" footer while 36px fields in actions blocks keep MM/DD/YYYY.
