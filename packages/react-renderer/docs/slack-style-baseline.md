# react-blockkit Slack Builder style baseline

Observed July 20, 2026 in the authenticated
[Block Kit Builder](https://app.slack.com/block-kit-builder/) desktop message
preview. The fixture contained sections, section image accessories, dividers,
mrkdwn, and action buttons.

These are measurements for `react-blockkit`, not estimates.

## Message content

| Target | Light | Dark |
| --- | --- | --- |
| Body font | `Slack-Lato, Slack-Fractions, appleLogo, sans-serif` | same |
| Body size / weight | `15px` / `400` | same |
| Body line height | `22.0002px` | same |
| Body color | `rgb(29, 28, 29)` | `rgb(209, 210, 211)` |
| Renderer width in Builder fixture | `580px` | `580px` |

The renderer root itself is transparent inside Slack's message preview card.

## Block geometry

| Target | Computed values |
| --- | --- |
| Section | `display:flex`; `margin: 0 0 4px`; no padding or border |
| Divider | `height:1px`; `border-bottom:1px solid`; `margin:4px 0 8px` |
| Actions | `display:flex`; `margin:0 0 8px`; no padding |
| Section accessory wrapper | `margin:0 0 4px 8px`; width `92px` |
| Section image | `88px × 88px`; radius `8px`; internal inline margin `4px` |

## Outline button

| Property | Light | Dark |
| --- | --- | --- |
| Height | `28px` | `28px` |
| Font | `13px`, weight `700` | same |
| Padding | `0 8px 1px` | same |
| Radius | `4px` | `4px` |
| Background | `rgb(255, 255, 255)` | `rgb(26, 29, 33)` |
| Foreground | `rgb(29, 28, 29)` | `rgb(248, 248, 248)` |
| Border | `rgba(94, 93, 96, 0.45)` | `rgba(121, 124, 129, 0.5)` |

### data_table block (measured September 5, 2026)

Slack changed the data table since July: the header bar no longer shows a
filter field but a search icon button beside the expand and more-actions
buttons, and body rows no longer draw separators. Both `data-table` goldens
are exact except for the vendored glyphs.

| Target | Light | Dark |
| --- | --- | --- |
| Outer margin | `4px 0` | same |
| Header bar | `44px` (`padding: 8px 4px`, `gap: 8px`); title `15px/900` fills the row; three `28px` icon buttons: `1px` control border, radius `8px`, `16px` glyph in `#454447`; hover `#eaeaea` with body-color glyph | title `#f8f8f8`, glyphs `#b9babd`, hover `#212428` / `#f8f8f8` |
| Band | `rgba(29,28,29,.06)`, radius `12px`, `padding: 0 4px` | `rgba(248,248,248,.06)` |
| Header row | `36px`; equal-width columns; `28px` sort button per column (`padding: 0 12px`, radius `8px`) with `13px/700 #454447` label; sort caret hidden until sorted | `#b9babd` |
| Body rows | `48px`, one card: cells `#fff`, outer `1px` control-border hairline only (top on the first row, bottom on the last, start/end on the outer columns), `8px` corners on the four corner cells, `padding: 0 12px`, `15px/22px` body text at regular weight (also in the row-header column) | cells `#1a1d21`, text `#f8f8f8` |
| Pagination | `32px` footer; `20px` controls `4px` apart: caret buttons (radius `8px`, `#454447`, opacity `.5` when disabled), page buttons (`padding: 0 6px`, radius `4px`, `13px`), current page `#007a5a` with white text, others `rgba(29,28,29,.7)` | others `rgba(232,232,232,.7)` |
### Button styles and states (measured September 5, 2026)

Re-harvested from the signed-in Builder (Chrome 148, DPR 1) with the
`capture:builder --state` tooling; the `buttons` goldens are now pixel-exact
in both themes, and every state below was verified against a matching
renderer capture.

| Button | Light | Dark |
| --- | --- | --- |
| Primary fill | `rgb(0, 122, 90)`, no border | `rgb(23, 126, 86)`, no border |
| Danger fill | `rgb(224, 30, 90)`, **no border** (the renderer previously drew a 1px border and was 2px too wide) | `rgb(211, 48, 93)`, no border |
| Hover (all styles) | `box-shadow: 0 1px 3px 0 rgba(0,0,0,.098), 0 1px 2px -1px rgba(0,0,0,.098)`; outline fill → `rgb(248, 248, 248)`; filled buttons keep their fill | same shadow; outline fill unchanged (`rgb(26, 29, 33)`) |
| Active (mouse down) | outline fill `rgb(248, 248, 248)`, no shadow; filled unchanged | no fill change, no shadow |
| Keyboard focus (`:focus-visible`) | border transparent, radius `8px`, `box-shadow: 0 0 0 1px #1264a3, 0 0 0 5px rgba(18,100,163,.3)` | ring `#2ba5ce` / `rgba(43,165,206,.3)` |
| URL buttons | rendered as `<button>` in the Builder; the renderer keeps `<a>` with identical box metrics | same |
| `workflow_button` | the Builder rejects every synthetic `workflow.trigger.url` ("Invalid trigger url"); it validates the trigger against the workspace, so the element cannot be previewed without a real workflow. The renderer keeps outline-button chrome. | same |

### Selects (measured September 5, 2026)

Slack paints every select as a styled face over a hidden text input. The
renderer mirrors that: an aria-hidden face plus a transparent native
`<select>` on top (single) or an invisible, keyboard-only listbox (multi). The
`single-selects` and `multi-selects` goldens are re-harvested; multi is
pixel-exact and single differs only in the caret glyph's anti-aliasing.

| Target | Light | Dark |
| --- | --- | --- |
| Single select pill | `190px × 28px` in actions and section accessories, `100%` of the block in input blocks; `padding: 4px 8px`; `1px` control border; radius `8px` | same |
| Value text | `13px/19.5px`, body color, ellipsis; content box `20px` tall | same |
| Placeholder | `#5e5d60` (tertiary), drawn 1px further in and 1px lower than a value (the Builder's `::placeholder` sits in the input box) | `#9a9b9e` |
| Caret | `20px × 20px` slot at the inline end, 8px after the value; body color | `#f8f8f8` |
| Hover | no change | no change |
| Keyboard focus | border transparent, same `1px + 5px` link ring as buttons | same |
| Multi select in input block | `36px` field, `1px` control border, radius `8px`, `padding: 0 26px 0 12px`; `15px/22px` placeholder in the tertiary tone | same |
| Multi select tokens | field padding `0 26px 4px 4px`; token `margin: 4px 0 0 4px`, `1px` transparent border, radius `4px`, `27px` content (label `15px/700` on a `26px` line, `4px` insets) plus an `18px` remove glyph with a `4px` end inset; consecutive tokens separated by a no-break space; surface `rgba(54, 197, 240, 0.13)` | surface `rgba(3, 102, 150, 0.25)`, label `#f8f8f8` |
| Multi select as section accessory | outline button with `12px` insets reading the placeholder, or `"N selected"` once options are selected | same |
| Multi select in actions | rejected by the Builder ("Unsupported element: multiselect"); Slack only allows multi selects in sections and inputs | same |
| Input block label / hint | label row `30px` (`22px` line + `8px`); hint is `13px/18px` `#5e5d60` inline text on a `22px` body line directly under the control | hint `#9a9b9e` |
### Checkboxes and radio buttons (measured September 5, 2026)

The `choices` golden is exact except for the check glyph's anti-aliased edges.

| Target | Light | Dark |
| --- | --- | --- |
| Group | `fit-content`, never narrower than `325.33px` (20.3333rem), `max-width: calc(100% - 8px)`; consecutive groups in one actions block sit 8px apart | same |
| Option row | `22px` line (`44px` with a description) plus `8px` margin under every row, the last included | same |
| Label text | `15px/22px`, block pulled up `1px` against the control | same |
| Description | own `22px` body line under the label; `#454447` under checkboxes, `#5e5d60` under radios | `#b9babd` / `#9a9b9e` |
| Checkbox | `14px`, radius `4px`, `3px` under the row top, `8px` before the label; unchecked `1px` control border on the surface; checked borderless `#1264a3` with a `10px` `#fff` check | checked `#0a77a7` with a `#f8f8f8` check |
| Checkbox hover | no change | no change |
| Checkbox keyboard focus | `box-shadow: 0 0 0 3px #1264a3, 0 0 0 5px rgba(18,100,163,.3)` (a wider ring than buttons) | `#2ba5ce` |
| Radio | native `13px` Chrome control, `4px` under the row top, `12px` before the label; native focus ring | same |
### Date, time, and datetime pickers (measured September 5, 2026)

Captured with the Builder tab emulated to `America/Los_Angeles` (the zone the
harness pins), so datetimepicker labels match the renderer's. The `pickers`
golden is exact except for the calendar, clock, and caret glyphs.

| Target | Light | Dark |
| --- | --- | --- |
| Datepicker (actions) | `220px × 28px` text field: `1px` control border, radius `8px`, `13px/18px` value with `28px` insets, calendar glyph (`13px`, `#616061`) `8px` in, caret slot `20px` in a `28px` button flush right (glyph `4px` from the edge) in `#454447` | glyph `#ababad`, caret `#b9babd` |
| Timepicker (actions) | the `190px` select pill: clock glyph `8px` in, value on the `19.5px` line `29px` in, caret `8px` from the end in the body tone | same |
| Datetimepicker row | `display: flex; gap: 8px`, columns `flex: 1 1 0; min-width: min(200px, 100%)`; Chrome sizes the row to the sum of the columns' max-content widths and splits it evenly. The date field is a 20-character `<input>` (max-content `256px` at 15px Lato); the time column's max-content is its timezone caption | same |
| Datetimepicker pills | `36px` tall, radius `8px`, `15px` text; date pads `32px / 36px` with a `15px` calendar glyph `12px` in and a `#454447` caret `8px` from the end; time pads `33px / 33px` with a clock glyph and a body-tone caret `12px` from the end | same |
| Timezone caption | `13px/18px` `#616061`, `4px` under the time pill, e.g. "Time zone: Pacific Time (US and Canada)"; UTC reads "Monrovia, Reykjavik" | `#ababad` |
| Placeholders | `#5e5d60` ("Select a date", or the element's `placeholder`) | `#9a9b9e` |
| Text baselines | date values and placeholders sit 1px below a flex-centered line (text input), 28px time values 1px above it (select line), time placeholders on it | same |
| Hover | no change on any picker | same |
| Keyboard focus | `1px + 5px` link ring replaces the border (the Builder's date input also selects its text, which the renderer's button does not emulate) | same |
### Overflow menu (verified September 5, 2026)

The `overflow` golden matches the Builder except for 16 anti-aliased pixels of
the ellipsis glyph. The 30px × 28px outline pill, its 13px filled-dot glyph
centered at the same point as the renderer's 16px ellipsis, and its hover
(shadow + sunken fill) and keyboard-focus (link ring) states all reproduce the
Builder; the Builder's option menu opens in a popover the preview does not
emulate.
### Container block (measured September 5, 2026)

The Builder now mounts container payloads (the July "fails to mount" was a
validation error: `has_header_divider` is only legal when `is_collapsible` is
false). The `container` golden is exact except for the collapse caret glyph.

| Target | Light | Dark |
| --- | --- | --- |
| Card | `480px` (max `100%`), `1px solid rgba(94,93,96,.13)`, radius `12px`, `margin-top: 16px`, surface background | border `rgba(121,124,129,.3)` |
| Header | `padding: 12px`, `gap: 12px`; title `15px/700` on a `22.5px` line; subtitle `13px` on a `16.25px` line in `#454447`; collapsible headers end with a `15px` caret (down when expanded, right when collapsed) in the body tone | title `#f8f8f8`, subtitle `#b9babd` |
| Header divider | `1px` bottom hairline plus `12px` before the children | same |
| Children | inset `12px` with `12px` below; the child renderer is pulled up `4px` so the first block's frame padding lands flush under the header (collapsible bodies keep their box height for the animation; static bodies shrink by the same 4px) | same |
| Collapsed | header only (`64.75px` with a subtitle) | same |
### Agent blocks: context_actions, task_card, plan (measured September 5, 2026)

The Builder mounts these once `plan` and `task_card` are not mixed in one
message (its validation: "Plan block and task blocks are mutually exclusive").
The collapsed and expanded goldens (`plan`, `plan-review`, `task-card` and
their `--open-expanded` states, verified 2026-09-06) match except for glyphs.

| Target | Light | Dark |
| --- | --- | --- |
| context_actions | a row of adjacent `32px` unstyled icon buttons (radius `8px`, `18px` glyph in `#454447`, hover `#eaeaea` with body-tone glyph); no block margins beyond the frame, so the row sits `4px` under the previous block | glyph `#b9babd`, hover `#212428` / `#f8f8f8` |
| context_actions tooltips (measured September 6, 2026) | Hovering a feedback or icon button shows its label as Slack's tooltip after ~150ms: `13px/700` white on `#1d1c1d`, `8px/12px` padding, radius `8px`, centred `8px` above the button with a `9px` diamond arrow. No other Builder control (buttons, overflow, pickers, data-table toolbar, carousel pagers) shows a tooltip | `#f8f8f8` on `#212428` |
| Toggle bar (task_card, plan) | `22.5px` fit-content button (`aria-expanded`): `12px` glyph slot `6px` down and `8px` before the title; title `13px` on Slack's `19.5px` line in `#5e5d60`; `13px` caret `4px` after the title when there is content to reveal — Slack's `caret-right` while collapsed (the default), `caret-down` once expanded; bars stack `8px` apart (the first block drops its top margin) | title/caret `#9a9b9e`, complete glyph `#b9babd` |
| Status glyph | `in_progress` → 12px blue spinner; `complete` → 12px filled check circle in `#454447` (no caret when nothing expands); `pending` → ring | same |
| task_card expanded | Content runs at `13px/19.07` in `#5e5d60`, indented `20px`: details (and output) as rich text, then a sources row `4px` lower (Slack keeps the empty output slot's `4px` margin) whose links are `13px` `#1264a3` | text `#9a9b9e`, links `#2ba5ce` |
| plan expanded | The tasks form a timeline directly under the bar (`blockContent`, `13px/19.07` in `#5e5d60`): each task is a flex row with an `8px` gap between a `12px` indicator column and its content. The indicator stacks (gap `4px`, centred) a `1px` hairline `#eaeaea` — `12px` tall on the first task, `6px` after — then a `12×8` icon slot with `2px` block margins holding a `5px` dot (`#5e5d60` pending, `#454447` complete) or the `12px` spinner, then the hairline again filling to the row's end. The content (first task padded `6px` on top) starts with a `31px` header (`4px` block padding, `13px/19.07` title with `2px` margins, a `13px` caret `6px` down when the task has details/sources) and, expanded by default, a `4px`-gapped column of details rich text and the sources row. The block keeps its `8px` bottom margin | hairline `#212428`, dots `#9a9b9e` / `#b9babd`, text `#9a9b9e` |

### Text inputs (measured September 5, 2026)

The `text-inputs` golden (plain, multiline with hint, email, URL, number, and
an optional placeholder field) is exact except for the mail and link glyphs.

| Target | Light | Dark |
| --- | --- | --- |
| Single-line field | `28px`, `1px` control border, radius `8px`, `padding: 8px 8px 7px`, `13px/18px` value | same |
| Email / URL field | as above with `28px` start padding; glyph (`13px` icon font) centred `16px` in, `#616061` | `#ababad` |
| Multiline field | `104px` min height, `15px/22px`, `padding: 8px 12px 4px`, radius `8px` | same |
| Placeholder | `#5e5d60` (`::placeholder`) | `#9a9b9e` |
| Label | `15px/700` on a `30px` row (`22px` line + `8px`); neither required nor `optional` is marked | same |
| Hint | `13px/18px` `#5e5d60` inline text on a `22px` body line directly under the field | `#9a9b9e` |
| Keyboard focus | `1px + 5px` link ring replaces the border | same |

### Section block and accessories (verified September 5, 2026)

`text-layout` (header, mrkdwn section, context, divider, two-column fields)
and `section-accessories` (image, button, overflow, and datepicker
accessories) reproduce the re-harvested Builder goldens pixel for pixel; the
accessory fixture differs only in the vendored overflow, calendar, and caret
glyphs. The 88px image accessory is byte-identical because both sides load
the same Slack-hosted PNG (the Builder as a `background-image`, the renderer
as an `<img>`), and the accessory column keeps Slack's `margin: 0 0 4px 8px`.
### Date, time, and datetime pickers (measured September 5, 2026)

Captured with the Builder tab emulated to `America/Los_Angeles` (the zone the
harness pins), so datetimepicker labels match the renderer's. The `pickers`
golden is exact except for the calendar, clock, and caret glyphs.

| Target | Light | Dark |
| --- | --- | --- |
| Datepicker (actions) | `220px × 28px` text field: `1px` control border, radius `8px`, `13px/18px` value with `28px` insets, calendar glyph (`13px`, `#616061`) `8px` in, caret slot `20px` in a `28px` button flush right (glyph `4px` from the edge) in `#454447` | glyph `#ababad`, caret `#b9babd` |
| Timepicker (actions) | the `190px` select pill: clock glyph `8px` in, value on the `19.5px` line `29px` in, caret `8px` from the end in the body tone | same |
| Datetimepicker row | `display: flex; gap: 8px`, columns `flex: 1 1 0; min-width: min(200px, 100%)`; Chrome sizes the row to the sum of the columns' max-content widths and splits it evenly. The date field is a 20-character `<input>` (max-content `256px` at 15px Lato); the time column's max-content is its timezone caption | same |
| Datetimepicker pills | `36px` tall, radius `8px`, `15px` text; date pads `32px / 36px` with a `15px` calendar glyph `12px` in and a `#454447` caret `8px` from the end; time pads `33px / 33px` with a clock glyph and a body-tone caret `12px` from the end | same |
| Timezone caption | `13px/18px` `#616061`, `4px` under the time pill, e.g. "Time zone: Pacific Time (US and Canada)"; UTC reads "Monrovia, Reykjavik" | `#ababad` |
| Placeholders | `#5e5d60` ("Select a date", or the element's `placeholder`) | `#9a9b9e` |
| Text baselines | date values and placeholders sit 1px below a flex-centered line (text input), 28px time values 1px above it (select line), time placeholders on it | same |
| Hover | no change on any picker | same |
| Keyboard focus | `1px + 5px` link ring replaces the border (the Builder's date input also selects its text, which the renderer's button does not emulate) | same |

### Checkboxes and radio buttons (measured September 5, 2026)

The `choices` golden is exact except for the check glyph's anti-aliased edges.

| Target | Light | Dark |
| --- | --- | --- |
| Group | `fit-content`, never narrower than `325.33px` (20.3333rem), `max-width: calc(100% - 8px)`; consecutive groups in one actions block sit 8px apart | same |
| Option row | `22px` line (`44px` with a description) plus `8px` margin under every row, the last included | same |
| Label text | `15px/22px`, block pulled up `1px` against the control | same |
| Description | own `22px` body line under the label; `#454447` under checkboxes, `#5e5d60` under radios | `#b9babd` / `#9a9b9e` |
| Checkbox | `14px`, radius `4px`, `3px` under the row top, `8px` before the label; unchecked `1px` control border on the surface; checked borderless `#1264a3` with a `10px` `#fff` check | checked `#0a77a7` with a `#f8f8f8` check |
| Checkbox hover | no change | no change |
| Checkbox keyboard focus | `box-shadow: 0 0 0 3px #1264a3, 0 0 0 5px rgba(18,100,163,.3)` (a wider ring than buttons) | `#2ba5ce` |
| Radio | native `13px` Chrome control, `4px` under the row top, `12px` before the label; native focus ring | same |

### Overflow menu (verified September 5, 2026)

The `overflow` golden matches the Builder except for 16 anti-aliased pixels of
the ellipsis glyph. The 30px × 28px outline pill, its 13px filled-dot glyph
centered at the same point as the renderer's 16px ellipsis, and its hover
(shadow + sunken fill) and keyboard-focus (link ring) states all reproduce the
Builder. Its menu is measured below ("Popovers").

### Popovers (measured September 6, 2026)

Slack opens its option lists and menus in portalled popovers; the renderer
draws them in place with the same geometry (goldens `*--open-*`).

| Target | Light | Dark |
| --- | --- | --- |
| Select / time list box | 4px into the control's bottom edge, 12px past its start edge; `max(322px, control + 22px)` wide for selects, `control + 22px` for time pickers; `#f8f8f8`, radius 6px, `0 0 0 1px rgba(29,28,29,.13), 0 5px 10px rgba(0,0,0,.12)`; list padded 12px top/bottom, scrolls past 240px (the list layer uses grayscale text anti-aliasing, as a compositing layer does) | `#1a1d21`, ring `rgba(232,232,232,.13)` |
| List row | 28px, `padding: 0 24px`, 15px/22px text `#1d1c1d`; selected rows `#1264a3` with Slack's check glyph 18px before the label (ours: a 16px stroke check); single lists open with the first row active — `#1264a3` fill, white text — and the active row follows the keyboard only (hover changes nothing); time lists open with no active row | text `#d1d2d3`, selected `#1d9bd1`, active fill `#1264a3` |
| Option groups and descriptions | Grouped lists add a 28px header row per group (`padding: 0 24px`, 15px `#454447`, not selectable), indent their options to 32px, and separate groups with a 16px row holding a 1px `#dddddd` rule (5px margins); grouped lists use the tinted active row with the Enter keycap, like multi lists. An option's `description` follows its label on the same line, 4px later, at 13px/18px in `rgba(29,28,29,.7)` — unchanged even on the link-blue active row. Single selects in input blocks lead the list with a muted "Clear selection" row (28px, `rgba(29,28,29,.7)`) while they hold a value; the cursor opens on the first real option | headers `#b9babd`, rule `#35373b`, descriptions and Clear selection `rgba(232,232,232,.7)` |
| Multi-select active row | `rgba(29,28,29,.06)` tint plus an "Enter" keycap at the end: 20px tall, `padding: 0 4px`, radius 4px, `#eaeaea`, `13px/13px`, inset shadow `rgba(94,93,96,.13) 0 -1px`, in a block wrapper 16px after the label whose baseline puts it 3.2px into the 22px line | tint `rgba(248,248,248,.06)`, keycap `#212428` / `#f8f8f8`, shadow `rgba(121,124,129,.3)` |
| Open select control | The pill's hidden search input surfaces: value text hidden, placeholder in the tertiary tone, `padding: 4px 8px 4px 8px` on an 18px line, focus ring `0 0 0 1px #1264a3, 0 0 0 5px rgba(18,100,163,.3)` replacing the border; the chevron stays | same |
| Open time picker | The input shows the current value fully selected (browser selection colours) or the placeholder; `padding: 4px 28px`, 18px line, same ring; the 24 hourly options read `12:00 AM` … `11:00 PM` | same |
| Multi-select summary button (section accessory / actions) | Opens Slack's picker dialog instead of a list: a 520px card centred over a `rgba(0,0,0,.6)` scrim, radius 8px, `0 0 0 1px rgba(29,28,29,.13), 0 18px 48px rgba(0,0,0,.35)`; 68px header (`16px 24px`, 22px/900 title in the body tone, 36px close button in `#454447` with an `#eaeaea` hover fill and radius 8px); body `14px 24px` (28px at the end, the scrollbar gutter) holding the same 36px token field; 76px footer (`20px 24px`) with 80px medium Cancel (outline) and Confirm (primary) buttons 12px apart. The field opens its list on click; picks are drafted until Confirm | `#1a1d21`, ring `rgba(232,232,232,.13)`, close `#b9babd` on `rgba(232,232,232,.13)` |
| Confirmation dialog (`confirm` on buttons, icon buttons, overflow, selects, pickers, checkboxes, radios) | The picker dialog's 520px card: 68px header with the `title` (an empty 30px heading when omitted) and close button, the `text` printed as written on one 15px/22px line with 24px insets and no vertical padding — the Builder does not format mrkdwn here — and the 76px footer with the deny button (outline medium, "Cancel" by default) and the confirm button (primary `#007a5a`, or `#e01e5a` when `style: "danger"`; "OK" by default), 12px apart; medium buttons pad 12px. The control's own state changes at once (a picked option shows before the dialog); confirming dispatches `onAction`, denying just closes | `#1a1d21`, confirm `#177e56` |
| Overflow menu | 4px below the button, aligned to its start; 250px wide (min 200px), `#ffffff`, radius 4px, `0 0 0 1px rgba(29,28,29,.13), 0 4px 12px rgba(0,0,0,.12)`, `padding: 0.1px 0`; items 28px, `padding: 0 24px`, 15px/28px `#1d1c1d` with the label block 1px above centre; hover/focus fill `#1264a3` with white text | `#212428`, ring `rgba(232,232,232,.13)`, item text `#f8f8f8` |
| Date picker calendar | 349px popover 4px into the field's bottom edge, flush with its end edge (36px fields inset it 4px), flipped above the field when the viewport has no room below; `#ffffff`, radius 6px, `0 0 0 1px rgba(29,28,29,.13), 0 4px 12px rgba(0,0,0,.08)`, 16px padding around an 8px-padded month view that reserves six week rows (340px). Header 32px: 32px nav buttons (Slack: double/single carets; ours: chevrons; hover `rgba(29,155,209,.1)`, radius 4px) around a 15px/700 title with 10px insets. Collapsed table with a transparent 1px border (cells sit at half pixels): 13px/700 weekday headings `#454447` padded 4px/6px on a 19.07px line; 43×41 cells holding 44×42 buttons with `margin: -1px`, `padding: 10px`, 15px/20px text, 1px `#dddddd` borders; the filled shape's outer corners are rounded 4px; hover `rgba(29,155,209,.2)` fill and `rgba(29,155,209,.3)` border (raised over neighbours); picked day `#1264a3`, white, radius 4px; today `#1264a3` text inside a centred 32px hairline circle. Only the month's own days are drawn; weeks start Sunday. Opening from the caret trigger moves focus into the calendar (no field ring); clicking the field keeps the ring. 36px input-block fields (home tab and modals — not a home tab's actions block, whose 36px field keeps MM/DD/YYYY) and the datetimepicker print their value as "March 14th, 2026" instead of MM/DD/YYYY and, while they hold a value, end the calendar in a full-width "Clear selection" footer: 1px rule, 44px bold 15px button | `#1a1d21`, ring `rgba(232,232,232,.13)`, headings `#b9babd`, borders `#35373b`, nav/title `#f8f8f8`, days `#d1d2d3`, today/selected `#1d9bd1` text / `#1264a3` fill |
| Datetimepicker time list | Same list as the timepicker (medium: `control + 22px` wide), led by a muted "Clear selection" row (`rgba(29,28,29,.7)`) while a value is set | muted `rgba(232,232,232,.7)` |

### Card and carousel (measured September 5, 2026)

The `cards` golden matches except for the rocket and pager glyphs (and, in
dark, one anti-aliased text row at Slack's fractional card offsets).

| Target | Light | Dark |
| --- | --- | --- |
| Card | `340px`, `1px` `rgba(94,93,96,.13)` border, radius `12px`, `margin: 8px 0` on the card itself; content `padding: 12px`, `gap: 12px` | border `rgba(121,124,129,.3)`, text `#f8f8f8` |
| Header | `36px` icon slot (`24px` glyph centred) then `12px` to the text column; title `15px/700` on a `22.5px` line; subtitle `13px` on a `16.25px` line in `#5e5d60` | subtitle `#9a9b9e` |
| Body / subtext | `15px/22px`; subtext `13px/18px` at `rgba(29,28,29,.7)` | subtext `rgba(232,232,232,.7)` |
| Actions | end-aligned, `8px` apart, outline buttons without the `56px` floor | same |
| Carousel | rail of `340px` cards `16px` apart, `margin: 8px 0`; `32px` white pager circle with the control shadow, `20px` `#454447` caret, `12px` from the edge, centred `4px` above the rail's midline (Slack reserves 8px above the rail). The pagers are "Scroll left" / "Scroll right"; each press moves the rail one card (`356px`, verified 2026-09-06), and the left pager appears once the rail has scrolled | pager `#1a1d21` / `#b9babd` |
### Rich text (measured September 5, 2026)

`rich-inline`, `rich-containers`, and `rich-text-full` match the re-harvested
goldens except for glyph artwork (bullet discs/rings/squares, the copy icon,
and the platform emoji face).

| Target | Light | Dark |
| --- | --- | --- |
| Code panel wrapper (`c-mrkdwn__pre`) | `margin: 4px 0; padding: 8px` — the same for markdown fences, which the Builder renders through rich text | same |
| Code panel | `margin: 4px 0`, background `#f8f8f8`, `1px solid rgba(29,28,29,.06)`, radius `12px` | `#212428`, border `rgba(248,248,248,.06)` |
| Panel header | `40px` row, `padding: 4px 4px 4px 12px`; language `13px/700 #7c7a7f`; copy button `32px`, radius `8px`, `16px` glyph in `#454447`; hover `#eaeaea` surface with body-color glyph | label `#797c81`, glyph `#b9babd`; hover `#212428` / `#f8f8f8` |
| Panel code | row `padding: 0 12px 8px 0`; `pre` `padding: 0 8px 8px`, `12px/18px` Roboto Mono | same |
| Emoji | `22px × 22px` inline box filling the line (Slack draws an image; the renderer keeps the platform glyph at 17px inside the same box) | same |
| Broadcast mention | `padding: 1px 2px`, radius `3px`, `700`, surface `rgba(255,198,0,.18)` | `rgba(160,115,0,.18)`, text `#dea700` |
| User / channel mention (resolved `@Slackbot`, `#general`; 2026-09-06) | Inline link, `padding: 1px 2px`, radius `3px`, no underline, weight inherited (bold/italic wrap the chip); text `#1264a3` on `rgba(54,197,240,.13)`; hover text `#0b4c8c` on `rgba(29,155,209,.2)` | text `#2ba5ce` on `rgba(3,102,150,.25)`; hover `#40b3e4` on the same `rgba(29,155,209,.2)` |
| Color swatch | `13px` box, `1px` context-gray ring, radius `3px`, `2px` after the hex text, 1px under the baseline | same |
| Entity slug (canvas, list record, message, workflow, file, work object; 2026-09-06) | Inline chip, `padding: 1px 2px`, radius `3px`, `15px` glyph with `4px` after it sitting `-1.875px` on the baseline (work objects: `16px` app icon, radius `2px`); grey `rgba(29,28,29,.06)` with body text when the reference is only an id, mention-blue (`rgba(54,197,240,.13)`, `#1264a3`, hover `#0b4c8c` on `rgba(29,155,209,.2)`) when it carries a URL. Slack prints "Deleted canvas" / "Private message" placeholders for ids it cannot resolve | grey `rgba(232,232,232,.06)` with `#f8f8f8` text; blue as the mention chip |
| Canvas user mention | The member chip on the grey slug surface (`rgba(29,28,29,.06)`, body text), no hover change | `rgba(232,232,232,.06)`, `#f8f8f8` |
| Attachment mention | Bare link on the file name — link colour, no chip, no underline | same |
| Tag | `inline-flex`, `24px` tall, `padding: 0 4px`, radius `4px`, `gap: 4px`, `rgba(29,28,29,.06)` with body text | `rgba(248,248,248,.06)` with `#f8f8f8` |
| Citation | `inline-flex` pill, `12px/17.6px`, `padding: 1px 2px`, `margin-bottom: 4px`, radius `3px`, `vertical-align: middle` (the line grows to 26.7px), mention-blue surface and hover; contents flex with `gap: 4px`: bold index, `·`, a `12px` glyph (web sources) and the display name; memory citations wrap in a `padding: 0 4px` button box. Sources the workspace cannot find render a grey "missing" pill with a warning glyph | same colours as the mention chip |
| Lists, quotes | unchanged from the July measurements (`li` margin `28px`, `::before` `22px × 15px` glyph gutter; quote `padding-left: 16px`, `4px` bar) — verified exact | same |
### Table block (measured September 5, 2026)

All three table goldens (`table`, `table-basic-w580`, `table-align-wrap-w580`)
are pixel-exact. The renderer now mirrors the Builder's per-cell hairline
model instead of drawing an outer frame: the `<table>` pads `4px 0` and has
no border; each cell draws `border-right` and `border-bottom`
(`rgba(94,93,96,.13)` / `rgba(121,124,129,.3)`), header cells add
`border-top`, first-column cells `border-left`, and the four corner cells
round their outer corner to `4px`. Every row is `28px` (header included), cells
pad `2px 12px 0`, and wrapped cells use `overflow-wrap: normal` so a word the
column was sized to fit never splits. `raw_number` cells still render blank in
the Builder, so the `table` fixture uses `raw_text` numerals (unit tests cover
`raw_number`).
### Alert block (measured September 5, 2026)

The `alert` golden is exact except for the level glyphs. Chip: `48px`
fit-content, `padding: 12px 16px` inside a `1px` border, radius `8px`,
`margin: 8px 0`; `20px` glyph, `12px` gap, `15px/22px` message (body tone
light, `#f8f8f8` dark). Surfaces are translucent tints over the message
background — default `#eaeaea`, info `rgba(54,197,240,.13)`, warning
`rgba(255,198,0,.18)`, error `rgba(255,129,170,.13)`, success
`rgba(76,200,148,.25)`; dark default `#212428` with a `rgba(121,124,129,.5)`
border, info `rgba(3,102,150,.25)`, warning `rgba(160,115,0,.18)`, error
`rgba(180,21,65,.25)`, success `rgba(16,111,77,.33)` — which composite to the
opaque tokens the renderer already used. Glyph tints: default `#5e5d60` /
`#9a9b9e`, info link blue, warning `#6b5000` / `#dea700`, error `#c01343` /
`#de678a`, success `#007a5a` / `#3daa7c`; the error glyph is the same triangle
as warning.

### Image block (measured September 5, 2026)

The `image` and `image-oversized` goldens match at `maxDiffPixels: 0`; the
only raw differences are anti-aliased edges of the caret, which the Builder
draws from its "Slack v2" icon font (`\ue271` down, `\ue272` right) and the
renderer from its own 7×4px triangle. Rest, hover, keyboard-focus, and
collapsed states were each checked against a matching Builder capture.

| Target | Light | Dark |
| --- | --- | --- |
| Block | `margin: 8px 0`; the first block in a payload drops its top margin (`p-image_block--no_top_margin`) | same |
| Caption row | `22px` line; title `13px/18px` in `rgb(97, 96, 97)`, then the file size in parentheses (`(777 B)`, `(5 kB)`, `(1 MB)` — Slack's `convertFilesize` with no precision: whole bytes below 1000, otherwise `Math.round` per decimal unit), then the caret | title `#9a9b9e`-family context tone |
| Caret trigger | `15×16.7px` inline-block button, `margin-top: -4px`, sitting `2px` below the caption's content top; `15px` glyph in the link tone `rgb(18, 100, 163)`; no hover change; `:focus-visible` = the standard ring on an `8px` radius | glyph `rgb(43, 165, 206)` |
| Collapsed | the Builder swaps to the right caret glyph (no rotation) and removes the image; the caption row keeps its height | same |
| Preview box | the natural size shrunk to fit `600×400` and **floored** to whole pixels (`1080×1080 → 400×400`, `1280×720 → 600×337`, `1280×854 → 599×400`), then `max-width: 100%` of the column keeps that ratio (`599×400` renders `580×387.3` in a 580px column); `5px` below the caption; radius `8px`; `box-shadow: inset 0 0 0 1px rgba(0,0,0,.1)` over the image (an inset outline in the renderer, since an `<img>` paints over inset shadows) | same hairline |
| Context image element | `20×20`, radius `2px`, inline on the text baseline (so a `22px` row grows to `25px`), `4px` spacer after; no hairline | same |

### Video block (measured September 5, 2026)

The `video` golden matches at `maxDiffPixels: 0`; raw differences are the
caret and play glyph edges (Slack's icon font `\ue271` / `\ue539` versus our
triangles). Rest, poster hover, keyboard focus, and collapsed states were
checked against Builder captures; the poster box was probed with 4:3, 16:9,
and square thumbnails and a payload without author, provider, or URLs.

| Target | Light | Dark |
| --- | --- | --- |
| Block | `padding: 8px 0` (no first-block exception); rows are omitted when their fields are absent | same |
| Byline | `15px/22px`; `16×16` provider icon (`radius 2px`, `vertical-align: middle`, `margin: 0 8px 3px 0` — the middle alignment lifts the row to `22.7px`, so everything below sits at a `.7` offset), provider name `900` in the body ink, ` \| ` in the border tone `#dddddd`, author in the context tone `#616061` | name `#d1d2d3`, separator `#35373b`, author `#ababad` |
| Description | `15px/22px` body ink | `#d1d2d3` |
| Title row | link tone with `title_url` (plain body ink without), then a space and the `15px` caret trigger (same geometry and glyph swap as the image block) | link `#2ba5ce` |
| Poster box | fixed `360×283` (`padding-top: 78.61%` aspect box) whatever the thumbnail's ratio, `max-width: 100%`, `24px` reserved to the right, black backing, thumbnail `object-fit: contain`; no radius on the box | same |
| Play control | full-size unstyled button (`radius 4px`; `8px` when focused) plus a `30px` pill at `16px` from the bottom-left: `rgba(29,28,29,.8)`, `radius 4px`, `padding 4px 8px 4px 6px`, `20px` filled play glyph (`13×14px` rounded triangle), `8px` gap, "Video" `15px/700` white | same (white on the scrim in both themes) |
| Poster hover | `linear-gradient(rgba(29,28,29,0), rgba(29,28,29,.7) 70%)` over the whole box, `radius 4px` | same |
| Poster focus | Slack's ring is drawn on the full-size button but clipped by the aspect box, so only 8px corner arcs remain visible; the renderer keeps the whole ring (documented divergence, see below) | same |

### Markdown block (measured September 5, 2026)

The Builder converts a `markdown` block into Block Kit blocks laid out flush
(no 4px frame): `#`–`####` headings become header blocks (`margin: 4px 0`,
never the 15px top margin), tables become table blocks (`padding: 4px 0`),
`---` becomes a divider (`margin: 4px 0 8px`), and everything else runs in
rich_text where every blank line is an 8px `c-mrkdwn__br` spacer. Code fences
share the rich-text code panel; task lists are `rich_text_list` check lists
(16px icon slot, 8px before the text). The `markdown` golden matches except
for the task-check and copy glyphs.

| Boundary | Gap |
| --- | --- |
| paragraph → list, list → paragraph | `8px` |
| paragraph → code fence, code fence → paragraph | `8px` spacer + `4px` panel margin |
| paragraph → quote, quote → paragraph | `8px` spacer + `4px` quote margin |
| paragraph → table, list → table | `8px` spacer + `4px` table padding |
| table → paragraph, heading → paragraph, rule → paragraph | the block's own margin only (`4px`, `4px`, `8px`) |
| paragraph → heading | `8px` spacer + `4px` heading margin |

Divergence kept: the Builder flattens a blockquote nested inside a task item
into the item's text and drops the nested task list; the renderer keeps the
CommonMark structure (`markdown-task-layout` stays pending with that reason).

### Image block (measured September 5, 2026)

The `image` and `image-oversized` goldens match at `maxDiffPixels: 0`; the
only raw differences are anti-aliased edges of the caret, which the Builder
draws from its "Slack v2" icon font (`\ue271` down, `\ue272` right) and the
renderer from its own 7×4px triangle. Rest, hover, keyboard-focus, and
collapsed states were each checked against a matching Builder capture.

| Target | Light | Dark |
| --- | --- | --- |
| Block | `margin: 8px 0`; the first block in a payload drops its top margin (`p-image_block--no_top_margin`) | same |
| Caption row | `22px` line; title `13px/18px` in `rgb(97, 96, 97)`, then the file size in parentheses (`(777 B)`, `(5 kB)`, `(1 MB)` — Slack's `convertFilesize` with no precision: whole bytes below 1000, otherwise `Math.round` per decimal unit), then the caret | title `#9a9b9e`-family context tone |
| Caret trigger | `15×16.7px` inline-block button, `margin-top: -4px`, sitting `2px` below the caption's content top; `15px` glyph in the link tone `rgb(18, 100, 163)`; no hover change; `:focus-visible` = the standard ring on an `8px` radius | glyph `rgb(43, 165, 206)` |
| Collapsed | the Builder swaps to the right caret glyph (no rotation) and removes the image; the caption row keeps its height | same |
| Preview box | the natural size shrunk to fit `600×400` and **floored** to whole pixels (`1080×1080 → 400×400`, `1280×720 → 600×337`, `1280×854 → 599×400`), then `max-width: 100%` of the column keeps that ratio (`599×400` renders `580×387.3` in a 580px column); `5px` below the caption; radius `8px`; `box-shadow: inset 0 0 0 1px rgba(0,0,0,.1)` over the image (an inset outline in the renderer, since an `<img>` paints over inset shadows) | same hairline |
| Context image element | `20×20`, radius `2px`, inline on the text baseline (so a `22px` row grows to `25px`), `4px` spacer after; no hairline | same |
| Hover chrome (measured 2026-09-06) | Hovering the image reveals a `72×40` toolbar `10px` inside its top-right corner: white, radius `12px`, the popover ring plus `0 1px 3px rgba(0,0,0,.08)`, `4px` padding, holding two `32px` icon buttons with `20px` glyphs in `#454447` — "Open in new window" (the image URL, new tab) and "More actions", whose `300px` menu opens top-aligned `4px` before the toolbar with "Copy link" and "Hide image". After `300ms` the alt text appears as a tooltip `8px` above the image, centred: `13px/700` white on `#1d1c1d`, `8px/12px` padding, radius `8px`, max-width `200px`, with a `9px` diamond arrow straddling its bottom edge | toolbar `#1a1d21` with ring `rgba(232,232,232,.13)`, glyphs `#b9babd`; tooltip `#f8f8f8` on `#212428` |

### Surfaces: modal and home tab (measured September 6, 2026)

Captured in the Builder's modal (472px column) and home (610px column) views
with the same block sets (`modal-*` and `home-*` goldens; all match except
for control glyphs and the 16px context image's resampling). The Builder's
modal preview caps at a 640px card whose 494px body scrolls — a taller
payload grows a scrollbar (464px column) and composites the text differently,
so the modal fixtures stay short and the capture tooling hides that
scrollbar.

| Target | Message | Modal | Home |
| --- | --- | --- | --- |
| Block rhythm | 4px between block frames | every block after the first carries a 12px wrapper margin (`4px` before `context` and `divider`); `context`/`divider`/`section`/`actions` drop their own block margins; the root ends flush | as message |
| Control size | small: `28px`, `13px` text, button radius `4px`, button floor `56px` | small in `actions` and section accessories; medium in `input` blocks | medium everywhere |
| Medium button | — | `36px`, `15px/700`, radius `8px`, padding `0 8px 1px`, floor `80px` | same |
| Medium select | — | `36px` pill, insets `12px`, `15px` value on a `22.5px` line, `20px` caret `12px` from the end; placeholder keeps only the horizontal 1px inset | same |
| Medium text field | — | `36px`, `15px`, padding `4px 12px`, radius `8px`; email/URL glyph `15px` in a `24px` slot `4px` in, text `28px` in; multiline unchanged (`104px`, `8px 12px 4px`) | same |
| Medium pickers | — | datepicker `256px` (`100%` in input blocks), padding `32/36`, `15px` glyph `12px` in, `36px` caret button; timepicker `190px`, padding `32/32`; datetimepicker columns fill the block in input blocks | same |
| Medium overflow | — | `31x36`, radius `8px`, `15px` glyph | same |
| Default placeholders | "Write something", "Enter an email address", "Enter a URL", "Enter a number" | same | same |
| Actions block | rows 8px apart with 8px above the first; 5 visible elements, then "+ N more" (outline, `padding 0 12px`); checkbox/radio groups take a full row; `8px` bottom margin | two stretched columns `calc(50% - 8px)` wide, 8px apart (`228px` in 472); no bottom margin | as message, medium |
| Section accessory | `8px` after the text, `4px` bottom margin, intrinsic width | `12px` after the text, flush; button floor `120px`, select `195px` | as message |
| Checkbox / radio accessory | stacks under the text, full width, `4px` above and below | stacks under the text, `8px` above | as message |
| Image block | caption row (title, size, caret) then the preview 5px below | preview first, centred; title row (13px, centred) beneath; no caret, size, or 5px gap | preview first, `5px` down; title row beneath; `8px` block margins |
| Context image element | `20px` | `16px` | `20px` |
| Header | `4px` margins | same | same |

### file_input and rich_text_input (measured September 5, 2026, modal view)

Both elements are modal-only ("File_input block element allowed for modals
only"), so the `special-inputs` golden is a 472px modal capture. It matches
except for the upload, composer tool, formatting, emoji, and caret glyphs.

| Target | Light | Dark |
| --- | --- | --- |
| `file_input` | a medium outline button ("Upload File", `15px/700`, `padding 0 12px 1px`, radius `8px`, `16px` file-upload glyph `4px` before the label) inside a `fieldset` whose `legend` is the block label; the fieldset ends with a `20px` margin | same chrome, `#f8f8f8` label ink |
| Composer card | `1px` `rgba(29,28,29,.13)` border, radius `4px`, white | `#222529` fill, `#565856` border |
| Formatting bar | `38px`, `padding 4px`, `#f8f8f8`, top radius `8px`; ten `28x28` icon buttons (`margin 2px 2px 0`, `padding 2px`, radius `4px`, `18px` filled glyphs in `rgba(29,28,29,.7)` at **30% opacity** while unfocused) in groups of 4/3/3 split by `1x20px` `rgba(29,28,29,.13)` separators on `2px 4px` margins | `#222529` bar, glyphs `rgba(232,232,232,.7)`, separators `rgba(232,232,232,.13)` |
| Editor | `min-height 38px`, `padding 8px 12px`, `15px/22px` body ink | `#d1d2d3` |
| Footer | `40px`, `padding 0 4px 0 6px`, buttons `28x28` on `2px` margins in `#454447`; the formatting toggle is active with a `21x1.5px` underline `4px` above the button's bottom; emoji button beside it | `#b9babd` |
| Focus | the upload button takes the standard ring (the Builder also pops a tooltip, which is not block chrome) | same |

## Builder design tokens

Relevant computed CSS custom properties:

| Token | Light | Dark |
| --- | --- | --- |
| `--dt_color-content-pry` | `#1d1c1d` | `#f8f8f8` |
| `--dt_color-content-sec` | `#454447` | `#b9babd` |
| `--dt_color-content-hgl-1` | `#1264a3` | `#2ba5ce` |
| `--dt_color-ctr-pry` | `#fff` | `#212428` |
| `--dt_color-ctr-sec` | `#f8f8f8` | `#212428` |
| `--dt_color-otl-sec` | `#5e5d6073` | `#797c8180` |
| `--dt_static_radius-xlarge` | `12px` | `12px` |
| `--dt_static_type-size-caption` | `13px` | `13px` |
| `--dt_static_type-weight-bold` | `700` | `700` |

## DOM landmarks

The Builder's preview structure at this point was:

```text
.p-bkb_preview__message
  .p-bkb_preview__app_icon
  .p-bkb_preview__content
    .p-bkb_preview__app
    .p-block_kit_renderer
      .p-block_kit_renderer__block_wrapper
        .p-section_block | .p-divider_block | .p-actions_block
```

Slack's generated class names are observation landmarks only. The package uses
semantic StyleX tokens and does not copy those names.

## Charts, tables, and spacing (observed July 21, 2026)

Harvested from the authenticated Builder desktop message preview in Chrome 150
at renderer widths 380px, 580px, and 900px (900px forced with a CSS override
on the Builder preview column; Slack's chart component reflows to whatever
container it is given, so the responsive behavior is still Slack's own).
Fixtures: pie charts with 2/5/12 segments, bar/line/area charts with 1/3/6
series over six categories, `table` with alignment and wrap settings,
`data_table` with pagination, a header→rich_text→table→section→divider→
section→chart→context spacing sequence, header levels 1–4, rich-text lists,
quote, preformatted, and context. 100 captures total (50 per theme). All
values below are computed-style observations unless marked inferred.

### data_visualization card

| Target | Light | Dark |
| --- | --- | --- |
| Card border | `1px solid rgba(94, 93, 96, 0.13)` | `1px solid rgba(121, 124, 129, 0.3)` |
| Card radius | `12px` | same |
| Card background | `rgb(255, 255, 255)` | `rgb(26, 29, 33)` |
| Card width rule | `clamp(400px, container, 624px)`; horizontal scroll below 400 | same |
| Content padding / layout | `12px` all sides; flex column; `gap: 8px` | same |
| Title | `h3`, `18px/24px`, weight `900`, body font | same, `rgb(248, 248, 248)` |
| Block margin (scroll wrapper) | `8px 0` | same |

### Chart plot geometry (SVG, no viewBox — redrawn per width)

| Target | Observed |
| --- | --- |
| Drawing tech | Inline SVG, absolute pixel coordinates, `width = card − 26`, `height: 360` fixed |
| Responsiveness | Reflow: coordinates recomputed per width; tick count and legend unchanged at 380/580/900; no label rotation or truncation with short labels |
| Plot x-range | Bars: `[74, svgWidth]` (74px left gutter for y ticks + y label). Lines/areas: `[74, svgWidth − 3 − w/2]` where `w` is the last category label's advance width measured with the body font (`13px Slack-Lato`) — the Builder emits an 18px-tall invisible box of exactly that width behind every tick label. Verified 2026-09-06 on "Jun" (19.812 → 541.094), "Wed" (26.871 → 537.5645) and "12:00" (33.41 → 534.295) |
| Plot y-range | `[9, 334]`; grid lines snapped to `floor(y + 0.25) + 0.5` (fractions below .75 fall to their own row; fitted to 14 gridlines across 80-, 120- and 500-max axes, 2026-09-06) |
| Gridlines | Horizontal only, `#5e5d6021` light / `#797c814d` dark, from `x=74` to the plot's right edge (bars: `svgWidth`; lines/areas: the last point). The bottom gridline is stroked twice — gridline plus the axis domain line — so its alpha composites to `rgb(215, 215, 215)` on white |
| Y ticks | ~5 "nice" ticks (0/20/40/60/80 for max 83); labels right-anchored at `x=66`, vertically centered |
| X ticks | Bar charts: one per category at band centers of `[74, svgWidth]`. Line/area charts: at the point positions themselves. Baseline `y=351`; anchor middle |
| Tick text | `13px`, `Lato, Slack-Lato, appleLogo, sans-serif`, `text-rendering: optimizeLegibility`, fill `#5e5d60` light / `#9a9b9e` dark. "Lato" resolves to a dedicated latin + latin-ext face the Builder loads (`lato-latin-latin-ext-bff7dd0.woff2`), not Slack-Lato; the parity harness vendors it. `color` on all chart text (title, axis titles, legend) is `#1d1c1d` light / `#f8f8f8` dark — brighter than body text in dark |
| X axis label | Below ticks: `text-align: center`, `13px` weight `700`, content color, `padding: 8px 0 0 74px`. Cartesian charts always reserve this strip (8px tall when `x_label` is absent) |
| Y axis label | Absolute strip `left: 0, top: 8, width: 18px, height: 326px`, flex-centered; a horizontal `13px/18px` weight `700` box turned with `rotate: -90deg` (not a vertical writing mode — the glyph rasterization differs) |
| Bars | Rounded top corners `4px`; flat bottom at `y=334`; grouped per category |
| Bar group padding | Outer margin per band: `12.4px` (1 series), `9.2px` (3), `6px` (6) of an 80px band; gap between bars `= 0.1 × bar width`. Interpolation for other counts is inferred: `outer = band × clamp(0.175 − 0.02 × series, 0.075, 0.155)` |
| Lines | `stroke-width: 2`, `stroke-linejoin: bevel`, no fill; one cubic Bézier per segment. Control points (fitted 2026-09-06, every control point of nine series reproduced to 0.001px): for interior point `P` with neighbours `A`, `B`, `d1 = |P − A|`, `d2 = |B − P|`, the control before `P` is `P − 0.5 · d1/(d1 + d2) · (B − A)` and the one after is `P + 0.5 · d2/(d1 + d2) · (B − A)` (Chart.js `splineCurve`, tension 0.5); at a local peak or trough both controls take `P.y`; the first and last controls collapse onto their points. Coordinates are serialised to 4 decimals. Series are stroked in data order |
| Areas | Same curve, closed along the baseline (`L x 334` through every point, then `Z`); fill is the per-series pastel tint at `fill-opacity: 0.7`. All fills are painted before any stroke, and the series are ordered by their peak value, highest first (ties keep data order), so a taller area never hides a shorter one |
| Pie | Center `(svgWidth/2, 180)`, radius `144`; slices clockwise from 12 o'clock in data order; slice stroke `2px` in card background color, `stroke-linejoin: round`; no data labels |
| Legend | Below plot; flex, wrap, `justify-content: center`, `gap: 8px`, `padding: 8px 0 0 74px` (cartesian) / `8px 0 0 0` (pie) |
| Legend item | Swatch `10px × 10px`, fully rounded; label `13px/18px`; swatch–label gap `8px`; 12 segments wrap to 2 rows at 580px |

### Chart series palette (fill/stroke by series index)

| Index | Light | Dark | Area tint light | Area tint dark |
| --- | --- | --- | --- | --- |
| 1 | `rgb(233, 104, 37)` | `rgb(213, 106, 55)` | `rgb(255, 237, 229)` | `rgb(56, 16, 0)` |
| 2 | `rgb(32, 162, 113)` | `rgb(37, 155, 105)` | `rgb(227, 255, 243)` | `rgb(5, 36, 27)` |
| 3 | `rgb(196, 116, 211)` | `rgb(178, 110, 195)` | `rgb(249, 237, 255)` | `rgb(32, 2, 33)` |
| 4 | `rgb(14, 157, 211)` | `rgb(22, 153, 202)` | `rgb(227, 248, 255)` | `rgb(0, 26, 45)` |
| 5 | `rgb(239, 62, 117)` | `rgb(217, 76, 117)` | `rgb(255, 232, 239)` | `rgb(48, 0, 5)` |
| 6 | `rgb(72, 100, 210)` | `rgb(77, 101, 197)` | `rgb(240, 243, 252)` | `rgb(4, 11, 61)` |
| 7 | `rgb(200, 70, 0)` | `rgb(228, 160, 127)` | not observed | not observed |
| 8 | `rgb(14, 103, 77)` | `rgb(141, 210, 181)` | not observed | not observed |
| 9 | `rgb(97, 31, 105)` | `rgb(216, 186, 225)` | not observed | not observed |
| 10 | `rgb(0, 113, 164)` | `rgb(88, 189, 222)` | not observed | not observed |
| 11 | `rgb(158, 11, 46)` | `rgb(230, 167, 186)` | not observed | not observed |
| 12 | `rgb(40, 64, 169)` | `rgb(137, 155, 220)` | not observed | not observed |

Area tints 7–12 were not observable (max 6 series captured); the renderer
falls back to the stroke color at low opacity for those indices (inferred).

### table block

| Target | Light | Dark |
| --- | --- | --- |
| Table sizing | Auto layout, content width (not stretched); horizontal scroll wrapper when overflowing | same |
| Table vertical padding | `4px 0` on the table box | same |
| Grid lines | Every cell `border-right` + `border-bottom`; header adds `border-top`; first column adds `border-left`; all `1px solid rgba(94, 93, 96, 0.13)` | `rgba(121, 124, 129, 0.3)` |
| Cell padding | `2px 12px 0` with cell height `28px` acting as a min-height (single line renders 28px tall; wrapped content grows to `2px + N × 22px + 1px`) | same |
| Cell font | `15px/22px`; header weight `700`, body `400` | same |
| Header background | none (transparent — no fill) | same |
| Row striping | none | same |
| Alignment | `column_settings[].align` maps to `text-align` | same |
| Wrapping | default `white-space: nowrap`; `is_wrapped: true` → `normal` (no min-width) | same |
| Corner radius | none | same |

### data_table block

| Target | Light | Dark |
| --- | --- | --- |
| Outer margin | `4px 0` | same |
| Header bar | flex, `gap: 8px`, `padding: 8px 4px`; title `15px` weight `900` | same |
| Filter input | `28px` tall, radius `8px`, border `rgba(94, 93, 96, 0.45)`, background `#fff`, `13px`, ~`188px` wide, search icon | border `rgba(121, 124, 129, 0.5)`, bg `rgb(26, 29, 33)` |
| Icon buttons | `28px × 28px`, radius `8px`, border same as filter input, transparent bg | same |
| Grid container | radius `12px`, background `rgba(29, 28, 29, 0.06)`, `padding: 0 4px` | `rgba(248, 248, 248, 0.06)` |
| Header row | `36px` tall, transparent on container band; cells `13px/18px` weight `700`, color `rgb(69, 68, 71)`; sort buttons `padding: 0 12px`, radius `8px` | color `rgb(185, 186, 189)` |
| Body rows | `48px` tall; cells on `#fff` card | `rgb(26, 29, 33)` |
| Body row card | first row top corners / last row bottom corners radius `8px`; rows separated by `1px solid rgba(94, 93, 96, 0.45)` top borders | `rgba(121, 124, 129, 0.5)` |
| Pagination | inside container: chevron buttons `20px`, radius `8px`; page buttons `20px`, radius `4px`, `padding: 0 6px`, `13px`; active page `background: rgb(0, 122, 90)`, white text; inactive `rgba(29, 28, 29, 0.7)` | inactive `rgba(232, 232, 232, 0.7)` |
| Unpaginated | a `4px` strip remains under the last row when no pagination renders (container `136px` for a header plus two rows) | same |
| Band height (measured 2026-09-06) | header + `min(rows, page_size)` × `48px` body rows + the `32px` footer whenever the unfiltered table needs paging; a later page or a filter that leaves fewer rows keeps the height (blank rows), and a filter down to one page hides the pager but keeps the footer. Cell text sits `13px` under the cell's top edge rather than centred, so a one-row page (top and bottom borders) prints at the same offset | same |
| Column header menu | each header is a `28px` sortable button (`padding: 0 12px`, `4px` gap, `aria-haspopup`); clicking opens a `200px` c-menu flush under it with a `26px` "Sort" caption (`13px`, `rgba(29,28,29,.7)`, `4px/24px` padding) and Ascending / Descending items carrying `16px` arrow glyphs in a `20px` slot `8px` before the label; the sorted header grows a `16px` arrow after its label. Numbers sort by `value`, text by locale | menu on `#222529`, caption `rgba(232,232,232,.7)` |
| Search | the search button becomes a `256px` c-filter_input in place (`28px`, radius `8px`, control border, `4px` insets, a `20px` search glyph then a `13px` input with placeholder "Filter table…"); focused, the link-blue ring replaces the border. Text adds an underlined `13px` "Clear" link `8px` from the field's end in `#5e5d60`; matches wear `rgba(255,198,0,.18)` | Clear `#9a9b9e`; highlight `rgba(160,115,0,.18)` with `#dea700` text |
| More actions | a `300px` c-menu flush under the button: "Copy table" (tab-separated rows to the clipboard) and "Download table" (CSV), each with a `16px` glyph | same chrome as the sort menu |
| "View <caption>" | a viewport-centred dialog inset `28px` on every side (at most `1280px` wide): `70px` title bar (`20px/28px` padding, `22px/900` caption, `36px` close button `20px` from the end), the filter field stretched across a `36px` row, then every row without paging. Its header row is a `50px` box of its own — the band tint, a control-border hairline all round, radius `8px` — and the body card hangs off it without a top border, rows parted by `1px rgba(94,93,96,.13)` dividers (rows `49px`, the last `50px` with its bottom border) | `#1a1d21`; dividers `rgba(121,124,129,.3)` |

### Id-only rich text elements (measured September 6, 2026)

`team` mentions, `canvas_message_unfurl` (accepting only `root_message_ts` and
`root_message_channel`) and `salesforce_data_field` (accepting only
`salesforce_record_id`) render nothing in the Builder: the client fetches what
to show and the payload carries no text. The renderer prints nothing for them
(a `team` mention appears only when the host's `team` resolver names it).
Synthetic `usergroup` ids are rejected by the Builder, so that chip remains
unmeasured.

### Inter-block spacing rhythm

The Builder separates consecutive block wrappers by exactly `4px` (its drag
wrapper applies `padding: 4px 0; margin: -4px 0`, which the renderer already
mirrors via the shared block frame). On top of that rhythm each block type
carries its own margins:

| Block | Margin (within wrapper) |
| --- | --- |
| header | `15px 0 4px`; first block in payload: `4px 0 4px` |
| rich_text | `0` |
| table | `0` (the `4px 0` lives on the table box) |
| section | `8px 0 4px` (first block: top `0`, per earlier baseline) |
| divider | `4px 0 8px` |
| data_visualization | `8px 0 8px` |
| data_table | `4px 0 4px` |
| context | `4px 0 4px` |

### header block levels

| Level | Element | Font | Weight |
| --- | --- | --- | --- |
| none (default) | `h2` (flat scale) | `15px/22px` | `900` |
| 1 | `h1` | `18px/24px` | `900` |
| 2 | `h2` | `15px/22px` | `900` |
| 3 | `h3` | `15px/22px` | `700` |
| 4 | `h4` | `15px/22px` | `700` |

### Rich text details

| Target | Light | Dark |
| --- | --- | --- |
| Bullet list | `ul` has no padding; `li` margin-left `28px`; bullets are "Slack v2" icon-font glyphs in an inline-block `::before` (`22px × 15px`, `margin: 0 6px 0 -28px`); measured glyphs: `6.5px` disc, `7.5px` ring, `7px` square, cycling by depth. The renderer reproduces them with background gradients | same |
| Ordered list | `li` margin-left `20px` + padding-left `8px`; native markers decimal/lower-alpha/lower-roman by depth | same |
| Adjacent lists | no vertical gap between sibling lists | same |
| Quote | `padding-left: 16px`, margin `4px 0`; `::before` bar `4px` wide, full height, radius `8px`, background `rgb(221, 221, 221)` | bar `rgb(185, 186, 189)` |
| Preformatted | `padding: 8px`, radius `4px`, border `1px solid rgba(29, 28, 29, 0.13)`, background `rgba(29, 28, 29, 0.04)`, `12px/18px` mono, margin `4px 0`, `tab-size: 4` | border `rgba(232, 232, 232, 0.13)`, bg `rgba(232, 232, 232, 0.04)` |
| Context text | `13px/18px`, `rgb(97, 96, 97)`; element row is a `22px` line box; `16px` spacer between elements | `rgb(209, 210, 211)` wrapper color (text tone unchanged) |
| Date element (verified 2026-09-06, `rich-dates` golden exact) | Plain inline text (`c-mrkdwn__date`, no chrome; a `c-link` when the element has a url) in the viewer's zone: `{time}` `2:46 AM`, `{time_secs}` `2:46:40 AM` (12-hour, no leading zero), `{date_long}`/`{date_long_pretty}` `Wednesday, July 3rd, 2024`, `{date}`/`{date_pretty}`/`{date_long_full}` `February 18th, 2014`, `{date_short}`/`{date_short_pretty}` `Feb 18, 2014`, `{date_num}` `2024-07-03`, `{date_slash}` `02/18/2014`, `{ago}` `2 years ago`; `style.bold` applies to the whole run. The renderer reads UTC without a clock on the server and re-labels in the viewer's zone after mount | same |
| Color element | The hex text followed by a `13px` inline-block swatch: radius `3px`, `1px` border `rgb(97, 96, 97)`, `2px` before it, filled with the value | same |

### Control icon glyphs (measured 2026-07-22 from the 2026-07-21 Builder captures)

Glyph geometry was measured offline from the Builder golden captures stored
in `apps/visual-tests/test/visual/goldens` (deviceScaleFactor 1, so pixels are CSS
px). "Ink" is the bounding box of non-background pixels. The renderer vendors
Lucide glyphs (see `src/icons.tsx`) sized so their ink matches the measured
ink.

| Surface | Slack glyph (observed) | Ink (w×h) | Color | Lucide glyph @ size |
| --- | --- | --- | --- | --- |
| Overflow button | three round dots | 12×3 | `#1d1c1d` | `ellipsis` @ 16 (ink 12×2.7) |
| Datepicker calendar | calendar with day dots | 12×12 | `#797879` | `calendar-days` @ 16 (ink 12×12) |
| Datepicker chevron | chevron-down | 9×6 | `#616061` | `chevron-down` @ 16 (ink 9.3×5.3) |
| Single-select chevron | chevron-down | 10×6 | `#1d1c1d` | `chevron-down` @ 16 |
| data_table filter magnifier | search | 10×10 | `#1d1c1d` (body ink, not secondary) | `search` @ 13 (ink 10×10) |
| data_table expand button | four-corner out arrows | 13×14 | `#454447` | `expand` @ 18 (ink 13.5×13.5) |
| data_table kebab button | three vertical dots | 2×12 | `#454447` | `ellipsis-vertical` @ 16 (ink 2.7×12) |
| data_table pagination chevrons | thin chevron | ~6×8 | `#9b9b9c` | `chevron-left`/`chevron-right` @ 14 (ink 4.7×8.2) |
| Alert level glyphs | info circle / alert triangle (warning *and* error) / check circle | 18×18 | level-tinted | `info` / `triangle-alert` / `circle-check` @ 20 |
| Card `slack_icon` ("rocket") | rocket | 20×20 | `#1d1c1d` | `rocket` @ 24 (ink 20×20) |

Additional observations from the same captures:

- The Builder's *error* alert shows the same triangle glyph as *warning*
  (tinted red), not a circled exclamation; the *default* alert shows the
  Slack mark. The renderer now vendors a single-color Slack-mark path
  (`SlackMarkIcon` @ 18) for the default level and adopted the sampled
  chip palette (see the alert slice below).
- Timepicker/datetimepicker controls render as 28px pill buttons with a
  clock (and calendar) glyph at 14×14; the renderer replaced its native
  `<input type="time|datetime-local">` controls with matching pills.
- Task-card, feedback, icon-button, file, video-play, image-placeholder,
  and container-chevron glyph sizes are inferred (16–28px against adjacent
  15px/22px text): those payloads never mount in the Builder (see open
  questions).

### Builder-vs-client divergences (observed; renderer keeps documented Slack semantics)

- `table` block `raw_number` cells render blank in the Builder (its table
  renderer only knows `raw_text`/`rich_text`, matching the docs); the
  renderer intentionally keeps showing the number.
- Adjacent `rich_text_list` elements are merged by the Builder into a single
  list using the first list's style, and the documented ordered `offset`
  field never produces a `start`; the renderer keeps separate lists and
  honors `offset`.
- The Builder's dark message surface is `rgb(26, 29, 33)` (`#1a1d21`), one
  digit off the earlier `#1b1d21` estimate; button/raised surfaces measured
  the same value.
- Overflowing tables composite at half-pixel offsets in the Builder page
  (anti-aliased hairlines split across rows) and show a subtle rounded
  corner on the outer grid; the wrapped-table parity fixture carries a small
  diff budget for this and geometry was verified equal in the DOM.
- Scrollbar rendering (macOS overlay vs classic) flips between sessions, so
  the renderer hides scroller scrollbars and the goldens are captured with
  scrollbars hidden.
- The `video` block's full-size play button gets Slack's standard focus ring,
  but an `overflow: hidden` aspect box clips it to four faint corner arcs, so
  keyboard focus on the poster is effectively invisible in the Builder. The
  renderer keeps the whole ring (same colours and 8px radius) for WCAG 2.4.7.
  The Builder plays `video_url` inline in an iframe; the renderer links the
  control to `video_url` instead of embedding third-party frames.

### Open questions (not measurable in this pass)

- The datetimepicker's calendar sits at its column's fractional x (243.328px
  columns) and Slack rasterises its text with that sub-pixel offset; the
  harness's compositing layer snaps to whole pixels, so that golden carries a
  0.7% anti-aliasing allowance (geometry and colours match).

- `container` block: the Builder preview fails to mount for any payload
  containing `type: "container"` (renderer never appears). Container chrome
  remains unmeasured; current styling is retained as-is. The same applies to
  the workflow-button, multi-select, file/rich-text-input, video/file media,
  and agent-block fixtures.
- Chart line/area spline: resolved 2026-09-06 (see "Lines" above) — the
  chart fixtures now match without a diff budget.
- Area tints for series 7–12 (max 6 series captured).
- Bar group outer padding for series counts other than 1/3/6 (formula above
  is a fit through the three observed counts).
- Y-axis gutter width with no `y_label`, very wide tick values, long/rotated
  category labels, hover states, and `data_table` sort affordances (hover
  interactions were out of scope).
- Ordered-list `offset` produced no `start` attribute in the Builder DOM; the
  renderer keeps honoring the documented `offset` field.

## Controls, alerts, cards, and content chrome (measured August 15, 2026)

Measured offline from the 2026-07-21 golden captures (buttons,
single-selects, choices-pickers, text-inputs, alert, cards, rich-inline,
rich-containers, markdown, table, section-accessories, text-layout). Values
below are adopted in `src/styles.ts`/`src/tokens.stylex.ts`; the parity
fixtures for these slices are enforced (small `maxDiffPixelRatio` budgets
cover glyph-edge rasterization only). Verified with grayscale antialiasing
and the capture-time Slack CDN Lato/Roboto Mono woff2 files served locally
by the harness (`apps/visual-tests/public/fonts` + `src/fonts.css`) —
Google's gstatic Lato v25 that `base.css` loads for consumers has subtly
different advance widths, which is a known ±1px text drift outside the
harness.

| Slice | Measured chrome |
| --- | --- |
| Buttons | 28px tall, 13px/700 label, 4px radius, 9px inline insets with a 56px minimum width, 1px bottom padding; 8px gaps between buttons; actions blocks sit on a 12px block rhythm |
| Single selects | 190×28 pill, 4px radius, 13px/400 value 8px from the border, chevron-down at the end; placeholder uses the faded control tone (dark placeholder `#9a9b9e`) |
| Checkboxes/radios | 14px boxes/circles, 1.5px border at 75% text alpha (`checkboxBorder`), 22px option line height with 8px label gap |
| Date/time/datetime | 28px pill buttons with calendar/datetime glyphs (16px in datepicker, 14px in the split datetimepicker pair); the datetimepicker renders grouped date + time buttons and a 12px/18px timezone note that wraps |
| Text inputs | single-line 28px (13px text, 4px/8px padding), multiline 104px min-height (15px text, 3 rows); email/url variants inset a 15px mail/link glyph and pad text 28px; labels 15px/700 with 4px gap, hints 13px context tone; the Builder shows no required asterisk |
| Alert | fit-content chip, 48px tall, 8px radius, 16px inline padding, 14px icon-text gap; surfaces default `#eaeaea`, info `#e5f7fd`, warning `#fff5d1`, error `#ffeff4`, success `#d2f1e4` (dark `#212428`/`#142f3e`/`#322d1b`/`#411b29`/`#17382f`); icon tints default `#5e5d60`, error `#c01343`, warning `#6b5000`, success `#007a5a`; default level shows the Slack mark @18 |
| Card / carousel | 340px card, 12px radius, 1px `#eaeaea` border (`#373a3e` dark), hero image on top, 24px `slack_icon`, meta line in context tone; carousels scroll horizontally with hidden scrollbars and edge-aware prev/next pagers; cards/carousels stack on a 20px rhythm |
| Markdown flow | wrapper is `display: block` document flow (no flex gap): 8px between blocks, headings keep 16px above / 8px below (zero above when first); whole lists promote to task lists when any item has `[ ]`/`[x]` syntax — 14px drawn checkboxes (1.5px border, 4px radius, filled + white check when done) and struck labels |
| Code panels | shared markdown fence / `rich_text_preformatted`-with-language chrome: sunken 12px-radius panel, header row with 13px language label (`#7c7a7f` light / `#797c81` dark) and a copy button (copy glyph @14, check on success), 12px/18px mono body; 12px above header, 15px below last line |
| Tables | rounded 4px outer frame drawn by the table container, cells draw internal dividers only (no doubled borders), 27px header and body row pitch |
| Broadcast mentions | `@here`/`@channel`/`@everyone` highlight: warning-yellow surface chip (`#fff5d1` light, `#322d1b` dark with `#dea700` text), 700 weight, 3px radius, 2px inline padding |
| Color swatch | 13px outer box (1px context-gray ring), 3px radius, rendered 4px *after* the hex text, 1px under the baseline |
| Section fields | two-column grid at exactly 50% each — zero column and row gap (rows sit 44px apart) |

Divergences kept deliberately (documented in the affected fixtures'
`pendingParity` notes): the Builder shows an animated loading shimmer for
unresolvable synthetic `U…` user ids and a lock "private channel" chip for
synthetic `C…` channel ids, while the renderer keeps informative `@id`/`#id`
mention chips; emoji glyphs come from the platform emoji font. Resolved
mention chrome was measured on 2026-09-06 with ids the signed-in workspace
can resolve (Slackbot, #general); the Builder rejects synthetic usergroup ids
outright and renders `team` mentions as nothing, so those two kinds keep the
same chip unmeasured. Entity slugs, tags and citations were measured the same
day against the placeholders the Builder prints for unresolvable ids; it
renders `salesforce_data_field` and `canvas_message_unfurl` as nothing at all,
where the renderer keeps a labelled slug, and file citations it cannot find
as a grey warning pill, where the renderer shows the descriptor.

## Next harvest slices

The baseline does not establish pixel parity for every permutation. Still
open: multi-selects, workflow buttons, file/rich-text/special inputs, media
(image/video/file), containers, and agent blocks — the Builder preview
fails to mount those payloads (see open questions) — plus modal/Home
surface chrome and every interaction state
(hover/focus-visible/active/disabled/selected/error/open), which the golden
set does not capture. Follow the repository `block-kit-style-harvest` skill
for each slice.
