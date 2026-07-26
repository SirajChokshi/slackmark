import type { BlockKitData, BlockKitSurface } from "react-blockkit";

export interface SiteTemplate {
  readonly data: BlockKitData;
  readonly description: string;
  readonly id: string;
  readonly json: string;
  readonly label: string;
  readonly surface: BlockKitSurface;
}

interface TemplateSource {
  readonly data: BlockKitData;
  readonly description: string;
  readonly id: string;
  readonly label: string;
  readonly surface: BlockKitSurface;
}

const TEMPLATE_SOURCES: readonly TemplateSource[] = [
  {
    id: "release",
    surface: "message",
    label: "Release update",
    description: "Header, context, fields, and actions",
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
            text: "*Website refresh* is ready to ship.\nThe final review passed with no blockers.",
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "plain_text",
              text: "Updated 3 minutes ago · Release #128",
            },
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
        {
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "view_release",
              style: "primary",
              text: { type: "plain_text", text: "View release" },
            },
            {
              type: "button",
              action_id: "open_changelog",
              text: { type: "plain_text", text: "Changelog" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "approval",
    surface: "message",
    label: "Approval request",
    description: "Card, metadata, and decision actions",
    data: {
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "💳 *Expense approval requested*",
          },
        },
        {
          type: "card",
          slack_icon: { type: "icon", name: "receipt" },
          title: { type: "plain_text", text: "Client dinner · $284.50" },
          subtitle: {
            type: "plain_text",
            text: "Submitted by Sarah Chen",
          },
          body: {
            type: "mrkdwn",
            text: "Dinner with the Acme team after the quarterly planning session.",
          },
          subtext: {
            type: "plain_text",
            text: "Cost center: Customer Success",
          },
          actions: [
            {
              type: "button",
              action_id: "deny_expense",
              style: "danger",
              text: { type: "plain_text", text: "Deny" },
            },
            {
              type: "button",
              action_id: "approve_expense",
              style: "primary",
              text: { type: "plain_text", text: "Approve" },
            },
          ],
        },
        {
          type: "context",
          elements: [{ type: "plain_text", text: "Submitted today · Receipt attached" }],
        },
      ],
    },
  },
  {
    id: "incident",
    surface: "message",
    label: "Incident response",
    description: "Status, timeline, and response controls",
    data: {
      blocks: [
        {
          type: "header",
          level: 2,
          text: { type: "plain_text", text: "API latency incident" },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "🔴 *Investigating* elevated p95 latency in `us-east-1`.",
          },
          fields: [
            { type: "mrkdwn", text: "*Started*\n18 minutes ago" },
            { type: "mrkdwn", text: "*Impact*\n12% of requests" },
            { type: "mrkdwn", text: "*Commander*\n@on-call" },
            { type: "mrkdwn", text: "*Service*\nPublic API" },
          ],
        },
        { type: "divider" },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "bullet",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Traffic shifted away from one host." }],
                },
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Database saturation is normal." }],
                },
              ],
            },
          ],
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "open_incident",
              style: "primary",
              text: { type: "plain_text", text: "Open incident" },
            },
            {
              type: "button",
              action_id: "page_on_call",
              text: { type: "plain_text", text: "Page on-call" },
            },
          ],
        },
      ],
    },
  },
  {
    id: "metrics",
    surface: "message",
    label: "Metrics dashboard",
    description: "Chart and paginated data table",
    data: {
      blocks: [
        {
          type: "data_visualization",
          title: "Weekly completions",
          chart: {
            type: "bar",
            axis_config: {
              categories: ["Mon", "Tue", "Wed", "Thu", "Fri"],
              y_label: "Tasks",
            },
            series: [
              {
                name: "Completed",
                data: [
                  { label: "Mon", value: 18 },
                  { label: "Tue", value: 24 },
                  { label: "Wed", value: 21 },
                  { label: "Thu", value: 29 },
                  { label: "Fri", value: 26 },
                ],
              },
            ],
          },
        },
        {
          type: "data_table",
          caption: "Team performance",
          page_size: 5,
          row_header_column_index: 0,
          rows: [
            [
              { type: "raw_text", text: "Team" },
              { type: "raw_text", text: "Completed" },
              { type: "raw_text", text: "Trend" },
            ],
            [
              { type: "raw_text", text: "Platform" },
              { type: "raw_number", value: 42, text: "42" },
              { type: "raw_text", text: "↑ 12%" },
            ],
            [
              { type: "raw_text", text: "Mobile" },
              { type: "raw_number", value: 36, text: "36" },
              { type: "raw_text", text: "↑ 8%" },
            ],
            [
              { type: "raw_text", text: "Web" },
              { type: "raw_number", value: 40, text: "40" },
              { type: "raw_text", text: "→ 0%" },
            ],
          ],
        },
      ],
    },
  },
  {
    id: "agent",
    surface: "message",
    label: "Agent research",
    description: "Plan, task progress, sources, and feedback",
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
                      {
                        type: "text",
                        text: "Reviewing enterprise tiers and usage limits.",
                      },
                    ],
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
          ],
        },
        {
          type: "context_actions",
          elements: [
            {
              type: "feedback_buttons",
              action_id: "research_feedback",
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
    id: "form",
    surface: "modal",
    label: "Team survey",
    description: "Inputs, radio choices, and date picker",
    data: {
      blocks: [
        {
          type: "header",
          level: 2,
          text: { type: "plain_text", text: "Weekly team check-in" },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "How was your week?" },
          element: {
            type: "radio_buttons",
            action_id: "week_rating",
            options: [
              {
                text: { type: "plain_text", text: "Great" },
                value: "great",
              },
              {
                text: { type: "plain_text", text: "Okay" },
                value: "okay",
              },
              {
                text: { type: "plain_text", text: "Tough" },
                value: "tough",
              },
            ],
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "What should we improve?" },
          optional: true,
          element: {
            type: "plain_text_input",
            action_id: "improvements",
            multiline: true,
            placeholder: { type: "plain_text", text: "Write something" },
          },
        },
        {
          type: "input",
          label: { type: "plain_text", text: "Follow-up date" },
          element: {
            type: "datepicker",
            action_id: "follow_up",
            initial_date: "2026-07-20",
          },
        },
      ],
    },
  },
  {
    id: "catalog",
    surface: "message",
    label: "Product catalog",
    description: "Carousel cards and request actions",
    data: {
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "💻 *Recommended laptops*\nConfigured for design and engineering.",
          },
        },
        {
          type: "carousel",
          elements: [
            {
              type: "card",
              slack_icon: { type: "icon", name: "computer" },
              title: { type: "plain_text", text: "Performance 14″" },
              subtitle: { type: "plain_text", text: "32 GB · 1 TB" },
              body: {
                type: "plain_text",
                text: "For local builds, data work, and motion design.",
              },
              actions: [
                {
                  type: "button",
                  action_id: "request_performance",
                  style: "primary",
                  text: { type: "plain_text", text: "Request" },
                },
              ],
            },
            {
              type: "card",
              slack_icon: { type: "icon", name: "computer" },
              title: { type: "plain_text", text: "Everyday 13″" },
              subtitle: { type: "plain_text", text: "16 GB · 512 GB" },
              body: {
                type: "plain_text",
                text: "A light setup for docs, planning, and reviews.",
              },
              actions: [
                {
                  type: "button",
                  action_id: "request_everyday",
                  text: { type: "plain_text", text: "Request" },
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "changelog",
    surface: "message",
    label: "Changelog",
    description: "Version notes with sections and links",
    data: {
      blocks: [
        {
          type: "header",
          level: 2,
          text: { type: "plain_text", text: "Changelog · v0.3.0" },
        },
        {
          type: "context",
          elements: [
            {
              type: "plain_text",
              text: "Published today · npm slackmark & react-blockkit",
            },
          ],
        },
        { type: "divider" },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*slackmark*\n• Native Slack entities in rich text (`<@U…>`, `<#C…>`, `<!here>`)\n• Breaking budget API cleanup ahead of 0.3.0",
          },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*react-blockkit*\n• Interactive elements no longer hard-fail on Slack limit overflows\n• Breaking: remove ignored component props",
          },
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "read_full_changelog",
              style: "primary",
              text: { type: "plain_text", text: "Full changelog" },
              url: "https://github.com/SirajChokshi/slackmark",
            },
            {
              type: "button",
              action_id: "view_on_npm",
              text: { type: "plain_text", text: "View on npm" },
              url: "https://www.npmjs.com/package/slackmark",
            },
          ],
        },
      ],
    },
  },
];

export const SITE_TEMPLATES: readonly SiteTemplate[] = TEMPLATE_SOURCES.map((template) => ({
  ...template,
  json: JSON.stringify(template.data, null, 2),
}));

export const DEFAULT_TEMPLATE_ID = "release";

export function findTemplate(id: string): SiteTemplate | undefined {
  return SITE_TEMPLATES.find((template) => template.id === id);
}

export function requireTemplate(id: string): SiteTemplate {
  const template = findTemplate(id);
  if (template === undefined) {
    throw new Error(`Unknown site template: ${id}`);
  }
  return template;
}
