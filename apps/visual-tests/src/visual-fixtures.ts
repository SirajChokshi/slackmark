import type { BlockKitInput, BlockKitSurface, BlockKitTheme } from "react-blockkit";

export interface VisualFixture {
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
  readonly surface: BlockKitSurface;
  readonly theme: BlockKitTheme;
  readonly title: string;
  /** Renderer width in px; defaults to the 580px Builder message column. */
  readonly width?: number | undefined;
}

interface BaseFixture {
  readonly data: BlockKitInput;
  readonly id: string;
  readonly maxDiffPixelRatio?: number | undefined;
  readonly pendingParity?: string | undefined;
  readonly surface: BlockKitSurface;
  readonly title: string;
  readonly width?: number | undefined;
}

// Served from public/img: the exact 88x88 pixels the Builder golden shows.
// The original Yelp CDN asset is unreachable from the test environment, and
// the renderer's safeImageSrc only accepts absolute http(s) URLs.
const IMAGE_URL = "http://127.0.0.1:3011/img/thai-food.png";

const BASE_FIXTURES: readonly BaseFixture[] = [
  {
    id: "text-layout",
    title: "Text and layout",
    surface: "message",
    // Headed-vs-new-headless Chrome rasterizes a handful of glyph edges
    // differently; 0.005 matches the tightest tolerance used elsewhere.
    maxDiffPixelRatio: 0.005,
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
    maxDiffPixelRatio: 0.005,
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
    // Label advances round ±1px differently than the Builder's rasterizer,
    // shifting each button edge; geometry (28px height, 8px gaps, 56px
    // minimum width, palette) matches the golden.
    maxDiffPixelRatio: 0.03,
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
      "the Builder preview fails to mount this payload (see baseline doc open questions); style and accessibility_label render with full button chrome",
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
            {
              type: "workflow_button",
              text: { type: "plain_text", text: "Approve" },
              style: "primary",
              accessibility_label: "Approve the request workflow",
              workflow: {
                trigger: {
                  url: "https://slack.com/shortcuts/Ft0123/789",
                },
              },
            },
          ],
        },
      ],
    },
  },
  {
    id: "confirm-dialog",
    pendingParity:
      "the confirm dialog only appears after interaction, which the static golden flow cannot capture; dialog chrome is inferred from the Slack client pending a harvest",
    title: "Confirmation dialog carriers",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "confirm_danger",
              text: { type: "plain_text", text: "Delete channel" },
              style: "danger",
              confirm: {
                title: { type: "plain_text", text: "Delete this channel?" },
                text: {
                  type: "mrkdwn",
                  text: "This will archive *#general-archive* for everyone.",
                },
                confirm: { type: "plain_text", text: "Delete" },
                deny: { type: "plain_text", text: "Cancel" },
                style: "danger",
              },
            },
            {
              type: "overflow",
              action_id: "confirm_overflow",
              options: [
                { text: { type: "plain_text", text: "Mute" }, value: "mute" },
                {
                  text: { type: "plain_text", text: "Docs" },
                  value: "docs",
                  url: "https://example.com/docs",
                },
              ],
              confirm: {
                title: { type: "plain_text", text: "Apply this action?" },
                text: { type: "plain_text", text: "You can undo it later." },
                confirm: { type: "plain_text", text: "Apply" },
                deny: { type: "plain_text", text: "Keep as is" },
              },
            },
          ],
        },
      ],
    },
  },
  {
    id: "single-selects",
    maxDiffPixelRatio: 0.008,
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
      ],
    },
  },
  {
    id: "multi-selects",
    pendingParity:
      "the Builder preview fails to mount this payload (see baseline doc open questions); the renderer shows Slack's token field (pills + popover menu) with geometry inferred from the measured single-select pill pending a client harvest",
    title: "Multi selects",
    surface: "message",
    data: {
      blocks: [
        {
          type: "actions",
          elements: [
            {
              type: "multi_static_select",
              action_id: "multi_static",
              placeholder: { type: "plain_text", text: "Static options" },
              initial_options: [{ text: { type: "plain_text", text: "Alpha" }, value: "alpha" }],
              options: [
                { text: { type: "plain_text", text: "Alpha" }, value: "alpha" },
                { text: { type: "plain_text", text: "Beta" }, value: "beta" },
              ],
            },
            {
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
            {
              type: "multi_users_select",
              action_id: "multi_users",
              placeholder: { type: "plain_text", text: "People" },
            },
            {
              type: "multi_conversations_select",
              action_id: "multi_conversations",
              placeholder: { type: "plain_text", text: "Conversations" },
            },
            {
              type: "multi_channels_select",
              action_id: "multi_channels",
              placeholder: { type: "plain_text", text: "Channels" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "choices-pickers",
    maxDiffPixelRatio: 0.02,
    title: "Choices and pickers",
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
              ],
            },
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
            {
              type: "overflow",
              action_id: "overflow",
              options: [
                { text: { type: "plain_text", text: "Edit" }, value: "edit" },
                { text: { type: "plain_text", text: "Archive" }, value: "archive" },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "text-inputs",
    maxDiffPixelRatio: 0.02,
    title: "Text inputs",
    surface: "modal",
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
      ],
    },
  },
  {
    id: "accessibility-fallbacks",
    pendingParity:
      "malformed and future payload shapes cannot be represented in the Block Kit Builder",
    title: "Accessibility fallbacks",
    surface: "modal",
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
    pendingParity:
      "the Builder preview fails to mount this payload (see baseline doc open questions); the renderer shows the drop-zone file input and rich-text composer with chrome inferred from the Slack client pending a harvest",
    title: "Special inputs",
    surface: "modal",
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
    pendingParity:
      "styles/link/broadcast/color match the golden; the remaining diff is deliberate: the Builder cannot resolve the synthetic U…/C… ids, so its golden shows an animated loading shimmer for the user and a lock 'private channel' chip for the channel, while the renderer keeps informative @id/#id mention chips (plus emoji-font glyph differences)",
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
                { type: "user", user_id: "U012ABCDEF" },
                { type: "text", text: " " },
                { type: "channel", channel_id: "C012ABCDEF" },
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
    id: "rich-containers",
    maxDiffPixelRatio: 0.015,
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
    id: "media",
    pendingParity:
      "the Builder preview fails to mount this payload (see baseline doc open questions); image titles sit above the media with the collapse caret, video renders the unfurl-style stack (attribution, linked title, description, player), and file renders the attachment card — all inferred from the Slack client pending a harvest",
    title: "Image, video, and file",
    surface: "message",
    data: {
      blocks: [
        {
          type: "image",
          image_url: IMAGE_URL,
          alt_text: "Thai food",
          title: { type: "plain_text", text: "Image title" },
        },
        {
          type: "video",
          video_url: "https://example.com/video",
          title_url: "https://example.com/video",
          thumbnail_url: IMAGE_URL,
          alt_text: "Video thumbnail",
          title: { type: "plain_text", text: "Video title" },
          description: { type: "plain_text", text: "Video description" },
          provider_icon_url: IMAGE_URL,
          provider_name: "Example",
          author_name: "Sam Author",
        },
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
    // raw_number cells render blank in the Builder; the renderer intentionally
    // shows the value (documented divergence), which costs ~2.4% raw diff.
    maxDiffPixelRatio: 0.03,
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
              { type: "raw_number", value: 98, text: "98" },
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
              { type: "raw_number", value: 95, text: "95" },
              { type: "raw_text", text: "Review" },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "data-table",
    maxDiffPixelRatio: 0.03,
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
    maxDiffPixelRatio: 0.02,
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
    maxDiffPixelRatio: 0.03,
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
    maxDiffPixelRatio: 0.02,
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
    pendingParity:
      "the Builder preview fails to mount this payload (see baseline doc open questions)",
    title: "Container",
    surface: "message",
    data: {
      blocks: [
        {
          type: "container",
          title: { type: "plain_text", text: "Deployment" },
          subtitle: { type: "plain_text", text: "Production" },
          is_collapsible: true,
          has_header_divider: true,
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
      ],
    },
  },
  {
    id: "agent-blocks",
    pendingParity:
      "the Builder preview fails to mount this payload (see baseline doc open questions)",
    title: "Agent blocks",
    surface: "message",
    data: {
      blocks: [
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
          type: "plan",
          title: "Research plan",
          tasks: [
            {
              type: "task_card",
              task_id: "task-2",
              title: "Summarize results",
              status: "pending",
            },
          ],
        },
      ],
    },
  },
  {
    id: "markdown",
    // The golden was captured with exactly this text; list-wrap permutations
    // live in markdown-task-layout (no Builder golden) and unit tests.
    // Residual diff is Lato-substitution advance drift (Slack's self-hosted
    // Lato vs the Google Lato fallback), ~2% raw.
    maxDiffPixelRatio: 0.025,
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
      "no Builder golden for this synthetic nesting; geometry is asserted by the blockquote-paragraphs spec",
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
    // Level glyphs are Lucide-based approximations of Slack's set; their
    // stroke weights differ by a hair at 20px (see baseline doc).
    maxDiffPixelRatio: 0.02,
    title: "Alerts",
    surface: "modal",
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
    maxDiffPixelRatio: 0.02,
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
    maxDiffPixelRatio: 0.02,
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
    maxDiffPixelRatio: 0.02,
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
    maxDiffPixelRatio: 0.02,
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
    maxDiffPixelRatio: 0.03,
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
    id: "chart-line-6-w900",
    maxDiffPixelRatio: 0.03,
    title: "Line chart, six series, wide",
    surface: "message",
    width: 900,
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
    maxDiffPixelRatio: 0.03,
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
    // A handful of glyph edges rasterize differently than the capture.
    maxDiffPixelRatio: 0.002,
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
    maxDiffPixelRatio: 0.02,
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
    maxDiffPixelRatio: 0.03,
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
    maxDiffPixelRatio: 0.02,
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
    // A handful of glyph edges rasterize differently than the capture.
    maxDiffPixelRatio: 0.002,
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
    // A handful of glyph edges rasterize differently than the capture.
    maxDiffPixelRatio: 0.002,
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
];

export const VISUAL_FIXTURES: readonly VisualFixture[] = BASE_FIXTURES.flatMap((fixture) =>
  (["light", "dark"] as const).map((theme) => ({
    ...fixture,
    id: `${fixture.id}-${theme}`,
    theme,
  })),
);
