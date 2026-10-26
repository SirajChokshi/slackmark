# Builder parity coverage

Generated from `src/visual-fixtures.ts`. Every fixture below has a golden captured from the signed-in Block Kit Builder (light and dark) that the parity suite compares against the renderer at pixel level; `states` are the interaction goldens (`<fixture>--open-<state>`). Fixtures marked *pending* have no Builder golden for the documented reason.

## Blocks

| Type | Verified in | States |
| --- | --- | --- |
| `actions` | buttons, single-selects, confirm-dialogs, select-groups, choices, pickers, overflow, container, modal-actions, home-actions | buttons:hover-default, buttons:active-default, buttons:focus-default, buttons:hover-primary, buttons:hover-danger, single-selects:hover-static, single-selects:focus-static, single-selects:static, confirm-dialogs:danger, confirm-dialogs:defaults, select-groups:grouped, select-groups:described, choices:hover-check, pickers:time, pickers:date, pickers:datetime-date, pickers:datetime-time, overflow:hover-button, overflow:menu, container:collapsed, modal-actions:expanded |
| `alert` | alert |  |
| `card` | cards |  |
| `carousel` | cards |  |
| `container` | container | container:collapsed |
| `context` | text-layout, image, spacing-rhythm-w580, modal-content, home-layout | image:hover, image:actions |
| `context_actions` | context-actions, plan-review | context-actions:hover-thumb, plan-review:expanded |
| `data_table` | data-table-states, data-table, data-table-w580 | data-table-states:page-2, data-table-states:search, data-table-states:filtered, data-table-states:sort, data-table-states:sorted, data-table-states:more, data-table-states:view |
| `data_visualization` | charts-pie-bar, charts-line-area, chart-pie-5-w580, chart-pie-12-w400, chart-bar-3-w580, chart-bar-6-w400, chart-line-3-w580, chart-line-6-w640, chart-area-3-w580, spacing-rhythm-w580 |  |
| `divider` | text-layout, container, spacing-rhythm-w580, modal-content, home-layout | container:collapsed |
| `file` | rich-references |  |
| `header` | text-layout, spacing-rhythm-w580, headers-levels-w580, modal-sections, home-layout |  |
| `image` | section-accessories, image, image-oversized, modal-accessories, modal-content, home-layout | image:hover, image:actions |
| `input` | single-selects, select-groups, multi-selects, text-inputs, special-inputs, modal-text-inputs, modal-select-inputs, modal-picker-inputs, home-inputs | single-selects:hover-static, single-selects:focus-static, single-selects:static, select-groups:grouped, select-groups:described, multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens, text-inputs:focus-single, modal-select-inputs:static, home-inputs:date |
| `markdown` | markdown |  |
| `plan` | plan, plan-review | plan:expanded, plan-review:expanded |
| `rich_text` | special-inputs, rich-inline, rich-mentions, rich-dates, rich-references, rich-containers, table, task-card, plan-review, table-basic-w580, spacing-rhythm-w580, rich-text-full-w580, modal-content, home-layout | rich-inline:hover-link, task-card:expanded, plan-review:expanded |
| `section` | text-layout, section-accessories, single-selects, multi-selects, container, context-actions, spacing-rhythm-w580, modal-sections, modal-accessories, home-layout | single-selects:hover-static, single-selects:focus-static, single-selects:static, multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens, container:collapsed, context-actions:hover-thumb |
| `table` | table, table-basic-w580, table-align-wrap-w580, spacing-rhythm-w580 |  |
| `task_card` | task-card, plan, plan-review | task-card:expanded, plan:expanded, plan-review:expanded |
| `video` | video |  |

## Interactive elements

| Type | Verified in | States |
| --- | --- | --- |
| `button` | section-accessories, buttons, confirm-dialogs, overflow, cards, container, modal-actions, modal-sections, home-actions, home-layout | buttons:hover-default, buttons:active-default, buttons:focus-default, buttons:hover-primary, buttons:hover-danger, confirm-dialogs:danger, confirm-dialogs:defaults, overflow:hover-button, overflow:menu, container:collapsed, modal-actions:expanded |
| `channels_select` | single-selects | single-selects:hover-static, single-selects:focus-static, single-selects:static |
| `checkboxes` | choices, modal-actions, modal-select-inputs, modal-accessories, home-actions, home-inputs, home-layout | choices:hover-check, modal-actions:expanded, modal-select-inputs:static, home-inputs:date |
| `conversations_select` | single-selects | single-selects:hover-static, single-selects:focus-static, single-selects:static |
| `datepicker` | section-accessories, pickers, modal-actions, modal-picker-inputs, modal-sections, home-actions, home-inputs, home-layout | pickers:time, pickers:date, pickers:datetime-date, pickers:datetime-time, modal-actions:expanded, home-inputs:date |
| `datetimepicker` | pickers, modal-picker-inputs, home-inputs | pickers:time, pickers:date, pickers:datetime-date, pickers:datetime-time, home-inputs:date |
| `email_text_input` | text-inputs, modal-text-inputs, home-inputs | text-inputs:focus-single, home-inputs:date |
| `external_select` | single-selects | single-selects:hover-static, single-selects:focus-static, single-selects:static |
| `feedback_buttons` | context-actions, plan-review | context-actions:hover-thumb, plan-review:expanded |
| `file_input` | special-inputs |  |
| `icon_button` | context-actions, plan-review | context-actions:hover-thumb, plan-review:expanded |
| `image` | section-accessories, image, image-oversized, modal-accessories, modal-content, home-layout | image:hover, image:actions |
| `multi_channels_select` | multi-selects | multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens |
| `multi_conversations_select` | multi-selects | multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens |
| `multi_external_select` | multi-selects | multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens |
| `multi_static_select` | multi-selects, modal-select-inputs, home-inputs | multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens, modal-select-inputs:static, home-inputs:date |
| `multi_users_select` | multi-selects | multi-selects:static, multi-selects:dialog, multi-selects:dialog-tokens |
| `number_input` | text-inputs, modal-text-inputs, home-inputs | text-inputs:focus-single, home-inputs:date |
| `overflow` | section-accessories, overflow, modal-actions, modal-accessories, home-actions, home-layout | overflow:hover-button, overflow:menu, modal-actions:expanded |
| `plain_text_input` | text-inputs, modal-text-inputs, home-inputs | text-inputs:focus-single, home-inputs:date |
| `radio_buttons` | choices, modal-actions, modal-select-inputs, home-actions, home-inputs | choices:hover-check, modal-actions:expanded, modal-select-inputs:static, home-inputs:date |
| `rich_text_input` | special-inputs |  |
| `static_select` | single-selects, confirm-dialogs, select-groups, special-inputs, modal-actions, modal-select-inputs, modal-sections, home-actions, home-inputs, home-layout | single-selects:hover-static, single-selects:focus-static, single-selects:static, confirm-dialogs:danger, confirm-dialogs:defaults, select-groups:grouped, select-groups:described, modal-actions:expanded, modal-select-inputs:static, home-inputs:date |
| `timepicker` | pickers, modal-actions, modal-picker-inputs, home-actions, home-inputs | pickers:time, pickers:date, pickers:datetime-date, pickers:datetime-time, modal-actions:expanded, home-inputs:date |
| `url_text_input` | text-inputs, modal-picker-inputs, home-inputs | text-inputs:focus-single, home-inputs:date |
| `users_select` | single-selects | single-selects:hover-static, single-selects:focus-static, single-selects:static |
| `workflow_button` | *pending* — workflow-button |  |

## Rich text elements

| Type | Verified in | States |
| --- | --- | --- |
| `rich_text_section` | special-inputs, rich-inline, rich-mentions, rich-dates, rich-references, rich-containers, table, task-card, plan-review, table-basic-w580, spacing-rhythm-w580, rich-text-full-w580, modal-content, home-layout | rich-inline:hover-link, task-card:expanded, plan-review:expanded |
| `rich_text_list` | rich-containers, rich-text-full-w580 |  |
| `rich_text_preformatted` | rich-containers, rich-text-full-w580 |  |
| `rich_text_quote` | rich-containers, rich-text-full-w580 |  |
| `text` | special-inputs, rich-inline, rich-mentions, rich-dates, rich-references, rich-containers, table, task-card, plan-review, table-basic-w580, spacing-rhythm-w580, rich-text-full-w580, modal-content, home-layout | rich-inline:hover-link, task-card:expanded, plan-review:expanded |
| `link` | rich-inline | rich-inline:hover-link |
| `emoji` | rich-inline | rich-inline:hover-link |
| `user` | rich-mentions |  |
| `usergroup` | *no fixture* |  |
| `team` | rich-mentions |  |
| `channel` | rich-mentions |  |
| `broadcast` | rich-inline | rich-inline:hover-link |
| `date` | rich-dates |  |
| `color` | rich-inline, rich-dates | rich-inline:hover-link |
| `citation` | rich-references |  |
| `attachment_mention` | rich-references |  |
| `message_mention` | rich-references |  |
| `list_record` | rich-references |  |
| `canvas` | rich-references |  |
| `canvas_user_mention` | rich-references |  |
| `canvas_message_unfurl` | rich-references |  |
| `tag` | rich-references |  |
| `work_object_mention` | rich-references |  |
| `workflow_mention` | rich-references |  |
| `salesforce_data_field` | rich-references |  |

## Not measurable in the Builder

- `workflow-button`: the Builder validates workflow.trigger.url against the workspace and rejects every synthetic trigger ("Invalid trigger url"), so no Builder golden can exist
- `accessibility-fallbacks`: malformed and future payload shapes cannot be represented in the Block Kit Builder
- `file`: the Builder cannot preview remote files ("We can't fully display this message"), so no Builder golden can exist
- `markdown-task-layout`: the Builder's markdown converter flattens a blockquote nested in a task item into the item's text and drops the nested task list; the renderer keeps the CommonMark structure (geometry asserted by the blockquote-paragraphs spec)
- `usergroup` rich text mentions: the Builder rejects synthetic usergroup ids ("invalid usergroup"), so the chip cannot be measured; it reuses the user-mention chrome. `team` mentions, `canvas_message_unfurl` and `salesforce_data_field` render nothing in the Builder (they carry ids only); the renderer prints nothing for them too, locked by the `rich-mentions` and `rich-references` goldens.

## Totals

- 60 fixtures × 2 themes; 56 with Builder goldens
- 41 interaction states × 2 themes (open popovers and dialogs, expanded and collapsed content, paging, sorting, filtering, hover, keyboard focus, pressed)
