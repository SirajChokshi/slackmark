# react-blockkit

## 0.6.0

### Minor Changes

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove public `tokens` keys `codeSurface`, `focus`, `space6`, and `textFaint`. That shrinks the published type surface, so this is a minor (0.5 → 0.6): caret `^0.5.x` would otherwise auto-install a break.

- [#244](https://github.com/SirajChokshi/slackmark/pull/244) [`a3e3977`](https://github.com/SirajChokshi/slackmark/commit/a3e3977c60702d577eeb58ee4e10d18fe72e7b44) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Open Slack's date pickers. `datepicker` fields (and the `datetimepicker`'s date half) are now search-select fields with a caret trigger that drop the Block Kit Builder's calendar: a 349px popover hanging 4px into the field (flipped above it when the viewport has no room), a 32px header with year and month chevrons around the bold month title, and a collapsed grid of 44×42 day buttons whose borders form Slack's single hairline grid, with the picked day filled link-blue, today ringed, and hovered days tinted. Arrow keys move the cursor, PageUp/PageDown change month, Enter picks (or accepts a typed MM/DD/YYYY), Escape closes. The `datetimepicker` keeps the other half of its instant when a date or time is picked, and gains Slack's "Clear selection" footer and time-list row. Every box, colour and shadow was measured in the Builder in both themes.

- [#246](https://github.com/SirajChokshi/slackmark/pull/246) [`b7eb373`](https://github.com/SirajChokshi/slackmark/commit/b7eb37309097a6d19ff7315188696adadf23e558) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Open Slack's confirmation dialogs. An element's `confirm` object — on buttons, icon buttons, overflow items, selects, date/time pickers, checkboxes and radio buttons — now opens the Block Kit Builder's dialog before `onAction` fires: the 520px card with the title, the text as written, and the deny and confirm buttons (outline and primary, or danger), falling back to Slack's "Cancel"/"OK" labels. Medium buttons gain the Builder's 12px insets, and 36px date fields in input blocks print the long date with a "Clear selection" footer while 36px fields in actions blocks keep MM/DD/YYYY.

- [#231](https://github.com/SirajChokshi/slackmark/pull/231) [`c29b323`](https://github.com/SirajChokshi/slackmark/commit/c29b323c339a6324decfb638230289b43679ac37) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's `data_table` chrome and interactions (measured 2026-09-05/06, light and dark): the header bar shows the title with search, expand, and more-actions icon buttons; columns share the width equally; body rows form one card with a single outer hairline and 8px corners; row-header cells keep regular weight; pagination controls sit 4px apart with half-opacity disabled chevrons, and the band keeps a full page's height on every page. Column headers are sort buttons that open Slack's "Sort" menu (Ascending / Descending) and grow an arrow once sorted; the search button turns into the 256px filter field in place, with a "Clear" link and highlighted matches; "More actions" offers Copy table (tab-separated, to the clipboard) and Download table (CSV); and the expand button opens the full-screen "View" dialog with the filter and every row.

- [#247](https://github.com/SirajChokshi/slackmark/pull/247) [`3da7ec3`](https://github.com/SirajChokshi/slackmark/commit/3da7ec3394c7b2bbc4af983ae3634b06853f8557) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Give message image blocks the Block Kit Builder's hover chrome (measured 2026-09-06): a raised toolbar in the image's top-right corner with "Open in new window" and "More actions" (Copy link, Hide image), and the alt text as a tooltip above the image after Slack's 300ms hover delay. `ActionMenu` can now open beside its anchor.

- [#236](https://github.com/SirajChokshi/slackmark/pull/236) [`642dabc`](https://github.com/SirajChokshi/slackmark/commit/642dabc505503740ef1cc2107fa7382e1a3a2e66) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's image block (measured 2026-09-05, light and dark): a 22px caption row with the title in the context tone, the file size in parentheses when the new `resolvers.imageSize` callback knows the byte count (Slack's `convertFilesize` rounding: "777 B", "5 kB", "1 MB"), and a link-tone caret button that collapses the image (down/right glyph swap, keyboard focus ring); the preview scales into Slack's 600×400 whole-pixel box, clamps to the column while keeping that ratio, and carries the 1px inset hairline; context image elements sit inline on the text baseline with a 4px spacer.

- [#243](https://github.com/SirajChokshi/slackmark/pull/243) [`cf8069e`](https://github.com/SirajChokshi/slackmark/commit/cf8069ebbe6a7dc886d5feccc110dab6e58e80f1) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Open Slack's popovers. Selects are now search-selects like the Block Kit Builder's: a combobox input over the painted pill, token field or summary button, and a listbox popover (4px into the control, 12px past its start, at least 322px wide) that opens on click or focus, filters as you type, follows the keyboard, marks selected rows with a check, renders option groups (headers, indented options, dividers) and option descriptions, leads input-block lists with Slack's "Clear selection" row while a value is set, and — for multi selects — tints the active row and shows the Enter keycap. A multi select in a section accessory or actions block keeps its summary button and opens Slack's picker dialog (520px card over a scrim, token field, Cancel and Confirm) rather than a list. Time pickers open the same list over the 24 hours of the day and accept a typed time. Overflow buttons open Slack's 250px action menu, whose items fill link-blue on hover and focus; picking one dispatches `onAction` with the item's `value`. Every box, colour and shadow was measured in the Builder in both themes. The native `<select>` elements are gone, so hosts that queried them should use the `combobox`/`listbox` roles.

- [#245](https://github.com/SirajChokshi/slackmark/pull/245) [`9ebda0a`](https://github.com/SirajChokshi/slackmark/commit/9ebda0a98b7a95cffbaccc17c18f979bdcbef1bb) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Rich text and mrkdwn dates read like Slack's. `{time}` and `{time_secs}` use the Builder's 12-hour clock (`2:46 AM`, `2:46:40 AM`), `{date_long_full}` carries the ordinal like `{date}`, the pretty tokens collapse to `today`/`yesterday`/`tomorrow`, and `{ago}` is relative to now. The server still renders in UTC without a clock (deterministic markup); the client re-labels every date in the viewer's zone after mount, the way the datetimepicker already did. Verified pixel-exact against the Block Kit Builder in both themes.

- [#238](https://github.com/SirajChokshi/slackmark/pull/238) [`14c58ad`](https://github.com/SirajChokshi/slackmark/commit/14c58ad7a9e0e7bb47eb194bcb364610ccd28995) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render blocks the way Slack does on each surface (measured in the Block Kit Builder's modal and home views, 2026-09-06). `surface="modal"` now spaces blocks 12px apart (4px before context and divider blocks), lays `actions` out as a stretched two-column grid, sizes `input` controls medium (36px), widens section accessories (120px buttons, 195px selects) and stacks checkbox and radio accessories under the text, and centres `image` blocks under their title. `surface="home"` renders medium controls everywhere. On every surface an `actions` block now shows its first five elements and folds the rest behind a "+ N more" button, text inputs fall back to Slack's default placeholders, and input-block pickers stretch to the block width. Medium variants are added for buttons, overflow menus, selects, text fields, and pickers.

- [#237](https://github.com/SirajChokshi/slackmark/pull/237) [`6458a88`](https://github.com/SirajChokshi/slackmark/commit/6458a88f8ec61fcbe21178f9d67b2f1f42d5e4c7) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's video block (measured 2026-09-05, light and dark): a provider/author byline (16px icon, black-weight provider name, `|` separator), the description, the title as a link when `title_url` is set, a collapse caret, and Slack's fixed 360×283 poster box that letterboxes the thumbnail on black with a "Video" play pill and hover shade. The play control now links to `video_url` (the title links to `title_url`) instead of one card-wide link, so a video block renders two anchors. `PlayIcon` is redrawn to Slack's 13×14px rounded triangle.

### Patch Changes

- [#235](https://github.com/SirajChokshi/slackmark/pull/235) [`4e37fd5`](https://github.com/SirajChokshi/slackmark/commit/4e37fd58850d53eb746a405231a8cfb72bc14a07) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render Slack's agent blocks the way the Block Kit Builder does (measured 2026-09-05, light and dark): `task_card` and `plan` become 22.5px toggle bars — a 12px status glyph (spinner, check, or ring), a 13px tertiary-tone title, and a 13px caret — that collapse their details, sources, and tasks by default (the caret turns down when expanded) and stack 8px apart; an expanded `task_card` shows its details and sources as 13px context text, and an expanded `plan` lays its tasks out as Slack's timeline — a hairline through status dots or the spinner beside 31px task headers whose details and sources are open by default; `context_actions` feedback and icon buttons become adjacent 32px unstyled icon buttons with 18px glyphs in the secondary tone.

- [#232](https://github.com/SirajChokshi/slackmark/pull/232) [`9f60df9`](https://github.com/SirajChokshi/slackmark/commit/9f60df92aec74bbeacc3755dd7676a46d2e5c9fb) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's alert chip (measured 2026-09-05, light and dark): a 1px border (visible only on the dark default level) inside the 16px insets, a 12px gap between the 20px level glyph and the message, and a 20px Slack mark on the default level.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's measured control and content chrome. Buttons gain the 28px/13px-bold geometry with a 56px floor; selects, pickers, and text inputs get Builder pill and field geometry (leading mail/link icons, grouped date+time buttons, no required asterisk); alerts use the sampled per-level palette with the Slack-mark default glyph; cards render at 340px with carousel scroll pagers; markdown switches to document flow with task-list checkboxes and shared code panels (language label plus copy button, also used by `rich_text_preformatted` with a language); tables draw a rounded outer frame with internal dividers; broadcast mentions highlight and color swatches trail their value; section fields form a gapless two-column grid.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's button chrome exactly (measured 2026-09-05, light and dark): danger buttons drop their 1px border like primary buttons, dark filled buttons use Slack's lighter `#177e56`/`#d3305d` fills, outline labels use the control text tone, hover adds Slack's two-layer shadow instead of recoloring filled buttons, presses keep the fill without the shadow, and keyboard focus draws the link-colored 1px + 5px ring on an 8px radius.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's card and carousel chrome (measured 2026-09-05, light and dark): a 36px icon slot 12px before the text column, titles on a 22.5px line with 13px/16.25px tertiary-tone subtitles, faded 13px subtext, end-aligned actions without the 56px button floor, the 8px block margins on the card itself, and a 32px carousel pager with a 20px caret centred 4px above the rail; card text takes the control tone in dark.

- [#240](https://github.com/SirajChokshi/slackmark/pull/240) [`a596906`](https://github.com/SirajChokshi/slackmark/commit/a596906932799448626f36f879bab118bfa92584) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's chart drawing. Line and area curves use Slack's spline (length-weighted tension-0.5 controls, flattened at peaks and troughs, collapsed at the ends) with four-decimal coordinates; area fills are painted below every stroke and layered by peak so taller areas sit behind; line and area plots end where the last category label still clears the edge (measured with the body font), with gridlines ending at the same point; gridlines snap like the Builder and the baseline carries the axis line's second stroke; tick text renders with `text-rendering: optimizeLegibility` and Lato-first; the y-axis title is a rotated horizontal box; and chart text is `#f8f8f8` in the dark theme.

- [#223](https://github.com/SirajChokshi/slackmark/pull/223) [`8224e6e`](https://github.com/SirajChokshi/slackmark/commit/8224e6e8077c6a30741c24dc84b9d58138333603) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's checkbox and radio groups (measured 2026-09-05, light and dark): groups shrink to their content but never below Slack's 325px floor, every option row is a 22px line with 8px underneath, option descriptions sit on their own 22px body line (secondary tone under checkboxes, tertiary under radios), labels hug the control by 1px, radios keep a 12px gap, and checked boxes use Slack's 4px radius, `#1264a3`/`#0a77a7` fills, a theme-toned 10px check, and a 3px + 2px keyboard focus ring.

- [#234](https://github.com/SirajChokshi/slackmark/pull/234) [`0b44333`](https://github.com/SirajChokshi/slackmark/commit/0b44333450816b8a34ec93e210e2ff5538323e57) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's container block (measured 2026-09-05, light and dark): a 480px card with a faint hairline and 12px radius 16px below the previous block, a 12px-padded header with the title on a 22.5px line, a 13px/16.25px secondary-tone subtitle and a trailing 15px caret, an optional header divider with 12px below it, and child blocks inset 12px with their first frame flush against the header.

- [#229](https://github.com/SirajChokshi/slackmark/pull/229) [`263b592`](https://github.com/SirajChokshi/slackmark/commit/263b5928a1da25aec7b1322c366120dec94347d8) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Lay out markdown blocks the way the Block Kit Builder converts them (measured 2026-09-05): no 4px frame padding, headings as header blocks with 4px margins, an 8px spacer after every paragraph, list, quote, or fence that has a successor (tables, headings, and rules carry only their own margins), and 3px-radius task checkboxes.

- [#241](https://github.com/SirajChokshi/slackmark/pull/241) [`f472e2f`](https://github.com/SirajChokshi/slackmark/commit/f472e2f06b54fefbf2bc292464319d0a7fe42daa) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's mention chips: user, usergroup, channel and team mentions sit on Slack's translucent blue surface (`rgba(54,197,240,.13)` light / `rgba(3,102,150,.25)` dark) with the measured `1px 2px` padding, deepen to `#0b4c8c` / `#40b3e4` on `rgba(29,155,209,.2)` when hovered, and carry a `data-mention` attribute naming their kind.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Load Lato and Roboto Mono from a CORS-safe font host so Slack-Lato actually paints in isolated previews, fill section field columns (`1fr 1fr` plus the measured 16px/8px gaps), use the faint outline token for dividers, and map homepage card `slack_icon` names `receipt` and `computer`.

- [#224](https://github.com/SirajChokshi/slackmark/pull/224) [`11a43b4`](https://github.com/SirajChokshi/slackmark/commit/11a43b4f7e2609653c83c441d47a442e41bcc62b) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's date, time, and datetime pickers (measured 2026-09-05, light and dark): the datepicker is a 220px field with the calendar glyph 8px in and a secondary-tone caret 4px from the end, the timepicker reuses the 190px select pill (clock glyph, body-tone caret), and the datetimepicker becomes Slack's fit-content row of two equal 36px pills sized by the widest content (date label, time label, or timezone caption) with 15px text and a 13px context-tone caption 4px under the time pill. Placeholders take the tertiary tone, values sit on Slack's baselines, UTC is labelled "Monrovia, Reykjavik", and keyboard focus draws the link ring in place of the border.

- [#242](https://github.com/SirajChokshi/slackmark/pull/242) [`f4479a8`](https://github.com/SirajChokshi/slackmark/commit/f4479a814561385b3ab6c27ea58d56949ad0cd93) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render rich text references the way Slack does: canvases, list records, messages, workflows, files and work objects become inline entity slugs (grey for bare ids, link-blue with a hover state when they carry a URL, tagged with `data-reference`), tags become 24px rounded chips, canvas user mentions use the grey member chip, attachment mentions are bare links, and citations are 12px pills carrying the bold index, separator, source glyph and display name (memory citations in their button box) — all measured in the Block Kit Builder.

- [#228](https://github.com/SirajChokshi/slackmark/pull/228) [`97baa3d`](https://github.com/SirajChokshi/slackmark/commit/97baa3df99f3901b946c34652564c14a8dca1861) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's rich text chrome (measured 2026-09-05, light and dark): code panels (markdown fences and `rich_text_preformatted` with a language) become Slack's 8px-padded wrapper around a bordered 12px-radius panel with a 40px header, a 32px copy icon button (hover surface, mirrored copy glyph), and 12px/18px code on a 26px pre; emoji occupy Slack's 22px inline box; broadcast mentions pad 1px 2px; color swatches sit 2px after their hex text.

- [#221](https://github.com/SirajChokshi/slackmark/pull/221) [`1715dc3`](https://github.com/SirajChokshi/slackmark/commit/1715dc3930ed8aba15be992914151c811f38d079) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render selects the way the Block Kit Builder does (measured 2026-09-05, light and dark): single selects paint a 190px pill (full width inside input blocks) with an 8px radius, a 13px value on Slack's 19.5px line, the tertiary-tone placeholder, and a 20px caret slot; multi-selects render Slack's 36px token field with 29px option tokens and remove glyphs inside input blocks and a "N selected" outline button as section accessories, instead of a native listbox. The native `<select>` stays in the tree for semantics, `onAction`, and the link-colored focus ring. Input hints move to the tertiary tone on the body line box, and input labels keep Slack's 30px label row.

- [#239](https://github.com/SirajChokshi/slackmark/pull/239) [`fb6304f`](https://github.com/SirajChokshi/slackmark/commit/fb6304f769b826f5fe63090d1f90a90206f85c15) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's modal-only inputs (measured 2026-09-05, light and dark): `file_input` renders Slack's outline "Upload File" button (16px glyph, 20px trailing space) over a hidden file input, and `rich_text_input` renders Slack's composer card — a 38px formatting toolbar with dimmed tool buttons and separators, the 15px/22px editable area padded 8px 12px, and the 40px footer with the underlined formatting toggle and emoji button.

- [#230](https://github.com/SirajChokshi/slackmark/pull/230) [`116a5d6`](https://github.com/SirajChokshi/slackmark/commit/116a5d63b9b6144478a77a047b29721cdff2e810) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Draw `table` blocks (and markdown tables) with the Block Kit Builder's per-cell hairlines (measured 2026-09-05): the table pads `4px 0` without a border of its own, every cell draws its end and bottom lines, header cells the top line, first-column cells the start line, the four corner cells round to 4px, every row is 28px, and wrapped cells break between words only.

- [#226](https://github.com/SirajChokshi/slackmark/pull/226) [`5fcdcc7`](https://github.com/SirajChokshi/slackmark/commit/5fcdcc703849b1141d18e61d0d9f2049d432acb6) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's text inputs (measured 2026-09-05, light and dark): single-line, email, URL, and number fields pad `8px 8px 7px` on an 8px radius, multiline fields pad `8px 12px 4px`, placeholders take Slack's tertiary tone, and keyboard focus draws the link ring in place of the border.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Treat `number_input` `is_decimal_allowed` as decimal (`step="any"`) only when the value is boolean `true`. Truthy non-booleans such as `"true"`, `"false"`, or `1` now use integer step like `false`.

## 0.5.2

### Patch Changes

- [#176](https://github.com/SirajChokshi/slackmark/pull/176) [`f25c075`](https://github.com/SirajChokshi/slackmark/commit/f25c0759f31b2b855e2836d994662a68461a397e) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Stop canonical Markdown parsing above a shared 64-marker blockquote/list
  structure budget and render exact source as inert text before pathological
  container work.

- [#154](https://github.com/SirajChokshi/slackmark/pull/154) [`15377e6`](https://github.com/SirajChokshi/slackmark/commit/15377e606c4c0f1646862d39ac19004fc754f785) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Associate input block labels, including safe names for blank labels, with their rendered controls.
  Keep malformed and image-shaped future payloads accessibly named without inventing image content.

- [#146](https://github.com/SirajChokshi/slackmark/pull/146) [`e705178`](https://github.com/SirajChokshi/slackmark/commit/e705178d4347e40371b45e15f39e250ef4568f41) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render markdown blocks with the canonical CommonMark and GFM parser, including
  correct delimiter flanking, nested links and formatting, code spans, tables,
  and Markdown escapes.

- [#159](https://github.com/SirajChokshi/slackmark/pull/159) [`195aa35`](https://github.com/SirajChokshi/slackmark/commit/195aa3567a9e0df81625b560f5024d11354daeda) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove unusable declaration maps from the published tarball. The package does
  not ship their referenced TypeScript sources, so consumers could not resolve
  them.

- [#169](https://github.com/SirajChokshi/slackmark/pull/169) [`ba57b5b`](https://github.com/SirajChokshi/slackmark/commit/ba57b5b83a6abb2e9de15bd3a405d11d8644145f) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve Block Kit component state across hydration and sibling reordering, including payloads with duplicate or empty block IDs.

- [#167](https://github.com/SirajChokshi/slackmark/pull/167) [`097a95f`](https://github.com/SirajChokshi/slackmark/commit/097a95fc6b4d19d135b8769ee739a3e8c47a157d) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Strictly validate Slack picker dates, times, timestamps, and timezones; reconcile viewer-local datetime defaults after cross-timezone hydration; and expose accessible picker labels.

- [#171](https://github.com/SirajChokshi/slackmark/pull/171) [`3c2f544`](https://github.com/SirajChokshi/slackmark/commit/3c2f544eb67a5116bd79c780740de9982368e131) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Treat prototype-colliding discriminator and icon names as visible fallbacks, and prevent malformed interactive callback or accessibility fields from reaching React or action handlers.

- [#166](https://github.com/SirajChokshi/slackmark/pull/166) [`492c7b5`](https://github.com/SirajChokshi/slackmark/commit/492c7b576e291afdf27a85e04e1c26384448cdcd) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve entity identifiers when fallback labels are empty, apply shortcode
  boundaries consistently across Unicode word and emoji graphemes, and keep
  malformed entity candidate scans linear.

- [#157](https://github.com/SirajChokshi/slackmark/pull/157) [`6fc7912`](https://github.com/SirajChokshi/slackmark/commit/6fc7912dd4293c22fc8329f6b4b070de60896f31) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render malformed rich-text inline and container fields as visible inert fallbacks instead of throwing or emitting invalid DOM attributes.

- [#162](https://github.com/SirajChokshi/slackmark/pull/162) [`ee9defa`](https://github.com/SirajChokshi/slackmark/commit/ee9defaeebc74c62aa7178ae0bc3dea664a80a50) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Give rendered Markdown task checkboxes accessible names derived from their task labels.

- [#165](https://github.com/SirajChokshi/slackmark/pull/165) [`3c7f8e4`](https://github.com/SirajChokshi/slackmark/commit/3c7f8e405018899b414357c201466bde42988cd1) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep character-reference-encoded Markdown link openers literal, including after
  a leading BOM, without suppressing later valid autolinks.

- [#160](https://github.com/SirajChokshi/slackmark/pull/160) [`119de8c`](https://github.com/SirajChokshi/slackmark/commit/119de8c4fc802c13dccc0222eeb23b8d3ba52b57) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Prevent an unreleased packaging regression when removing duplicate parser installs: bundled Markdown dependencies keep their required license notices in the tarball without returning to the production dependency graph.

- [#156](https://github.com/SirajChokshi/slackmark/pull/156) [`c1dc8cc`](https://github.com/SirajChokshi/slackmark/commit/c1dc8cc91f98f66ab74b88cad77cd170256c1d89) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject unsafe and control-bearing image sources across Block Kit image and video
  surfaces, and apply the same URL hygiene to rendered links.

## 0.5.1

### Patch Changes

- [#107](https://github.com/SirajChokshi/slackmark/pull/107) [`d6a29ac`](https://github.com/SirajChokshi/slackmark/commit/d6a29ac1ee74812e7f9debcb4ad47ed1ffe35fea) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Add a type-only package export for `react-blockkit/styles.css` so documented side-effect imports pass `noUncheckedSideEffectImports` under NodeNext and Bundler resolution.

- [#112](https://github.com/SirajChokshi/slackmark/pull/112) [`a6d45da`](https://github.com/SirajChokshi/slackmark/commit/a6d45da80d03a39776c6d95302e03e8fce7323f7) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Omit malformed number input bounds before rendering React DOM attributes.

- [#120](https://github.com/SirajChokshi/slackmark/pull/120) [`bfc7e3e`](https://github.com/SirajChokshi/slackmark/commit/bfc7e3e2bf43fa2370bff085b660f5eb8737e734) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Prevent malformed input values from rendering stringified junk and validate documented input bounds.

- [#106](https://github.com/SirajChokshi/slackmark/pull/106) [`9e72b35`](https://github.com/SirajChokshi/slackmark/commit/9e72b35558960f3f0ca67b29fbb7228e68ac6fbc) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Ignore malformed plain-text input length fields instead of forwarding them to React DOM controls.

## 0.5.0

### Minor Changes

- [#102](https://github.com/SirajChokshi/slackmark/pull/102) [`81891bc`](https://github.com/SirajChokshi/slackmark/commit/81891bc4445b3e60976a4840834f32b6bfe95790) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Brand `BlockKitInvariantError` and export `isBlockKitInvariantError()`.

  The package ships ESM and CJS builds, each with its own copy of the class, so
  `instanceof BlockKitInvariantError` is `false` when an error crosses that boundary.
  The class prototype now carries a `Symbol.for("slackmark.error.blockKitInvariant")`
  brand, and `isBlockKitInvariantError()` reads it — the same pattern `slackmark` and
  `slackmark-node` already use. Prefer the guard to `instanceof`.

## 0.4.0

### Minor Changes

- [#86](https://github.com/SirajChokshi/slackmark/pull/86) [`df01411`](https://github.com/SirajChokshi/slackmark/commit/df014119800fee1aedec4cadca2a17bada7ed07a) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject `input` blocks on the message surface.

  Slack accepts `input` only in modals and home tabs, but `assertBlockKitData(data, "message")` let one through. It now throws `BlockKitInvariantError` with code `surface_mismatch`, matching how `alert` is already checked for modals.

  **Breaking for validation callers.** A payload containing an `input` block that validated against the message surface before will now throw. Pass `"modal"` or `"home"` for such payloads. Rendering is unaffected: `<BlockKit />` still draws `input` blocks on every surface.

### Patch Changes

- [#93](https://github.com/SirajChokshi/slackmark/pull/93) [`2d65810`](https://github.com/SirajChokshi/slackmark/commit/2d658106ad1b2406802cb06e49528ffe0254f750) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Never throw when a block field holds a non-string value.

  `react-blockkit` renders untrusted Block Kit JSON, so any leaf can be the wrong type. Three
  fields passed their value straight to React as a child, and an object there throws
  `Objects are not valid as a React child`, which takes down the host app's whole tree rather
  than degrading one block: `file.external_id`, `raw_text`/`raw_number` cell `text` in both
  `table` and `data_table`, and `icon_button.icon` in `context_actions`. Each now falls back to
  the visible labelled fallback instead.

  Two related fields stringified into DOM attributes as `[object Object]` and are now guarded
  the same way: a non-string `block_id`, and `timepicker.initial_time` / `file_input.filetypes`.

  A new `total-rendering` suite enumerates every leaf of every seeded block and element payload,
  replaces it with an object, and asserts no throw and no `[object Object]`, so the next field
  added is covered without anyone remembering to.

- [#87](https://github.com/SirajChokshi/slackmark/pull/87) [`e24e7df`](https://github.com/SirajChokshi/slackmark/commit/e24e7dfd5466df567a28b585e9ada88387d9b9e2) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - README corrections: the surface-compatibility note now lists all thirteen surface-restricted blocks instead of three, and the inventory and fidelity links point at the docs site rather than at `docs/coverage-matrix.md`, a Before/After remediation log that no longer ships in the tarball.

## 0.3.3

### Patch Changes

- [#80](https://github.com/SirajChokshi/slackmark/pull/80) [`be8ea05`](https://github.com/SirajChokshi/slackmark/commit/be8ea0520c38b608d06ab4c1d193062049b59ad2) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix markdown task-list layout so the checkbox replaces the bullet and the label sits on the same line.

- [#82](https://github.com/SirajChokshi/slackmark/pull/82) [`6c9a240`](https://github.com/SirajChokshi/slackmark/commit/6c9a2406a0fd5161120f38cab00ca3a6587f8e38) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove internal project narrative from the published READMEs. Documentation links no
  longer explain the repository's own hosting situation, the `react-blockkit` type notes
  no longer read as a maintainer to-do, and the coverage and style-baseline pointers
  describe what those documents contain rather than the review that produced them. No
  documented behaviour changes.

## 0.3.2

### Patch Changes

- [#45](https://github.com/SirajChokshi/slackmark/pull/45) [`be518d5`](https://github.com/SirajChokshi/slackmark/commit/be518d575fed707c356a5ce4734a071c458ceafa) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Proper inline icon glyphs (vendored, dependency-free) with Slack-measured sizing across preview controls

## 0.3.1

### Patch Changes

- [#36](https://github.com/SirajChokshi/slackmark/pull/36) [`595a0a4`](https://github.com/SirajChokshi/slackmark/commit/595a0a4ae67c900d6ec0812c9ae8a37400aeff60) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Align the shared Block Kit type surface so `slackmark` converter output satisfies `react-blockkit`'s typed input in strict positions (`satisfies BlockKitData`, `readonly RenderableBlock[]`), matching the documented pairing.

  - `slackmark` narrows fields to the domains Slack accepts and the converter emits: rich text `border` is `0 | 1` (was `number`), `header.level` is `1 | 2 | 3 | 4` (was `number`; `validateBlocks` already rejected other values), `image` requires exactly one of `image_url` or `slack_file` (both were optional), and `container.child_blocks` excludes blocks Slack rejects as children (`markdown`, `data_table`, `data_visualization`, nested `container`).
  - `react-blockkit` accepts explicit `undefined` on optional properties of its hand-written block data interfaces, so `exactOptionalPropertyTypes` consumers (including `slackmark` output typed as `?: T | undefined`) assign cleanly — consistent with its `DeepReadonly`-derived types, which already did.

- [#38](https://github.com/SirajChokshi/slackmark/pull/38) [`76737d0`](https://github.com/SirajChokshi/slackmark/commit/76737d09fbcbb07c55df5ceb62eb8fff5b0c989a) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix Slack date token rendering: `{date_slash}` now renders month-first (`02/18/2014`) instead of day-first, and `{date}` / `{date_pretty}` include the ordinal and year (`February 18th, 2014`) as Slack does, instead of `February 18`.

- [#37](https://github.com/SirajChokshi/slackmark/pull/37) [`45a4101`](https://github.com/SirajChokshi/slackmark/commit/45a41011d0b1a16eb2df90392377289d71c65812) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - mrkdwn tokenizer: `<@U123|label>` user mentions now split the legacy label instead of rendering the raw `U123|label` as the handle, and labeled broadcasts (`<!here|here>`, `<!everyone|all>`) render as `@here`/`@everyone` mention chips instead of falling through to the link branch and rendering plain label text.

- [#34](https://github.com/SirajChokshi/slackmark/pull/34) [`61878dd`](https://github.com/SirajChokshi/slackmark/commit/61878dd84fe0069c8328611903028cc8d059d3f0) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - `rich_text_preformatted` now renders the full inline union the way Slack does: user/usergroup/channel/team mentions, broadcasts, emoji, dates, and colors appear as plain code text (`@name`, `#channel`, `:emoji:`, formatted date) instead of an unhandled-element chip. The strict validator no longer rejects these payloads (Slack accepts them), and the preformatted element type widens to match. Unknown runtime shapes still surface the visible fallback chip.

- [#29](https://github.com/SirajChokshi/slackmark/pull/29) [`fb841ca`](https://github.com/SirajChokshi/slackmark/commit/fb841ca23469595081ec4c30d5c8987d5b70ebfb) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Stop shipping `import "./base.css"` in the published type declarations. No `base.css` file ships in `dist/`, so `dist/index.d.ts` failed module resolution for every consumer that type-checks declarations (`skipLibCheck: false`) and for packaging checkers like `@arethetypeswrong/cli`. The stylesheet still reaches `dist/styles.css` through a Vite-only bundle entry, and CI now packs and checks `react-blockkit` with publint and attw.

- [#28](https://github.com/SirajChokshi/slackmark/pull/28) [`5437082`](https://github.com/SirajChokshi/slackmark/commit/5437082f22e6cd257b623e9f9c7526488cf2bd6f) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Radio button groups now stay mutually exclusive. The radio `name` attribute came from the optional `action_id`, so radios without one were unnamed (multiple options selectable at once, broken arrow-key navigation) and two blocks legally reusing the same `action_id` captured each other's selection. Each choice group now uses a per-instance `useId()` name.

## 0.3.0

### Minor Changes

- [#17](https://github.com/SirajChokshi/slackmark/pull/17) [`67a7182`](https://github.com/SirajChokshi/slackmark/commit/67a71828edfe496960f944e56f99272fa4b19aa6) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - BREAKING: Remove ignored component props ahead of the 0.3.0 release.

  - Replace `TextProps.maxLength` by truncating `text.text` before rendering or validating it with `assertTextObjectData`.
  - Replace `TextProps.path` with the `path` argument on `assertTextObjectData` when diagnostics need a custom location.
  - Replace `ImageElementProps.path` with the `path` argument on `assertImageElementData`.
  - Replace the ignored `path` props on `ButtonElement`, `ChoiceGroup`, `OverflowElement`, and `SelectElement` with the `path` argument on `assertInteractiveElementData`.
  - CommonJS consumers now resolve a CJS declaration entry instead of the ESM declaration file.

### Patch Changes

- [#15](https://github.com/SirajChokshi/slackmark/pull/15) [`0ef72a3`](https://github.com/SirajChokshi/slackmark/commit/0ef72a3fa385116df8e600213709d1d21dcac66b) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Interactive elements (buttons, selects, choice groups, inputs) no longer run the strict validator during render. Like every other component they now gate only the fields they dereference: malformed elements degrade to the visible fallback, and payloads that merely exceed Slack limits (e.g. long button labels) render instead of falling back. `assertBlockKitData` / `parseBlockKitData` remain the strict acceptance API.

## 0.2.0

### Minor Changes

- [#6](https://github.com/SirajChokshi/slackmark/pull/6) [`1c8a7cd`](https://github.com/SirajChokshi/slackmark/commit/1c8a7cdec0086809fe25ef7bf1002410b1279bcf) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Harden Block Kit rendering with complete core block coverage, safe unknown-shape fallbacks, deterministic SSR, and corrected rich-text, mrkdwn, table, chart, and accessibility behavior.

- [#10](https://github.com/SirajChokshi/slackmark/pull/10) [`5e38f5e`](https://github.com/SirajChokshi/slackmark/commit/5e38f5ebbfc88af07cc87b178f264815b5bc8309) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match measured Slack Block Kit Builder rendering for charts, tables, and block spacing. data_visualization charts are rebuilt as width-responsive SVG with Slack's measured plot geometry, series palette, gridlines, ticks, axis labels, and legend; data_table gains the measured header bar (title, filter, icon buttons), banded grid, and pagination chrome; table blocks use the measured hairline grid, content sizing, and cell metrics; header levels, list indentation and bullet glyphs, blockquote bars, preformatted chrome, context text, and the dark message surface are corrected to measured values. Visual output changes intentionally across these blocks.

### Patch Changes

- [#11](https://github.com/SirajChokshi/slackmark/pull/11) [`016bffd`](https://github.com/SirajChokshi/slackmark/commit/016bffd65932833cf18fe99c1e08d49f78ea6a19) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix data_table filter crash on malformed cells (every filter projection now returns a real string) and stabilize the chart width callback ref (useCallback + synchronous initial measurement, ending ResizeObserver churn on re-renders).
