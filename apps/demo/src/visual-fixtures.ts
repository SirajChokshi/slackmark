import type { BlockKitData, BlockKitSurface, BlockKitTheme } from "gfm-to-slack-react";

export interface VisualFixture {
  readonly data: BlockKitData;
  readonly id: string;
  readonly surface: BlockKitSurface;
  readonly theme: BlockKitTheme;
  readonly title: string;
}

interface BaseFixture {
  readonly data: BlockKitData;
  readonly id: string;
  readonly surface: BlockKitSurface;
  readonly title: string;
}

const IMAGE_URL = "https://s3-media3.fl.yelpcdn.com/bphoto/c7ed05m9lC2EmA3Aruue7A/o.jpg";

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
          hint: { type: "plain_text", text: "A helpful hint" },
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
    id: "special-inputs",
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
          thumbnail_url: IMAGE_URL,
          alt_text: "Video thumbnail",
          title: { type: "plain_text", text: "Video title" },
          description: { type: "plain_text", text: "Video description" },
          provider_name: "Example",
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
    id: "alert",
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
];

export const VISUAL_FIXTURES: readonly VisualFixture[] = BASE_FIXTURES.flatMap((fixture) =>
  (["light", "dark"] as const).map((theme) => ({
    ...fixture,
    id: `${fixture.id}-${theme}`,
    theme,
  })),
);
