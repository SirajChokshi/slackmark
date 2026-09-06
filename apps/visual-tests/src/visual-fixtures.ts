import type { BlockKitInput, BlockKitSurface, BlockKitTheme } from "react-blockkit";

export interface VisualFixture {
  /**
   * Builder view the payload is legal in when it is not a plain message
   * (file_input is modal-only). The capture tooling wraps the blocks in that
   * view; the harness renders the fixture at the view's content width.
   */
  readonly builderView?: "home" | "modal" | undefined;
  readonly data: BlockKitInput;
  readonly id: string;
  /**
   * Allowed diff ratio against the Builder golden. Defaults to exact (0).
   * Chart curves and icon glyphs are documented approximations; see
   * packages/react-renderer/docs/slack-style-baseline.md open questions.
   */
  readonly maxDiffPixelRatio?: number | undefined;
  /**
   * Set when the fixture is not yet at Builder parity. The parity suite
   * reports these as expected failures instead of hard failures. The string
   * documents why (surface not harvested yet, or the Builder cannot render
   * the payload at all).
   */
  readonly pendingParity?: string | undefined;
  /** Popovers the fixture's controls open; see PopoverState. */
  readonly popovers?: readonly PopoverState[] | undefined;
  readonly surface: BlockKitSurface;
  readonly theme: BlockKitTheme;
  readonly title: string;
  /** Renderer width in px; defaults to the 580px Builder message column. */
  readonly width?: number | undefined;
}

/**
 * A popover a fixture can open: the capture tools click `builderSelector` in
 * the Builder and `selector` in the harness — then `followUp`'s selectors, then
 * type `type` — shoot the union of the renderer and the popover on a flat
 * surface, and the parity suite compares the harness shot with the promoted
 * `<fixture>--open-<id>` golden.
 */
interface PopoverState {
  readonly builderSelector: string;
  readonly id: string;
  /** How the state is reached: a click (default), a hover, keyboard focus, or a held press. */
  readonly kind?: "active" | "focus" | "hover" | "open" | undefined;
  readonly maxDiffPixelRatio?: number | undefined;
  readonly selector: string;
  readonly followUp?: { readonly builderSelector: string; readonly selector: string } | undefined;
  readonly type?: string | undefined;
  /** Compare at this viewport (dialogs sized to the viewport); default 1200×900. */
  readonly viewport?: { readonly width: number; readonly height: number } | undefined;
}

interface BaseFixture {
  readonly builderView?: "home" | "modal" | undefined;
  readonly data: BlockKitInput;
  readonly id: string;
  readonly maxDiffPixelRatio?: number | undefined;
  readonly pendingParity?: string | undefined;
  readonly popovers?: readonly PopoverState[] | undefined;
  readonly surface: BlockKitSurface;
  readonly title: string;
  readonly width?: number | undefined;
}

/**
 * Fixture images are served from public/img so the harness never depends on
 * the network, while the Builder (whose servers download every image URL)
 * gets the public Slack-hosted original with identical bytes. The capture
 * tooling (scripts/capture-builder.mjs) rewrites the harness origin through
 * this table.
 *
 * @public
 */
export const HARNESS_IMAGE_ORIGIN = "http://127.0.0.1:3011/img/";
/** Consumed by scripts/capture-builder.mjs (the Builder capture tooling). @public */
export const BUILDER_IMAGE_SOURCES: Readonly<Record<string, string>> = {
  "new-device.png": "https://api.slack.com/img/blocks/bkb_template_images/approvalsNewDevice.png",
  "notifications.png": "https://api.slack.com/img/blocks/bkb_template_images/notifications.png",
  "video-thumb.jpg": "https://i.ytimg.com/vi/RRxQQxiM7AA/hqdefault.jpg",
  "flag-italy.png":
    "https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Flag_of_Italy.svg/1280px-Flag_of_Italy.svg.png",
  "youtube-icon.png": "https://a.slack-edge.com/80588/img/unfurl_icons/youtube.png",
};
/** Byte sizes of the harness images, so image captions print Slack's "(777 B)". */
export const HARNESS_IMAGE_SIZES: Readonly<Record<string, number>> = {
  "new-device.png": 777,
  "notifications.png": 4843,
  "video-thumb.jpg": 20_558,
  "flag-italy.png": 3034,
};
/**
 * Mention ids the Builder can resolve while signed in to the capture
 * workspace (T03DB59AR8T): Slackbot and its #general channel. The harness
 * resolves the same ids to the same names.
 * @public
 */
const MENTION_USER_ID = "USLACKBOT";
const MENTION_CHANNEL_ID = "C03DPPM55B3";
export const HARNESS_MENTIONS: {
  readonly channel: Readonly<Record<string, string>>;
  readonly user: Readonly<Record<string, string>>;
} = {
  channel: { [MENTION_CHANNEL_ID]: "general" },
  user: { [MENTION_USER_ID]: "Slackbot" },
};
const IMAGE_URL = `${HARNESS_IMAGE_ORIGIN}new-device.png`;
const CONTEXT_IMAGE_URL = `${HARNESS_IMAGE_ORIGIN}notifications.png`;
const VIDEO_THUMBNAIL_URL = `${HARNESS_IMAGE_ORIGIN}video-thumb.jpg`;
const OVERSIZED_IMAGE_URL = `${HARNESS_IMAGE_ORIGIN}flag-italy.png`;
const PROVIDER_ICON_URL = `${HARNESS_IMAGE_ORIGIN}youtube-icon.png`;

const SURFACE_OPTIONS = [
  { text: { type: "plain_text", text: "First option" }, value: "first" },
  { text: { type: "plain_text", text: "Second option" }, value: "second" },
  { text: { type: "plain_text", text: "Third option" }, value: "third" },
] as const;

/**
 * Slack sizes controls by surface: messages get "small" 28px controls, modals
 * render medium 36px controls in input blocks but small ones in a stretched
 * two-column actions grid (with 12px between blocks), and the home tab
 * renders medium controls everywhere. The same block sets are captured in
 * the Builder's modal (472px) and home (610px) views so every difference is
 * surface-driven.
 */
const SURFACE_ACTIONS_BLOCKS: readonly unknown[] = [
  {
    type: "actions",
    elements: [
      { type: "button", text: { type: "plain_text", text: "Default" }, action_id: "s-default" },
      {
        type: "button",
        text: { type: "plain_text", text: "Primary" },
        style: "primary",
        action_id: "s-primary",
      },
      {
        type: "button",
        text: { type: "plain_text", text: "Danger" },
        style: "danger",
        action_id: "s-danger",
      },
      {
        type: "static_select",
        placeholder: { type: "plain_text", text: "Pick an option" },
        action_id: "s-select",
        options: SURFACE_OPTIONS,
      },
      { type: "datepicker", action_id: "s-date", initial_date: "2026-03-14" },
      { type: "timepicker", action_id: "s-time", initial_time: "13:30" },
      { type: "overflow", action_id: "s-overflow", options: SURFACE_OPTIONS },
    ],
  },
  {
    type: "actions",
    elements: [
      { type: "timepicker", action_id: "s-time-2", initial_time: "13:30" },
      { type: "overflow", action_id: "s-overflow-2", options: SURFACE_OPTIONS },
      { type: "datepicker", action_id: "s-date-2" },
    ],
  },
  {
    type: "actions",
    elements: [
      {
        type: "checkboxes",
        action_id: "s-checks",
        options: SURFACE_OPTIONS.slice(0, 2),
        initial_options: [SURFACE_OPTIONS[0]],
      },
      {
        type: "radio_buttons",
        action_id: "s-radios",
        options: SURFACE_OPTIONS.slice(0, 2),
        initial_option: SURFACE_OPTIONS[1],
      },
    ],
  },
];

// The Builder's modal preview scrolls above ~490px of content (and the
// scrollbar narrows the column to 464px), so the modal sets stay short.
const SURFACE_TEXT_INPUT_BLOCKS: readonly unknown[] = [
  {
    type: "input",
    label: { type: "plain_text", text: "Plain text" },
    element: {
      type: "plain_text_input",
      action_id: "s-plain",
      placeholder: { type: "plain_text", text: "Type here" },
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Multiline" },
    hint: { type: "plain_text", text: "A hint under the field" },
    element: {
      type: "plain_text_input",
      action_id: "s-multiline",
      multiline: true,
      initial_value: "Several lines\nof text",
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Number" },
    element: {
      type: "number_input",
      action_id: "s-number",
      is_decimal_allowed: false,
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Email" },
    element: {
      type: "email_text_input",
      action_id: "s-email",
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "URL" },
    element: {
      type: "url_text_input",
      action_id: "s-url",
    },
  },
];

const SURFACE_SELECT_INPUT_BLOCKS: readonly unknown[] = [
  {
    type: "input",
    label: { type: "plain_text", text: "Select" },
    element: {
      type: "static_select",
      action_id: "s-input-select",
      placeholder: { type: "plain_text", text: "Pick an option" },
      options: SURFACE_OPTIONS,
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Selected" },
    element: {
      type: "static_select",
      action_id: "s-input-selected",
      options: SURFACE_OPTIONS,
      initial_option: SURFACE_OPTIONS[1],
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Multi select" },
    element: {
      type: "multi_static_select",
      action_id: "s-input-multi",
      options: SURFACE_OPTIONS,
      initial_options: [SURFACE_OPTIONS[0], SURFACE_OPTIONS[2]],
    },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Checkboxes" },
    element: {
      type: "checkboxes",
      action_id: "s-input-checks",
      options: SURFACE_OPTIONS.slice(0, 2),
    },
  },
  {
    type: "input",
    optional: true,
    label: { type: "plain_text", text: "Radio buttons" },
    element: {
      type: "radio_buttons",
      action_id: "s-input-radios",
      options: SURFACE_OPTIONS.slice(0, 2),
    },
  },
];

const SURFACE_PICKER_INPUT_BLOCKS: readonly unknown[] = [
  {
    type: "input",
    label: { type: "plain_text", text: "Date" },
    // A fixed date keeps the opened calendar's month (and its golden) stable.
    element: { type: "datepicker", action_id: "s-input-date", initial_date: "2026-03-14" },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Time" },
    element: { type: "timepicker", action_id: "s-input-time", initial_time: "09:00" },
  },
  {
    type: "input",
    label: { type: "plain_text", text: "Date and time" },
    element: {
      type: "datetimepicker",
      action_id: "s-input-datetime",
      initial_date_time: 1773495000,
    },
  },
];

const SURFACE_SECTION_BLOCKS: readonly unknown[] = [
  { type: "header", text: { type: "plain_text", text: "Header block" } },
  {
    type: "section",
    text: { type: "mrkdwn", text: "Section with a *button* accessory" },
    accessory: {
      type: "button",
      text: { type: "plain_text", text: "Open" },
      action_id: "s-acc-button",
    },
  },
  {
    type: "section",
    fields: [
      { type: "mrkdwn", text: "*Field one*\nValue" },
      { type: "mrkdwn", text: "*Field two*\nValue" },
    ],
    accessory: {
      type: "static_select",
      action_id: "s-acc-select",
      placeholder: { type: "plain_text", text: "Pick" },
      options: SURFACE_OPTIONS,
    },
  },
  {
    type: "section",
    text: { type: "plain_text", text: "Section with a date picker" },
    accessory: { type: "datepicker", action_id: "s-acc-date", initial_date: "2026-03-14" },
  },
];

const SURFACE_ACCESSORY_BLOCKS: readonly unknown[] = [
  {
    type: "section",
    text: { type: "plain_text", text: "Section with an overflow menu" },
    accessory: { type: "overflow", action_id: "s-acc-overflow", options: SURFACE_OPTIONS },
  },
  {
    type: "section",
    text: { type: "plain_text", text: "Section with an image accessory" },
    accessory: { type: "image", image_url: IMAGE_URL, alt_text: "New device" },
  },
  {
    type: "section",
    text: { type: "plain_text", text: "Section with checkboxes" },
    accessory: {
      type: "checkboxes",
      action_id: "s-acc-checks",
      options: SURFACE_OPTIONS.slice(0, 2),
    },
  },
];

const SURFACE_CONTENT_BLOCKS: readonly unknown[] = [
  {
    type: "context",
    elements: [
      { type: "image", image_url: CONTEXT_IMAGE_URL, alt_text: "Notifications" },
      { type: "mrkdwn", text: "Context with an image element" },
    ],
  },
  { type: "divider" },
  {
    type: "image",
    image_url: IMAGE_URL,
    alt_text: "New device",
    title: { type: "plain_text", text: "Image title" },
  },
  {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [
          { type: "text", text: "Rich text with " },
          { type: "text", text: "bold", style: { bold: true } },
          { type: "text", text: " and " },
          { type: "text", text: "code", style: { code: true } },
        ],
      },
    ],
  },
];

/**
 * The surface goldens match except for the renderer's own control glyphs
 * (calendar, clock, caret, check, radio dot, overflow dots, mail, link) and the
 * 16px context image's resampling; each budget is a small multiple of that
 * residue.
 */
function surfaceFixture(
  surface: "home" | "modal",
  id: string,
  title: string,
  blocks: readonly unknown[],
  maxDiffPixelRatio: number,
): BaseFixture {
  return {
    id: `${surface}-${id}`,
    builderView: surface,
    maxDiffPixelRatio,
    title: `${title} (${surface})`,
    surface,
    width: surface === "modal" ? 472 : 610,
    data: { blocks },
  };
}

const SURFACE_FIXTURES: readonly BaseFixture[] = [
  {
    ...surfaceFixture("modal", "actions", "Actions blocks", SURFACE_ACTIONS_BLOCKS, 0.0005),
    popovers: [
      {
        // "+ N more" unfolds the actions block's hidden elements in place.
        id: "expanded",
        builderSelector: "button:has-text('more')",
        selector: "button:has-text('more')",
        maxDiffPixelRatio: 0.001,
      },
    ],
  },
  surfaceFixture(
    "modal",
    "text-inputs",
    "Text input blocks",
    SURFACE_TEXT_INPUT_BLOCKS.slice(0, 4),
    0.0005,
  ),
  {
    ...surfaceFixture(
      "modal",
      "select-inputs",
      "Select and choice input blocks",
      SURFACE_SELECT_INPUT_BLOCKS,
      0.0001,
    ),
    popovers: [
      {
        id: "static",
        builderSelector: ".c-select_input__wrapper",
        selector: "[data-select='static_select'] [data-select-face]",
        maxDiffPixelRatio: 0.0001,
      },
    ],
  },
  surfaceFixture(
    "modal",
    "picker-inputs",
    "Picker and URL input blocks",
    [...SURFACE_PICKER_INPUT_BLOCKS, ...SURFACE_TEXT_INPUT_BLOCKS.slice(4)],
    // Calendar, clock, mail, link and caret glyphs are ours.
    0.0015,
  ),
  surfaceFixture("modal", "sections", "Header and section blocks", SURFACE_SECTION_BLOCKS, 0.0005),
  surfaceFixture("modal", "accessories", "Section accessories", SURFACE_ACCESSORY_BLOCKS, 0.0001),
  surfaceFixture(
    "modal",
    "content",
    "Context, divider, image, rich text",
    SURFACE_CONTENT_BLOCKS,
    0.0007,
  ),
  surfaceFixture("home", "actions", "Actions blocks", SURFACE_ACTIONS_BLOCKS, 0.0007),
  {
    ...surfaceFixture(
      "home",
      "inputs",
      "Input blocks",
      [
        ...SURFACE_TEXT_INPUT_BLOCKS,
        ...SURFACE_SELECT_INPUT_BLOCKS,
        ...SURFACE_PICKER_INPUT_BLOCKS,
      ],
      0.0005,
    ),
    popovers: [
      {
        id: "date",
        // The 36px field sits near the bottom of the tab, so the Builder flips
        // the calendar above it; the harness does the same.
        builderSelector: "[data-qa='date_picker_dropdown_trigger']",
        selector: "[data-picker='date'] button[aria-label='Open calendar']",
        maxDiffPixelRatio: 0.0015,
      },
    ],
  },
  surfaceFixture(
    "home",
    "layout",
    "Layout blocks",
    [...SURFACE_SECTION_BLOCKS, ...SURFACE_ACCESSORY_BLOCKS, ...SURFACE_CONTENT_BLOCKS],
    0.0002,
  ),
];

const BASE_FIXTURES: readonly BaseFixture[] = [
  {
    id: "text-layout",
    title: "Text and layout",
    surface: "message",
    data: {
      blocks: [
        {
          type: "header",
          level: 2,
          text: { type: "plain_text", text: "Launch status" },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*Bold*, _italic_, ~strike~, `code`, and <https://slack.com|a link>.\nSecond line.",
          },
        },
        {
          type: "context",
          elements: [
            { type: "plain_text", text: "Updated 3 minutes ago" },
            { type: "mrkdwn", text: "by *Your App*" },
          ],
        },
        { type: "divider" },
        {
          type: "section",
          fields: [
            { type: "mrkdwn", text: "*Environment*\nProduction" },
            { type: "mrkdwn", text: "*Owner*\nDesign Systems" },
            { type: "mrkdwn", text: "*Checks*\n24 passed" },
            { type: "mrkdwn", text: "*Risk*\nLow" },
          ],
        },
      ],
    },
  },
  {
    id: "section-accessories",
    // Only the vendored overflow, calendar, and caret glyphs differ.
    maxDiffPixelRatio: 0.0005,
    title: "Section accessories",
    surface: "message",
    data: {
      blocks: [
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Image accessory*\nA compact preview." },
          accessory: {
            type: "image",
            image_url: IMAGE_URL,
            alt_text: "Thai food",
          },
        },
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Button accessory*\nDefault action." },
          accessory: {
            type: "button",
            action_id: "section_button",
            text: { type: "plain_text", text: "Open" },
          },
        },
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Overflow accessory*\nMore choices." },
          accessory: {
            type: "overflow",
            action_id: "section_overflow",
            options: [
              { text: { type: "plain_text", text: "Edit" }, value: "edit" },
              { text: { type: "plain_text", text: "Delete" }, value: "delete" },
            ],
          },
        },
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Date accessory*\nPick a date." },
          accessory: {
            type: "datepicker",
            action_id: "section_date",
            initial_date: "2026-07-20",
          },
        },
      ],
    },
  },
  {
    id: "buttons",
    popovers: [
      {
        id: "hover-default",
        kind: "hover",
        builderSelector: "button:has-text('Default')",
        selector: "button:has-text('Default')",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "active-default",
        kind: "active",
        builderSelector: "button:has-text('Default')",
        selector: "button:has-text('Default')",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "focus-default",
        kind: "focus",
        builderSelector: "button:has-text('Default')",
        selector: "button:has-text('Default')",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "hover-primary",
        kind: "hover",
        builderSelector: "button:has-text('Primary')",
        selector: "button:has-text('Primary')",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "hover-danger",
        kind: "hover",
        builderSelector: "button:has-text('Danger')",
        selector: "button:has-text('Danger')",
        maxDiffPixelRatio: 0.001,
      },
    ],
    title: "Buttons",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "default",
              text: { type: "plain_text", text: "Default" },
            },
            {
              type: "button",
              action_id: "primary",
              style: "primary",
              text: { type: "plain_text", text: "Primary" },
            },
            {
              type: "button",
              action_id: "danger",
              style: "danger",
              text: { type: "plain_text", text: "Danger" },
            },
            {
              type: "button",
              action_id: "link",
              url: "https://slack.com",
              text: { type: "plain_text", text: "Link" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "workflow-button",
    pendingParity:
      'the Builder validates workflow.trigger.url against the workspace and rejects every synthetic trigger ("Invalid trigger url"), so no Builder golden can exist',
    title: "Workflow button",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "workflow_button",
              text: { type: "plain_text", text: "Workflow" },
              workflow: {
                trigger: {
                  url: "https://slack.com/shortcuts/Ft0123/456",
                },
              },
            },
          ],
        },
      ],
    },
  },
  {
    id: "single-selects",
    popovers: [
      {
        id: "hover-static",
        kind: "hover",
        builderSelector: "[data-qa='static-wrapper']",
        selector: "[data-select='static_select'] [data-select-face]",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "focus-static",
        kind: "focus",
        builderSelector:
          "[data-qa='static-wrapper'] [role='combobox'], [data-qa='static-wrapper'] input, [data-qa='static-wrapper'] button",
        selector: "[data-select='static_select'] [role='combobox']",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "static",
        builderSelector: "[data-qa='static-wrapper']",
        selector: "[data-select='static_select'] [data-select-face]",
        // Slack's check glyph next to the selected option is ours.
        maxDiffPixelRatio: 0.0005,
      },
    ],
    // Builder caret-down glyph vs the vendored chevron: 6 anti-aliased pixels
    // per select.
    maxDiffPixelRatio: 0.001,
    title: "Single selects",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "static_select",
              action_id: "static",
              placeholder: { type: "plain_text", text: "Static" },
              initial_option: {
                text: { type: "plain_text", text: "Two" },
                value: "two",
              },
              options: [
                { text: { type: "plain_text", text: "One" }, value: "one" },
                { text: { type: "plain_text", text: "Two" }, value: "two" },
              ],
            },
            {
              type: "external_select",
              action_id: "external",
              placeholder: { type: "plain_text", text: "External" },
              initial_option: {
                text: { type: "plain_text", text: "Loaded option" },
                value: "loaded",
              },
            },
            {
              type: "users_select",
              action_id: "users",
              placeholder: { type: "plain_text", text: "Person" },
            },
            {
              type: "conversations_select",
              action_id: "conversations",
              placeholder: { type: "plain_text", text: "Conversation" },
            },
            {
              type: "channels_select",
              action_id: "channels",
              placeholder: { type: "plain_text", text: "Channel" },
            },
          ],
        },
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Select accessory*\nStatic select." },
          accessory: {
            type: "static_select",
            action_id: "accessory_select",
            placeholder: { type: "plain_text", text: "Choose" },
            options: [{ text: { type: "plain_text", text: "One" }, value: "one" }],
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Select in input" },
          element: {
            type: "static_select",
            action_id: "input_select",
            placeholder: { type: "plain_text", text: "Choose" },
            options: [{ text: { type: "plain_text", text: "One" }, value: "one" }],
          },
        },
      ],
    },
  },
  {
    id: "confirm-dialogs",
    popovers: [
      {
        id: "danger",
        builderSelector: ".p-block_kit_renderer button:has-text('Delete')",
        selector: "button:has-text('Delete')",
        // The close glyph is ours.
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "defaults",
        builderSelector: ".p-block_kit_renderer button:has-text('Minimal')",
        selector: "button:has-text('Minimal')",
        maxDiffPixelRatio: 0.002,
      },
    ],
    // Caret glyph of the select.
    maxDiffPixelRatio: 0.002,
    title: "Confirmation dialogs",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "delete",
              text: { type: "plain_text", text: "Delete" },
              style: "danger",
              confirm: {
                title: { type: "plain_text", text: "Are you sure?" },
                text: { type: "mrkdwn", text: "This *cannot* be undone." },
                confirm: { type: "plain_text", text: "Do it" },
                deny: { type: "plain_text", text: "Stop, I've changed my mind!" },
                style: "danger",
              },
            },
            {
              type: "button",
              action_id: "minimal",
              text: { type: "plain_text", text: "Minimal" },
              confirm: { text: { type: "plain_text", text: "Only text here." } },
            },
            {
              type: "static_select",
              action_id: "confirmed_select",
              placeholder: { type: "plain_text", text: "Pick" },
              confirm: {
                title: { type: "plain_text", text: "Change?" },
                text: { type: "plain_text", text: "Switch option." },
                confirm: { type: "plain_text", text: "Yes" },
                deny: { type: "plain_text", text: "No" },
              },
              options: [
                { text: { type: "plain_text", text: "One" }, value: "one" },
                { text: { type: "plain_text", text: "Two" }, value: "two" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "select-groups",
    popovers: [
      {
        id: "grouped",
        builderSelector: "[data-qa='grouped-wrapper']",
        selector: "[data-select='static_select'] [data-select-face]",
        // Caret glyphs.
        maxDiffPixelRatio: 0.0005,
      },
      {
        id: "described",
        builderSelector: "[data-qa='described-wrapper']",
        selector: "[data-block-type='input'] [data-select='static_select'] [data-select-face]",
        maxDiffPixelRatio: 0.0005,
      },
    ],
    // Caret glyphs.
    maxDiffPixelRatio: 0.002,
    title: "Selects with option groups and descriptions",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "static_select",
              action_id: "grouped",
              placeholder: { type: "plain_text", text: "Grouped" },
              option_groups: [
                {
                  label: { type: "plain_text", text: "Fruit" },
                  options: [
                    {
                      text: { type: "plain_text", text: "Apple" },
                      value: "apple",
                      description: { type: "plain_text", text: "Crisp and sweet" },
                    },
                    { text: { type: "plain_text", text: "Banana" }, value: "banana" },
                  ],
                },
                {
                  label: { type: "plain_text", text: "Vegetables" },
                  options: [{ text: { type: "plain_text", text: "Carrot" }, value: "carrot" }],
                },
              ],
            },
          ],
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Described options" },
          element: {
            type: "static_select",
            action_id: "described",
            placeholder: { type: "plain_text", text: "Pick a fruit" },
            initial_option: {
              text: { type: "plain_text", text: "Banana" },
              value: "banana",
              description: { type: "plain_text", text: "Soft" },
            },
            options: [
              {
                text: { type: "plain_text", text: "Apple" },
                value: "apple",
                description: { type: "plain_text", text: "Crisp and sweet" },
              },
              {
                text: { type: "plain_text", text: "Banana" },
                value: "banana",
                description: { type: "plain_text", text: "Soft" },
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "multi-selects",
    popovers: [
      {
        id: "static",
        builderSelector: "[data-qa='multi_select_input']",
        selector:
          "[data-block-type='input'] [data-select='multi_static_select'] [data-select-face]",
        maxDiffPixelRatio: 0.0002,
      },
      // Summary buttons open Slack's picker dialog (the golden is the dialog
      // card; its scrim centres it in the viewport).
      {
        id: "dialog",
        builderSelector: ".p-section_block__accessory .c-button--outline",
        selector: "[data-select='multi_users_select'] [data-select-face]",
        // The close glyph is ours.
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "dialog-tokens",
        builderSelector: ".p-section_block__accessory .c-button--outline:has-text('2 selected')",
        selector: "[data-select='multi_static_select'] [data-select-face]",
        // Close glyph, token remove glyphs, and Slack centres its 211px card
        // at a half pixel, which nudges the token labels' anti-aliasing.
        maxDiffPixelRatio: 0.005,
      },
    ],
    // Slack only allows multi selects as section accessories and input
    // elements (the Builder rejects them inside actions blocks).
    title: "Multi selects",
    surface: "message",
    data: {
      blocks: [
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Multi accessory*\nNo selection." },
          accessory: {
            type: "multi_users_select",
            action_id: "multi_users_accessory",
            placeholder: { type: "plain_text", text: "People" },
          },
        },
        {
          type: "section",
          text: { type: "mrkdwn", text: "*Multi accessory*\nTwo selected." },
          accessory: {
            type: "multi_static_select",
            action_id: "multi_static_accessory",
            placeholder: { type: "plain_text", text: "Static options" },
            initial_options: [
              { text: { type: "plain_text", text: "Alpha" }, value: "alpha" },
              { text: { type: "plain_text", text: "Beta" }, value: "beta" },
            ],
            options: [
              { text: { type: "plain_text", text: "Alpha" }, value: "alpha" },
              { text: { type: "plain_text", text: "Beta" }, value: "beta" },
            ],
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Static options" },
          element: {
            type: "multi_static_select",
            action_id: "multi_static",
            placeholder: { type: "plain_text", text: "Static options" },
            initial_options: [
              { text: { type: "plain_text", text: "Alpha" }, value: "alpha" },
              { text: { type: "plain_text", text: "Beta" }, value: "beta" },
            ],
            options: [
              { text: { type: "plain_text", text: "Alpha" }, value: "alpha" },
              { text: { type: "plain_text", text: "Beta" }, value: "beta" },
            ],
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "External options" },
          element: {
            type: "multi_external_select",
            action_id: "multi_external",
            placeholder: { type: "plain_text", text: "External options" },
            initial_options: [
              {
                text: { type: "plain_text", text: "Loaded option" },
                value: "loaded",
              },
            ],
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "People" },
          hint: { type: "plain_text", text: "Pick several." },
          element: {
            type: "multi_users_select",
            action_id: "multi_users",
            placeholder: { type: "plain_text", text: "People" },
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Conversations" },
          element: {
            type: "multi_conversations_select",
            action_id: "multi_conversations",
            placeholder: { type: "plain_text", text: "Conversations" },
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Channels" },
          element: {
            type: "multi_channels_select",
            action_id: "multi_channels",
            placeholder: { type: "plain_text", text: "Channels" },
          },
        },
      ],
    },
  },
  {
    id: "choices",
    popovers: [
      {
        id: "hover-check",
        kind: "hover",
        builderSelector: ".p-checkboxes_element__label",
        selector: "[data-element-type='checkboxes'] label",
        maxDiffPixelRatio: 0.001,
      },
    ],
    // The 10px check glyph is a vendored mask, not Slack's: 4 anti-aliased
    // edge pixels per checked box.
    maxDiffPixelRatio: 0.0001,
    title: "Checkboxes and radio buttons",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "checkboxes",
              action_id: "checks",
              initial_options: [
                {
                  text: { type: "plain_text", text: "Checked" },
                  value: "checked",
                },
              ],
              options: [
                {
                  text: { type: "plain_text", text: "Checked" },
                  value: "checked",
                },
                {
                  text: { type: "mrkdwn", text: "*Unchecked*" },
                  value: "unchecked",
                },
                {
                  text: { type: "plain_text", text: "Described" },
                  description: { type: "plain_text", text: "With a description line." },
                  value: "described",
                },
              ],
            },
            {
              type: "radio_buttons",
              action_id: "radio",
              initial_option: {
                text: { type: "plain_text", text: "First" },
                value: "first",
              },
              options: [
                { text: { type: "plain_text", text: "First" }, value: "first" },
                { text: { type: "plain_text", text: "Second" }, value: "second" },
                {
                  text: { type: "plain_text", text: "Third" },
                  description: { type: "plain_text", text: "Radio description." },
                  value: "third",
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "pickers",
    popovers: [
      {
        id: "time",
        builderSelector: "[data-qa='bk_time_picker-wrapper']",
        selector: "[data-picker='time']",
        // Clock, caret and the vendored glyphs of the neighbouring pickers.
        maxDiffPixelRatio: 0.0015,
      },
      {
        id: "date",
        builderSelector: "[data-qa='date_picker_dropdown_trigger']",
        selector: "[data-picker='date'] button[aria-label='Open calendar']",
        // Calendar nav chevrons and the picker glyphs are ours.
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "datetime-date",
        builderSelector: "[data-qa='bk_datetime_picker_date_picker_dropdown_trigger']",
        selector: "span[role='group'] [data-picker='date'] button[aria-label='Open calendar']",
        // Glyphs, plus Slack's popover sits at the datetimepicker's fractional
        // column edge (x.328) and rasterises its text with that sub-pixel
        // offset; the harness layer snaps to whole pixels.
        maxDiffPixelRatio: 0.007,
      },
      {
        id: "datetime-time",
        builderSelector: "[data-qa='bk_datetime_picker_time_picker-wrapper']",
        selector: "span[role='group'] [data-picker='time']",
        maxDiffPixelRatio: 0.001,
      },
    ],
    // Calendar, clock, and caret glyphs are vendored approximations of
    // Slack's icon font; everything else is exact.
    maxDiffPixelRatio: 0.002,
    title: "Date, time, and datetime pickers",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "datepicker",
              action_id: "date",
              initial_date: "2026-07-20",
            },
            {
              type: "timepicker",
              action_id: "time",
              initial_time: "14:30",
            },
            {
              type: "datetimepicker",
              action_id: "datetime",
              initial_date_time: 1_774_186_200,
            },
          ],
        },
        {
          type: "actions",
          elements: [
            {
              type: "datepicker",
              action_id: "date_empty",
              placeholder: { type: "plain_text", text: "Select a date" },
            },
            {
              type: "timepicker",
              action_id: "time_empty",
              placeholder: { type: "plain_text", text: "Select time" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "overflow",
    popovers: [
      {
        id: "hover-button",
        kind: "hover",
        builderSelector: "button[aria-label='More options']",
        selector: "[data-block-type='actions'] button[aria-haspopup='menu']",
        maxDiffPixelRatio: 0.001,
      },
      {
        id: "menu",
        builderSelector: ".p-block_kit_overflow_element__button",
        selector: "button[aria-haspopup='menu']",
        maxDiffPixelRatio: 0.0005,
      },
    ],
    // The vendored ellipsis glyph rasterizes 16 edge pixels differently from
    // Slack's filled dots; the 30x28 pill and its states are exact.
    maxDiffPixelRatio: 0.001,
    title: "Overflow menus",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "overflow",
              action_id: "overflow",
              options: [
                { text: { type: "plain_text", text: "Edit" }, value: "edit" },
                { text: { type: "plain_text", text: "Archive" }, value: "archive" },
              ],
            },
            {
              type: "button",
              action_id: "beside_overflow",
              text: { type: "plain_text", text: "Beside" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "text-inputs",
    popovers: [
      {
        id: "focus-single",
        kind: "focus",
        builderSelector: "input[placeholder='Write something']",
        selector: "input[type='text']",
        maxDiffPixelRatio: 0.001,
      },
    ],
    // The vendored mail and link glyphs differ from Slack's icon font; the
    // fields, labels, hint, and placeholder are exact.
    maxDiffPixelRatio: 0.001,
    title: "Text inputs",
    // Captured in the Builder's message view (the golden shows message-surface
    // control sizes); see the modal-* fixtures for the modal surface.
    surface: "message",
    data: {
      blocks: [
        {
          type: "input",
          label: { type: "plain_text", text: "Single line" },
          element: {
            type: "plain_text_input",
            action_id: "single",
            initial_value: "Initial value",
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Multiline" },
          hint: { type: "plain_text", text: "A helpful hint." },
          element: {
            type: "plain_text_input",
            action_id: "multi",
            multiline: true,
            initial_value: "First line\nSecond line",
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Email" },
          element: {
            type: "email_text_input",
            action_id: "email",
            initial_value: "hello@example.com",
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "URL" },
          element: {
            type: "url_text_input",
            action_id: "url",
            initial_value: "https://slack.com",
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Number" },
          element: {
            type: "number_input",
            action_id: "number",
            is_decimal_allowed: true,
            initial_value: "42.5",
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Placeholder" },
          optional: true,
          element: {
            type: "plain_text_input",
            action_id: "placeholder",
            placeholder: { type: "plain_text", text: "Type something" },
          },
        },
      ],
    },
  },
  {
    id: "accessibility-fallbacks",
    pendingParity:
      "malformed and future payload shapes cannot be represented in the Block Kit Builder",
    title: "Accessibility fallbacks",
    // Captured in the Builder's message view (the golden shows message-surface
    // control sizes); see the modal-* fixtures for the modal surface.
    surface: "message",
    data: {
      blocks: [
        {
          type: "input",
          label: { type: "plain_text", text: "" },
          element: {
            type: "plain_text_input",
            action_id: "blank_text",
          },
        },
        {
          type: "future_image",
          image_url: "https://example.com/architecture.png",
          alt_text: "Architecture diagram",
        },
        {
          type: "image_processing_status",
          alt_text: "Processing status",
          text: "Queued",
        },
      ],
    },
  },
  {
    id: "special-inputs",
    // The upload, composer tool, formatting, emoji, and caret glyphs are the
    // renderer's own artwork (113 pixels of a 472x340 capture); everything
    // else is exact.
    maxDiffPixelRatio: 0.001,
    // file_input is modal-only ("File_input block element allowed for modals
    // only"), so this fixture is captured inside the Builder's modal view at
    // its 472px content width.
    builderView: "modal",
    title: "Special inputs",
    surface: "modal",
    width: 472,
    data: {
      blocks: [
        {
          type: "input",
          label: { type: "plain_text", text: "Files" },
          element: {
            type: "file_input",
            action_id: "files",
            filetypes: ["png", "jpg"],
            max_files: 3,
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Rich text" },
          element: {
            type: "rich_text_input",
            action_id: "rich",
            initial_value: {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    { type: "text", text: "Rich " },
                    { type: "text", text: "input", style: { bold: true } },
                  ],
                },
              ],
            },
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Options" },
          element: {
            type: "static_select",
            action_id: "input_select",
            placeholder: { type: "plain_text", text: "Choose" },
            options: [
              { text: { type: "plain_text", text: "One" }, value: "one" },
              { text: { type: "plain_text", text: "Two" }, value: "two" },
            ],
          },
        },
      ],
    },
  },
  {
    id: "rich-inline",
    popovers: [
      {
        id: "hover-link",
        kind: "hover",
        builderSelector: "a.c-link",
        selector: "a[href]",
        // Emoji glyph.
        maxDiffPixelRatio: 0.004,
      },
    ],
    // The platform emoji glyph is not Slack's emoji image; its 22px box is.
    maxDiffPixelRatio: 0.004,
    title: "Rich text inline elements",
    surface: "message",
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Bold", style: { bold: true } },
                { type: "text", text: " · " },
                { type: "text", text: "Italic", style: { italic: true } },
                { type: "text", text: " · " },
                { type: "text", text: "Strike", style: { strike: true } },
                { type: "text", text: " · " },
                { type: "text", text: "Code", style: { code: true } },
                { type: "text", text: "\n" },
                { type: "link", url: "https://slack.com", text: "Slack link" },
                { type: "text", text: " " },
                { type: "emoji", name: "wave", unicode: "1f44b" },
                { type: "text", text: " " },
                { type: "broadcast", range: "here" },
                { type: "text", text: " " },
                { type: "color", value: "#36c5f0" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "rich-mentions",
    // The Builder only renders mentions it can resolve in the signed-in
    // workspace: Slackbot exists everywhere, and the channel is that
    // workspace's #general (see HARNESS_MENTIONS). Synthetic usergroup ids
    // are rejected outright, so that element kind stays unmeasured; `team`
    // mentions render as nothing (locked below — the renderer prints nothing
    // without a team resolver).
    title: "Rich text mentions",
    surface: "message",
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Ping " },
                { type: "user", user_id: MENTION_USER_ID },
                { type: "team", team_id: "T03DB59AR8T" },
                { type: "text", text: " in " },
                { type: "channel", channel_id: MENTION_CHANNEL_ID },
                { type: "text", text: " and " },
                { type: "user", user_id: MENTION_USER_ID, style: { bold: true } },
                { type: "text", text: " or " },
                { type: "channel", channel_id: MENTION_CHANNEL_ID, style: { italic: true } },
                { type: "text", text: "." },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "rich-dates",
    // Rich text date elements in every format Slack documents (plus a color
    // element); {ago} is relative to the clock and is asserted in unit tests
    // instead of a golden.
    title: "Rich text dates and colors",
    surface: "message",
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Posted " },
                {
                  type: "date",
                  timestamp: 1_720_000_000,
                  format: "{date_long} at {time}",
                  fallback: "July 3rd 2024",
                },
                { type: "text", text: " · " },
                {
                  type: "date",
                  timestamp: 1_720_000_000,
                  format: "{date_short_pretty} {time_secs}",
                  fallback: "Jul 3",
                },
                { type: "text", text: " · " },
                {
                  type: "date",
                  timestamp: 1_720_000_000,
                  format: "{date_num}",
                  fallback: "2024-07-03",
                  url: "https://example.com/when",
                },
              ],
            },
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "date",
                  timestamp: 1_392_734_382,
                  format: "{date} · {date_pretty} · {date_long_pretty} · {date_slash}",
                  fallback: "February 18th, 2014",
                },
                { type: "text", text: " · " },
                {
                  type: "date",
                  timestamp: 1_392_734_382,
                  format: "{date_short}",
                  fallback: "Feb 18",
                },
                { type: "text", text: " · " },
                {
                  type: "date",
                  timestamp: 1_392_734_382,
                  format: "{date_long_full} {time}",
                  fallback: "February 18, 2014",
                  style: { bold: true },
                },
                { type: "text", text: " · " },
                { type: "color", value: "#1264a3" },
                { type: "text", text: " " },
                { type: "color", value: "#e01e5a" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "rich-references",
    // The Builder cannot resolve synthetic canvas/list/message/workflow/file
    // ids and prints placeholders ("Deleted canvas", "Private message", …)
    // in its grey slug; the fixture feeds those words as `text` so the chip
    // chrome, typography and layout compare directly. The seven entity and
    // citation glyphs are our own artwork (≈1.5% of this small fixture).
    maxDiffPixelRatio: 0.016,
    title: "Rich text references and citations",
    surface: "message",
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Cited " },
                {
                  type: "citation",
                  index: 1,
                  text: "Source title",
                  url: "https://example.com/source",
                  details: {
                    citation_type: "web",
                    display_name: "example.com",
                    title: "Source title",
                  },
                },
                { type: "text", text: " and " },
                {
                  type: "citation",
                  index: 2,
                  text: "Memory",
                  url: "https://example.com/memory",
                  from_llm: true,
                  details: { citation_type: "memory", memory_id: "M0123456789" },
                },
                { type: "text", text: " tagged " },
                { type: "tag", text: "urgent" },
                { type: "text", text: "." },
              ],
            },
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Slugs " },
                { type: "canvas", file_id: "F0123456780", text: "Deleted canvas" },
                { type: "text", text: " " },
                {
                  type: "list_record",
                  file_id: "F0123456789",
                  record_id: "Rec0123456789",
                  text: "Deleted list",
                },
                { type: "text", text: " " },
                {
                  type: "message_mention",
                  channel_id: MENTION_CHANNEL_ID,
                  message_ts: "1700000000.000100",
                  text: "Private message",
                },
                { type: "text", text: " " },
                {
                  type: "workflow_mention",
                  workflow_id: "Wf0123456789",
                  function_trigger_id: "Ft0123456789",
                  text: "Deleted workflow",
                },
              ],
            },
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Linked " },
                {
                  type: "work_object_mention",
                  app_id: "A0123456789",
                  entity_id: "E0123456789",
                  url: "https://example.com/issue/1",
                  text: "PROJ-1",
                },
                { type: "text", text: " " },
                { type: "file", file_id: "F0123456781", text: "Deleted file" },
                { type: "text", text: " " },
                { type: "canvas_user_mention", user_id: MENTION_USER_ID },
                { type: "text", text: " " },
                {
                  type: "attachment_mention",
                  url: "https://example.com/file.pdf",
                  text: "file.pdf",
                },
                // The Builder accepts only the root message fields here and
                // prints nothing for the element (the client fetches the unfurl).
                {
                  type: "canvas_message_unfurl",
                  root_message_channel: MENTION_CHANNEL_ID,
                  root_message_ts: "1700000000.000100",
                },
                // Likewise: only salesforce_record_id is accepted, nothing is drawn.
                { type: "salesforce_data_field", salesforce_record_id: "001xx000003DGbYAAW" },
                { type: "text", text: "." },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "rich-containers",
    // Bullet discs and the copy glyph are vendored approximations.
    maxDiffPixelRatio: 0.0015,
    title: "Rich text containers",
    surface: "message",
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "bullet",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Bullet one" }],
                },
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Bullet two" }],
                },
              ],
            },
            {
              type: "rich_text_list",
              style: "ordered",
              offset: 2,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Third item" }],
                },
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Fourth item" }],
                },
              ],
            },
            {
              type: "rich_text_quote",
              elements: [{ type: "text", text: "Quoted text\nSecond line" }],
            },
            {
              type: "rich_text_preformatted",
              language: "javascript",
              elements: [{ type: "text", text: "const answer = 42;" }],
            },
          ],
        },
      ],
    },
  },
  {
    id: "image",
    popovers: [
      {
        id: "hover",
        kind: "hover",
        builderSelector: "a.c-message_attachment__image",
        selector: "img",
        maxDiffPixelRatio: 0.001,
      },
      {
        // Hovering an image reveals its toolbar; More actions opens beside it.
        id: "actions",
        builderSelector: "button[aria-label='More actions']",
        selector: "button[aria-label='More actions']",
        // Open-in-window and kebab glyphs.
        maxDiffPixelRatio: 0.001,
      },
    ],
    title: "Image block",
    surface: "message",
    data: {
      blocks: [
        {
          type: "image",
          image_url: IMAGE_URL,
          alt_text: "New device",
          title: { type: "plain_text", text: "Image title" },
        },
        {
          type: "image",
          image_url: CONTEXT_IMAGE_URL,
          alt_text: "Notifications",
        },
        {
          type: "context",
          elements: [
            { type: "image", image_url: CONTEXT_IMAGE_URL, alt_text: "Notifications" },
            { type: "mrkdwn", text: "Context with an image element" },
          ],
        },
      ],
    },
  },
  {
    id: "image-oversized",
    title: "Image block (oversized source)",
    surface: "message",
    data: {
      blocks: [
        {
          type: "image",
          image_url: OVERSIZED_IMAGE_URL,
          alt_text: "Flag of Italy",
          title: { type: "plain_text", text: "Oversized image" },
        },
      ],
    },
  },
  {
    id: "video",
    title: "Video block",
    surface: "message",
    data: {
      blocks: [
        {
          type: "video",
          title: { type: "plain_text", text: "Video title" },
          title_url: "https://www.youtube.com/watch?v=RRxQQxiM7AA",
          description: { type: "plain_text", text: "Video description" },
          video_url: "https://www.youtube.com/embed/RRxQQxiM7AA?feature=oembed&autoplay=1",
          alt_text: "Video thumbnail",
          thumbnail_url: VIDEO_THUMBNAIL_URL,
          author_name: "Author",
          provider_name: "YouTube",
          provider_icon_url: PROVIDER_ICON_URL,
        },
      ],
    },
  },
  {
    id: "file",
    pendingParity:
      'the Builder cannot preview remote files ("We can\'t fully display this message"), so no Builder golden can exist',
    title: "File block",
    surface: "message",
    data: {
      blocks: [
        {
          type: "file",
          source: "remote",
          external_id: "F012345",
        },
      ],
    },
  },
  {
    id: "table",
    // raw_number cells render blank in the Builder (its table renderer only
    // knows raw_text and rich_text), so the golden uses raw_text numerals;
    // raw_number rendering is covered by unit tests.
    title: "Table",
    surface: "message",
    data: {
      blocks: [
        {
          type: "table",
          column_settings: [{ is_wrapped: true }, { align: "right" }, { align: "center" }],
          rows: [
            [
              { type: "raw_text", text: "Name" },
              { type: "raw_text", text: "Score" },
              { type: "raw_text", text: "Status" },
            ],
            [
              { type: "raw_text", text: "Ada Lovelace" },
              { type: "raw_text", text: "98" },
              {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [{ type: "text", text: "Ready", style: { bold: true } }],
                  },
                ],
              },
            ],
            [
              { type: "raw_text", text: "Grace Hopper" },
              { type: "raw_text", text: "95" },
              { type: "raw_text", text: "Review" },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "data-table-states",
    popovers: [
      {
        id: "page-2",
        builderSelector: "button[aria-label='Next page']",
        selector: "button[aria-label='Next page']",
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "search",
        builderSelector: "button[aria-label='Search table']",
        selector: "button[aria-label='Search table']",
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "filtered",
        builderSelector: "button[aria-label='Search table']",
        selector: "button[aria-label='Search table']",
        type: "Ada",
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "sort",
        builderSelector: "button:has-text('Score')",
        selector: "button:has-text('Score')",
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "sorted",
        builderSelector: "button:has-text('Score')",
        selector: "button:has-text('Score')",
        followUp: {
          builderSelector: ".c-menu_item__button:has-text('Descending')",
          selector: "[role='menuitem']:has-text('Descending')",
        },
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "more",
        builderSelector: "button[aria-label='More actions']",
        selector: "button[aria-label='More actions']",
        maxDiffPixelRatio: 0.002,
      },
      {
        id: "view",
        builderSelector: "button[aria-label='View Team scores']",
        selector: "button[aria-label='View Team scores']",
        viewport: { width: 1800, height: 1400 },
        maxDiffPixelRatio: 0.002,
      },
    ],
    // Toolbar and pager glyphs.
    maxDiffPixelRatio: 0.002,
    title: "Data table interactions",
    surface: "message",
    data: {
      blocks: [
        {
          type: "data_table",
          caption: "Team scores",
          page_size: 2,
          row_header_column_index: 0,
          rows: [
            [
              { type: "raw_text", text: "Name" },
              { type: "raw_text", text: "Score" },
            ],
            [
              { type: "raw_text", text: "Ada" },
              { type: "raw_number", value: 98, text: "98" },
            ],
            [
              { type: "raw_text", text: "Grace" },
              { type: "raw_number", value: 95, text: "95" },
            ],
            [
              { type: "raw_text", text: "Linus" },
              { type: "raw_number", value: 91, text: "91" },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "data-table",
    // Search, expand, kebab, and pagination caret glyphs are vendored.
    maxDiffPixelRatio: 0.0005,
    title: "Data table",
    surface: "message",
    data: {
      blocks: [
        {
          type: "data_table",
          caption: "Team scores",
          page_size: 5,
          row_header_column_index: 0,
          rows: [
            [
              { type: "raw_text", text: "Name" },
              { type: "raw_text", text: "Score" },
            ],
            [
              { type: "raw_text", text: "Ada" },
              { type: "raw_number", value: 98, text: "98" },
            ],
            [
              { type: "raw_text", text: "Grace" },
              { type: "raw_number", value: 95, text: "95" },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "charts-pie-bar",
    title: "Pie and bar charts",
    surface: "message",
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "Issues by status",
          chart: {
            type: "pie",
            segments: [
              { label: "Open", value: 18 },
              { label: "Review", value: 7 },
              { label: "Done", value: 32 },
            ],
          },
        },
        {
          type: "data_visualization",
          title: "Weekly output",
          chart: {
            type: "bar",
            axis_config: {
              categories: ["Mon", "Tue", "Wed"],
              y_label: "Tasks",
            },
            series: [
              {
                name: "Completed",
                data: [
                  { label: "Mon", value: 8 },
                  { label: "Tue", value: 12 },
                  { label: "Wed", value: 10 },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "charts-line-area",
    title: "Line and area charts",
    surface: "message",
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "Latency",
          chart: {
            type: "line",
            axis_config: { categories: ["10:00", "11:00", "12:00"] },
            series: [
              {
                name: "p50",
                data: [
                  { label: "10:00", value: 120 },
                  { label: "11:00", value: 95 },
                  { label: "12:00", value: 105 },
                ],
              },
            ],
          },
        },
        {
          type: "data_visualization",
          title: "Traffic",
          chart: {
            type: "area",
            axis_config: { categories: ["Mon", "Tue", "Wed"] },
            series: [
              {
                name: "Requests",
                data: [
                  { label: "Mon", value: 300 },
                  { label: "Tue", value: 480 },
                  { label: "Wed", value: 420 },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "cards",
    // The rocket and pager caret glyphs are vendored; in dark, Chrome also
    // rasterizes the text rows at Slack's fractional card offsets (22.5px +
    // 16.25px header lines) with a one-row anti-aliasing smear.
    maxDiffPixelRatio: 0.006,
    title: "Card and carousel",
    surface: "message",
    data: {
      blocks: [
        {
          type: "card",
          slack_icon: { type: "icon", name: "rocket" },
          title: { type: "plain_text", text: "Single card" },
          subtitle: { type: "plain_text", text: "Card subtitle" },
          body: { type: "mrkdwn", text: "A card with *formatted* body text." },
          subtext: { type: "plain_text", text: "Supporting subtext" },
          actions: [
            {
              type: "button",
              action_id: "card_action",
              text: { type: "plain_text", text: "Open" },
            },
          ],
        },
        {
          type: "carousel",
          elements: [
            {
              type: "card",
              title: { type: "plain_text", text: "First card" },
              body: { type: "plain_text", text: "First body" },
            },
            {
              type: "card",
              title: { type: "plain_text", text: "Second card" },
              body: { type: "plain_text", text: "Second body" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "container",
    popovers: [
      {
        // The collapsible container starts expanded; this is its collapsed state.
        id: "collapsed",
        builderSelector: "button[aria-expanded]",
        selector: "summary",
        // Caret glyph.
        maxDiffPixelRatio: 0.0005,
      },
    ],
    // The collapse caret is a vendored glyph.
    maxDiffPixelRatio: 0.0005,
    title: "Container",
    surface: "message",
    data: {
      blocks: [
        {
          type: "container",
          title: { type: "plain_text", text: "Deployment" },
          subtitle: { type: "plain_text", text: "Production" },
          is_collapsible: true,
          child_blocks: [
            {
              type: "section",
              text: { type: "mrkdwn", text: "*Version:* 2.4.0" },
            },
            { type: "divider" },
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  action_id: "container_action",
                  text: { type: "plain_text", text: "View logs" },
                },
              ],
            },
          ],
        },
        {
          // has_header_divider is only legal on non-collapsible containers.
          type: "container",
          title: { type: "plain_text", text: "Static container" },
          subtitle: { type: "plain_text", text: "With header divider" },
          has_header_divider: true,
          child_blocks: [
            {
              type: "section",
              text: { type: "mrkdwn", text: "Body text" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "context-actions",
    popovers: [
      {
        id: "hover-thumb",
        kind: "hover",
        builderSelector: "button[aria-label='Helpful']",
        selector: "button[aria-label='Helpful']",
        // Thumbs and trash glyphs under Slack's tooltip.
        maxDiffPixelRatio: 0.008,
      },
    ],
    // Thumbs and trash glyphs are vendored approximations of Slack's icon set.
    maxDiffPixelRatio: 0.007,
    title: "Context actions",
    surface: "message",
    data: {
      blocks: [
        {
          type: "section",
          text: { type: "plain_text", text: "An answer the user can rate." },
        },
        {
          type: "context_actions",
          elements: [
            {
              type: "feedback_buttons",
              action_id: "feedback",
              positive_button: {
                text: { type: "plain_text", text: "Helpful" },
                value: "positive",
              },
              negative_button: {
                text: { type: "plain_text", text: "Not helpful" },
                value: "negative",
              },
            },
            {
              type: "icon_button",
              action_id: "delete",
              icon: "trash",
              text: { type: "plain_text", text: "Delete" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "task-card",
    popovers: [
      {
        id: "expanded",
        builderSelector: "[class*='toggleBarButton']",
        selector: "button[aria-expanded]",
        // Spinner, caret and check glyphs are ours.
        maxDiffPixelRatio: 0.002,
      },
    ],
    // Spinner, check, and caret glyphs are vendored approximations.
    maxDiffPixelRatio: 0.003,
    // Plan and task_card blocks are mutually exclusive in one message.
    title: "Task card",
    surface: "message",
    data: {
      blocks: [
        {
          type: "task_card",
          task_id: "task-1",
          title: "Search the knowledge base",
          status: "in_progress",
          details: {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "Looking for matching documents." }],
              },
            ],
          },
          sources: [
            {
              type: "url",
              url: "https://slack.com",
              text: "Slack",
            },
          ],
        },
        {
          type: "task_card",
          task_id: "task-2",
          title: "Summarize results",
          status: "complete",
        },
      ],
    },
  },
  {
    id: "plan",
    popovers: [
      {
        id: "expanded",
        builderSelector: "[aria-label^='Tasks performed']",
        selector: "button[aria-expanded]",
        // Spinner, carets and status dots are ours.
        maxDiffPixelRatio: 0.004,
      },
    ],
    // Spinner and caret glyphs are ours.
    maxDiffPixelRatio: 0.002,
    title: "Plan",
    surface: "message",
    data: {
      blocks: [
        {
          type: "plan",
          title: "Research plan",
          tasks: [
            {
              type: "task_card",
              task_id: "task-2",
              title: "Summarize results",
              status: "pending",
            },
            {
              type: "task_card",
              task_id: "task-3",
              title: "Draft report",
              status: "in_progress",
            },
            {
              type: "task_card",
              task_id: "task-4",
              title: "Collect sources",
              status: "complete",
            },
          ],
        },
      ],
    },
  },
  {
    id: "plan-review",
    popovers: [
      {
        id: "expanded",
        builderSelector: "[aria-label^='Tasks performed']",
        selector: "button[aria-expanded]",
        // Spinner, carets, status dot, thumbs and trash glyphs are ours.
        maxDiffPixelRatio: 0.004,
      },
    ],
    // Spinner, caret, thumbs and trash glyphs are ours.
    maxDiffPixelRatio: 0.008,
    title: "Plan with task details, sources and context actions",
    surface: "message",
    data: {
      blocks: [
        {
          type: "plan",
          title: "Research competitor pricing",
          tasks: [
            {
              type: "task_card",
              task_id: "collect",
              title: "Collect public pricing pages",
              status: "complete",
            },
            {
              type: "task_card",
              task_id: "compare",
              title: "Compare plan limits",
              status: "in_progress",
              details: {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [
                      { type: "text", text: "Reviewing enterprise tiers and usage limits." },
                    ],
                  },
                ],
              },
              sources: [{ type: "url", url: "https://slack.com", text: "Slack" }],
            },
          ],
        },
        {
          type: "context_actions",
          elements: [
            {
              type: "feedback_buttons",
              action_id: "research_feedback",
              positive_button: { text: { type: "plain_text", text: "Helpful" }, value: "positive" },
              negative_button: {
                text: { type: "plain_text", text: "Not helpful" },
                value: "negative",
              },
            },
            {
              type: "icon_button",
              action_id: "delete_research",
              icon: "trash",
              text: { type: "plain_text", text: "Delete" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "markdown",
    // Task-list check glyphs and the copy icon are vendored approximations.
    maxDiffPixelRatio: 0.002,
    title: "Markdown",
    surface: "message",
    data: {
      blocks: [
        {
          type: "markdown",
          text: "# Markdown heading\n\nA paragraph with **bold**, *italic*, and [a link](https://slack.com).\n\n- Item one\n- [x] Completed task\n\n| Name | Score |\n| --- | ---: |\n| Ada | 98 |\n\n```js\nconst answer = 42;\n```",
        },
      ],
    },
  },
  {
    id: "markdown-task-layout",
    pendingParity:
      "the Builder's markdown converter flattens a blockquote nested in a task item into the item's text and drops the nested task list; the renderer keeps the CommonMark structure (geometry asserted by the blockquote-paragraphs spec)",
    title: "Markdown nested task layout",
    surface: "message",
    width: 320,
    data: {
      blocks: [
        {
          type: "markdown",
          text: [
            "- [ ] Parent task",
            "",
            "  > **Be**fore",
            "  >",
            "  > Af*ter*",
            "  >",
            "  > - [x] Child task",
          ].join("\n"),
        },
      ],
    },
  },
  {
    id: "alert",
    // Level glyphs are vendored approximations of Slack's icon set.
    maxDiffPixelRatio: 0.001,
    title: "Alerts",
    // Captured in the Builder's message view (the golden shows message-surface
    // control sizes); see the modal-* fixtures for the modal surface.
    surface: "message",
    data: {
      blocks: [
        {
          type: "alert",
          level: "default",
          text: { type: "plain_text", text: "Default alert" },
        },
        {
          type: "alert",
          level: "info",
          text: { type: "plain_text", text: "Information alert" },
        },
        {
          type: "alert",
          level: "warning",
          text: { type: "plain_text", text: "Warning alert" },
        },
        {
          type: "alert",
          level: "error",
          text: { type: "plain_text", text: "Error alert" },
        },
        {
          type: "alert",
          level: "success",
          text: { type: "plain_text", text: "Success alert" },
        },
      ],
    },
  },

  // Measured-parity fixtures (2026-07-21 Builder harvest): charts at multiple
  // widths, tables, data_table, spacing rhythm, header levels, rich text.
  {
    id: "chart-pie-5-w580",
    title: "Pie chart, five segments",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "Pie chart — 5 segments",
          chart: {
            type: "pie",
            segments: [
              {
                label: "Alpha",
                value: 5,
              },
              {
                label: "Beta",
                value: 12,
              },
              {
                label: "Gamma",
                value: 19,
              },
              {
                label: "Delta",
                value: 26,
              },
              {
                label: "Epsilon",
                value: 10,
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "chart-pie-12-w400",
    title: "Pie chart, twelve segments, narrow",
    surface: "message",
    width: 400,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "Pie chart — 12 segments",
          chart: {
            type: "pie",
            segments: [
              {
                label: "Alpha",
                value: 5,
              },
              {
                label: "Beta",
                value: 12,
              },
              {
                label: "Gamma",
                value: 19,
              },
              {
                label: "Delta",
                value: 26,
              },
              {
                label: "Epsilon",
                value: 10,
              },
              {
                label: "Zeta",
                value: 17,
              },
              {
                label: "Eta",
                value: 24,
              },
              {
                label: "Theta",
                value: 8,
              },
              {
                label: "Iota",
                value: 15,
              },
              {
                label: "Kappa",
                value: 22,
              },
              {
                label: "Lambda",
                value: 6,
              },
              {
                label: "Mu",
                value: 13,
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "chart-bar-3-w580",
    title: "Bar chart, three series",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "bar chart — 3 series",
          chart: {
            type: "bar",
            axis_config: {
              categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
              x_label: "Month",
              y_label: "Units",
            },
            series: [
              {
                name: "North",
                data: [
                  {
                    label: "Jan",
                    value: 28,
                  },
                  {
                    label: "Feb",
                    value: 37,
                  },
                  {
                    label: "Mar",
                    value: 62,
                  },
                  {
                    label: "Apr",
                    value: 71,
                  },
                  {
                    label: "May",
                    value: 36,
                  },
                  {
                    label: "Jun",
                    value: 45,
                  },
                ],
              },
              {
                name: "South",
                data: [
                  {
                    label: "Jan",
                    value: 41,
                  },
                  {
                    label: "Feb",
                    value: 50,
                  },
                  {
                    label: "Mar",
                    value: 75,
                  },
                  {
                    label: "Apr",
                    value: 24,
                  },
                  {
                    label: "May",
                    value: 49,
                  },
                  {
                    label: "Jun",
                    value: 58,
                  },
                ],
              },
              {
                name: "East",
                data: [
                  {
                    label: "Jan",
                    value: 54,
                  },
                  {
                    label: "Feb",
                    value: 63,
                  },
                  {
                    label: "Mar",
                    value: 28,
                  },
                  {
                    label: "Apr",
                    value: 37,
                  },
                  {
                    label: "May",
                    value: 62,
                  },
                  {
                    label: "Jun",
                    value: 71,
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "chart-bar-6-w400",
    title: "Bar chart, six series, narrow",
    surface: "message",
    width: 400,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "bar chart — 6 series",
          chart: {
            type: "bar",
            axis_config: {
              categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
              x_label: "Month",
              y_label: "Units",
            },
            series: [
              {
                name: "North",
                data: [
                  {
                    label: "Jan",
                    value: 28,
                  },
                  {
                    label: "Feb",
                    value: 37,
                  },
                  {
                    label: "Mar",
                    value: 62,
                  },
                  {
                    label: "Apr",
                    value: 71,
                  },
                  {
                    label: "May",
                    value: 36,
                  },
                  {
                    label: "Jun",
                    value: 45,
                  },
                ],
              },
              {
                name: "South",
                data: [
                  {
                    label: "Jan",
                    value: 41,
                  },
                  {
                    label: "Feb",
                    value: 50,
                  },
                  {
                    label: "Mar",
                    value: 75,
                  },
                  {
                    label: "Apr",
                    value: 24,
                  },
                  {
                    label: "May",
                    value: 49,
                  },
                  {
                    label: "Jun",
                    value: 58,
                  },
                ],
              },
              {
                name: "East",
                data: [
                  {
                    label: "Jan",
                    value: 54,
                  },
                  {
                    label: "Feb",
                    value: 63,
                  },
                  {
                    label: "Mar",
                    value: 28,
                  },
                  {
                    label: "Apr",
                    value: 37,
                  },
                  {
                    label: "May",
                    value: 62,
                  },
                  {
                    label: "Jun",
                    value: 71,
                  },
                ],
              },
              {
                name: "West",
                data: [
                  {
                    label: "Jan",
                    value: 67,
                  },
                  {
                    label: "Feb",
                    value: 76,
                  },
                  {
                    label: "Mar",
                    value: 41,
                  },
                  {
                    label: "Apr",
                    value: 50,
                  },
                  {
                    label: "May",
                    value: 75,
                  },
                  {
                    label: "Jun",
                    value: 24,
                  },
                ],
              },
              {
                name: "Central",
                data: [
                  {
                    label: "Jan",
                    value: 80,
                  },
                  {
                    label: "Feb",
                    value: 29,
                  },
                  {
                    label: "Mar",
                    value: 54,
                  },
                  {
                    label: "Apr",
                    value: 63,
                  },
                  {
                    label: "May",
                    value: 28,
                  },
                  {
                    label: "Jun",
                    value: 37,
                  },
                ],
              },
              {
                name: "Remote",
                data: [
                  {
                    label: "Jan",
                    value: 33,
                  },
                  {
                    label: "Feb",
                    value: 42,
                  },
                  {
                    label: "Mar",
                    value: 67,
                  },
                  {
                    label: "Apr",
                    value: 76,
                  },
                  {
                    label: "May",
                    value: 41,
                  },
                  {
                    label: "Jun",
                    value: 50,
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "chart-line-3-w580",
    title: "Line chart, three series",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "line chart — 3 series",
          chart: {
            type: "line",
            axis_config: {
              categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
              x_label: "Month",
              y_label: "Units",
            },
            series: [
              {
                name: "North",
                data: [
                  {
                    label: "Jan",
                    value: 28,
                  },
                  {
                    label: "Feb",
                    value: 37,
                  },
                  {
                    label: "Mar",
                    value: 62,
                  },
                  {
                    label: "Apr",
                    value: 71,
                  },
                  {
                    label: "May",
                    value: 36,
                  },
                  {
                    label: "Jun",
                    value: 45,
                  },
                ],
              },
              {
                name: "South",
                data: [
                  {
                    label: "Jan",
                    value: 41,
                  },
                  {
                    label: "Feb",
                    value: 50,
                  },
                  {
                    label: "Mar",
                    value: 75,
                  },
                  {
                    label: "Apr",
                    value: 24,
                  },
                  {
                    label: "May",
                    value: 49,
                  },
                  {
                    label: "Jun",
                    value: 58,
                  },
                ],
              },
              {
                name: "East",
                data: [
                  {
                    label: "Jan",
                    value: 54,
                  },
                  {
                    label: "Feb",
                    value: 63,
                  },
                  {
                    label: "Mar",
                    value: 28,
                  },
                  {
                    label: "Apr",
                    value: 37,
                  },
                  {
                    label: "May",
                    value: 62,
                  },
                  {
                    label: "Jun",
                    value: 71,
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "chart-line-6-w640",
    // The chart card caps at 624px, so a 640px column shows the cap; wider
    // forced widths run into the Builder's own pane chrome in captures.
    title: "Line chart, six series, wide",
    surface: "message",
    width: 640,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "line chart — 6 series",
          chart: {
            type: "line",
            axis_config: {
              categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
              x_label: "Month",
              y_label: "Units",
            },
            series: [
              {
                name: "North",
                data: [
                  {
                    label: "Jan",
                    value: 28,
                  },
                  {
                    label: "Feb",
                    value: 37,
                  },
                  {
                    label: "Mar",
                    value: 62,
                  },
                  {
                    label: "Apr",
                    value: 71,
                  },
                  {
                    label: "May",
                    value: 36,
                  },
                  {
                    label: "Jun",
                    value: 45,
                  },
                ],
              },
              {
                name: "South",
                data: [
                  {
                    label: "Jan",
                    value: 41,
                  },
                  {
                    label: "Feb",
                    value: 50,
                  },
                  {
                    label: "Mar",
                    value: 75,
                  },
                  {
                    label: "Apr",
                    value: 24,
                  },
                  {
                    label: "May",
                    value: 49,
                  },
                  {
                    label: "Jun",
                    value: 58,
                  },
                ],
              },
              {
                name: "East",
                data: [
                  {
                    label: "Jan",
                    value: 54,
                  },
                  {
                    label: "Feb",
                    value: 63,
                  },
                  {
                    label: "Mar",
                    value: 28,
                  },
                  {
                    label: "Apr",
                    value: 37,
                  },
                  {
                    label: "May",
                    value: 62,
                  },
                  {
                    label: "Jun",
                    value: 71,
                  },
                ],
              },
              {
                name: "West",
                data: [
                  {
                    label: "Jan",
                    value: 67,
                  },
                  {
                    label: "Feb",
                    value: 76,
                  },
                  {
                    label: "Mar",
                    value: 41,
                  },
                  {
                    label: "Apr",
                    value: 50,
                  },
                  {
                    label: "May",
                    value: 75,
                  },
                  {
                    label: "Jun",
                    value: 24,
                  },
                ],
              },
              {
                name: "Central",
                data: [
                  {
                    label: "Jan",
                    value: 80,
                  },
                  {
                    label: "Feb",
                    value: 29,
                  },
                  {
                    label: "Mar",
                    value: 54,
                  },
                  {
                    label: "Apr",
                    value: 63,
                  },
                  {
                    label: "May",
                    value: 28,
                  },
                  {
                    label: "Jun",
                    value: 37,
                  },
                ],
              },
              {
                name: "Remote",
                data: [
                  {
                    label: "Jan",
                    value: 33,
                  },
                  {
                    label: "Feb",
                    value: 42,
                  },
                  {
                    label: "Mar",
                    value: 67,
                  },
                  {
                    label: "Apr",
                    value: 76,
                  },
                  {
                    label: "May",
                    value: 41,
                  },
                  {
                    label: "Jun",
                    value: 50,
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "chart-area-3-w580",
    title: "Area chart, three series",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "area chart — 3 series",
          chart: {
            type: "area",
            axis_config: {
              categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
              x_label: "Month",
              y_label: "Units",
            },
            series: [
              {
                name: "North",
                data: [
                  {
                    label: "Jan",
                    value: 28,
                  },
                  {
                    label: "Feb",
                    value: 37,
                  },
                  {
                    label: "Mar",
                    value: 62,
                  },
                  {
                    label: "Apr",
                    value: 71,
                  },
                  {
                    label: "May",
                    value: 36,
                  },
                  {
                    label: "Jun",
                    value: 45,
                  },
                ],
              },
              {
                name: "South",
                data: [
                  {
                    label: "Jan",
                    value: 41,
                  },
                  {
                    label: "Feb",
                    value: 50,
                  },
                  {
                    label: "Mar",
                    value: 75,
                  },
                  {
                    label: "Apr",
                    value: 24,
                  },
                  {
                    label: "May",
                    value: 49,
                  },
                  {
                    label: "Jun",
                    value: 58,
                  },
                ],
              },
              {
                name: "East",
                data: [
                  {
                    label: "Jan",
                    value: 54,
                  },
                  {
                    label: "Feb",
                    value: 63,
                  },
                  {
                    label: "Mar",
                    value: 28,
                  },
                  {
                    label: "Apr",
                    value: 37,
                  },
                  {
                    label: "May",
                    value: 62,
                  },
                  {
                    label: "Jun",
                    value: 71,
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  {
    id: "table-basic-w580",
    title: "Table",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "table",
          rows: [
            [
              {
                type: "raw_text",
                text: "Name",
              },
              {
                type: "raw_text",
                text: "Score",
              },
              {
                type: "raw_text",
                text: "Status",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Ada Lovelace",
              },
              {
                type: "raw_text",
                text: "98",
              },
              {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [
                      {
                        type: "text",
                        text: "Ready",
                        style: {
                          bold: true,
                        },
                      },
                    ],
                  },
                ],
              },
            ],
            [
              {
                type: "raw_text",
                text: "Grace Hopper",
              },
              {
                type: "raw_text",
                text: "95",
              },
              {
                type: "raw_text",
                text: "Review",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Katherine Johnson",
              },
              {
                type: "raw_text",
                text: "92",
              },
              {
                type: "raw_text",
                text: "Blocked",
              },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "table-align-wrap-w580",
    title: "Table alignment and wrapping",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "table",
          column_settings: [
            {
              is_wrapped: true,
            },
            {
              align: "center",
            },
            {
              align: "right",
            },
            {
              is_wrapped: false,
            },
          ],
          rows: [
            [
              {
                type: "raw_text",
                text: "Wrapped column",
              },
              {
                type: "raw_text",
                text: "Centered",
              },
              {
                type: "raw_text",
                text: "Right",
              },
              {
                type: "raw_text",
                text: "Unwrapped long column",
              },
            ],
            [
              {
                type: "raw_text",
                text: "A deliberately long cell value that should wrap onto multiple lines when is_wrapped is true",
              },
              {
                type: "raw_text",
                text: "mid",
              },
              {
                type: "raw_text",
                text: "1,234.5",
              },
              {
                type: "raw_text",
                text: "A deliberately long cell value that should truncate or scroll when wrapping is disabled",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Short",
              },
              {
                type: "raw_text",
                text: "c",
              },
              {
                type: "raw_text",
                text: "7",
              },
              {
                type: "raw_text",
                text: "Short",
              },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "data-table-w580",
    // Search, expand, kebab, and pagination caret glyphs are vendored.
    maxDiffPixelRatio: 0.0005,
    title: "Data table",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "data_table",
          caption: "Team scores",
          page_size: 3,
          row_header_column_index: 0,
          rows: [
            [
              {
                type: "raw_text",
                text: "Name",
              },
              {
                type: "raw_text",
                text: "Score",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Ada",
              },
              {
                type: "raw_number",
                value: 98,
                text: "98",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Grace",
              },
              {
                type: "raw_number",
                value: 95,
                text: "95",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Katherine",
              },
              {
                type: "raw_number",
                value: 92,
                text: "92",
              },
            ],
            [
              {
                type: "raw_text",
                text: "Dorothy",
              },
              {
                type: "raw_number",
                value: 90,
                text: "90",
              },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "spacing-rhythm-w580",
    title: "Inter-block spacing rhythm",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "header",
          text: {
            type: "plain_text",
            text: "Header block",
          },
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "text",
                  text: "Rich text after header.",
                },
              ],
            },
          ],
        },
        {
          type: "table",
          rows: [
            [
              {
                type: "raw_text",
                text: "A",
              },
              {
                type: "raw_text",
                text: "B",
              },
            ],
            [
              {
                type: "raw_text",
                text: "1",
              },
              {
                type: "raw_text",
                text: "2",
              },
            ],
          ],
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "Section after table.",
          },
        },
        {
          type: "divider",
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "Section after divider.",
          },
        },
        {
          type: "data_visualization",
          title: "Pie chart — 3 segments",
          chart: {
            type: "pie",
            segments: [
              {
                label: "Alpha",
                value: 5,
              },
              {
                label: "Beta",
                value: 12,
              },
              {
                label: "Gamma",
                value: 19,
              },
            ],
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "mrkdwn",
              text: "Context after chart.",
            },
          ],
        },
      ],
    },
  },
  {
    id: "headers-levels-w580",
    title: "Header levels",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "header",
          level: 1,
          text: {
            type: "plain_text",
            text: "Level one header",
          },
        },
        {
          type: "header",
          level: 2,
          text: {
            type: "plain_text",
            text: "Level two header",
          },
        },
        {
          type: "header",
          level: 3,
          text: {
            type: "plain_text",
            text: "Level three header",
          },
        },
        {
          type: "header",
          level: 4,
          text: {
            type: "plain_text",
            text: "Level four header",
          },
        },
        {
          type: "header",
          text: {
            type: "plain_text",
            text: "Default header",
          },
        },
      ],
    },
  },
  {
    id: "rich-text-full-w580",
    // Bullet glyphs (disc, ring, square) are vendored approximations.
    maxDiffPixelRatio: 0.001,
    title: "Rich text containers, measured",
    surface: "message",
    width: 580,
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "bullet",
              indent: 0,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    {
                      type: "text",
                      text: "Bullet depth zero",
                    },
                  ],
                },
              ],
            },
            {
              type: "rich_text_list",
              style: "bullet",
              indent: 1,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    {
                      type: "text",
                      text: "Bullet depth one",
                    },
                  ],
                },
              ],
            },
            {
              type: "rich_text_list",
              style: "bullet",
              indent: 2,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    {
                      type: "text",
                      text: "Bullet depth two",
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "ordered",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    {
                      type: "text",
                      text: "First ordered item",
                    },
                  ],
                },
                {
                  type: "rich_text_section",
                  elements: [
                    {
                      type: "text",
                      text: "Second ordered item",
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_quote",
              elements: [
                {
                  type: "text",
                  text: "Block quote line one\nBlock quote line two",
                },
              ],
            },
            {
              type: "rich_text_preformatted",
              elements: [
                {
                  type: "text",
                  text: "const answer = 42;\nconsole.log(answer);",
                },
              ],
            },
          ],
        },
      ],
    },
  },
  ...SURFACE_FIXTURES,
];

export const VISUAL_FIXTURES: readonly VisualFixture[] = BASE_FIXTURES.flatMap((fixture) =>
  (["light", "dark"] as const).map((theme) => ({
    ...fixture,
    id: `${fixture.id}-${theme}`,
    theme,
  })),
);
