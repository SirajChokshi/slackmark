import { within } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlockKit } from "../src/index.js";
import { formatSlackDate } from "../src/text/date.js";
import { mulberry32 } from "./mulberry32.js";
import { renderInputElement } from "./render-input.js";

const MAX_DATE_TIMESTAMP_SECONDS = 8_640_000_000_000;
const MIN_SLACK_TIMESTAMP = 1_000_000_000;
const MAX_SLACK_TIMESTAMP = 9_999_999_999;
const SPRING_FORWARD_BEFORE = Date.UTC(2024, 2, 10, 9, 59) / 1000;
const SPRING_FORWARD_AFTER = Date.UTC(2024, 2, 10, 10, 0) / 1000;
const FALL_BACK_FIRST = Date.UTC(2024, 10, 3, 8, 30) / 1000;
const FALL_BACK_SECOND = Date.UTC(2024, 10, 3, 9, 30) / 1000;
const TIME_ZONES = ["UTC", "America/Los_Angeles", "Asia/Kathmandu", "Pacific/Kiritimati"] as const;
const DATE_FORMATS = [
  "{date_num} {time_secs}",
  "{date_slash}",
  "{date_long}",
  "{date_short_pretty} {time}",
] as const;

function useTimeZone(timeZone: string): void {
  vi.stubEnv("TZ", timeZone);
}

function datetimeValue(timestamp: unknown): string | null {
  const { html, warnings } = renderInputElement(
    {
      type: "datetimepicker",
      action_id: "datetime",
      initial_date_time: timestamp,
    },
    "modal",
  );
  const container = document.createElement("div");
  container.innerHTML = html;

  expect(warnings).toEqual([]);
  return container.querySelector('input[type="datetime-local"]')?.getAttribute("value") ?? null;
}

function renderRichDates(timestamps: readonly number[]): string {
  return renderToStaticMarkup(
    <BlockKit
      data={{
        blocks: [
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: timestamps.flatMap((timestamp, index) => [
                  {
                    type: "date",
                    timestamp,
                    format: DATE_FORMATS[index % DATE_FORMATS.length] ?? "{date_num}",
                    fallback: "Unavailable",
                  },
                  { type: "text", text: "|" },
                ]),
              },
            ],
          },
        ],
      }}
    />,
  );
}

function renderDatePicker(initialDate: string): string {
  return renderToStaticMarkup(
    <BlockKit
      data={{
        blocks: [
          {
            type: "actions",
            elements: [{ type: "datepicker", action_id: "date", initial_date: initialDate }],
          },
        ],
      }}
    />,
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("date and time rendering", () => {
  it("renders a seeded picker corpus without warnings in each timezone", () => {
    const random = mulberry32(0x71e3f00d);

    for (const timeZone of TIME_ZONES) {
      useTimeZone(timeZone);
      for (let index = 0; index < 32; index += 1) {
        const timestamp =
          MIN_SLACK_TIMESTAMP +
          Math.floor(random() * (MAX_SLACK_TIMESTAMP - MIN_SLACK_TIMESTAMP + 1));
        const isoDate = new Date(timestamp * 1000).toISOString();
        const hour = String(Math.floor(random() * 24)).padStart(2, "0");
        const minute = String(Math.floor(random() * 60)).padStart(2, "0");
        const cases = [
          {
            element: {
              type: "datepicker",
              action_id: `date-${String(index)}`,
              initial_date: isoDate.slice(0, 10),
            },
            label: 'aria-label="Select a date"',
          },
          {
            element: {
              type: "datetimepicker",
              action_id: `datetime-${String(index)}`,
              initial_date_time: timestamp,
            },
            label: 'aria-label="Select a date and time"',
          },
          {
            element: {
              type: "timepicker",
              action_id: `time-${String(index)}`,
              initial_time: `${hour}:${minute}`,
            },
            label: 'aria-label="Select a time"',
          },
        ] as const;

        for (const testCase of cases) {
          const { html, warnings } = renderInputElement(testCase.element, "modal");
          expect(warnings).toEqual([]);
          expect(html).toContain(testCase.label);
          expect(html).not.toContain("data-unhandled-element");
        }
      }
    }
  });

  it("formats seeded rich-text dates identically across timezone offsets", () => {
    const random = mulberry32(0xd47e5eed);
    const randomTimestamps = Array.from({ length: 64 }, () =>
      Math.trunc((random() - 0.5) * 16_000_000_000),
    );
    const timestamps = [
      ...randomTimestamps,
      SPRING_FORWARD_BEFORE,
      SPRING_FORWARD_AFTER,
      FALL_BACK_FIRST,
      FALL_BACK_SECOND,
      0,
      -1,
      MAX_DATE_TIMESTAMP_SECONDS,
      -MAX_DATE_TIMESTAMP_SECONDS,
      MAX_DATE_TIMESTAMP_SECONDS + 1,
      Number.MAX_VALUE,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    const renders = TIME_ZONES.map((timeZone) => {
      useTimeZone(timeZone);
      return renderRichDates(timestamps);
    });

    expect(new Set(renders).size).toBe(1);
    expect(renders[0]).toContain("2024-03-10 09:59:00");
    expect(renders[0]).toContain("Unavailable");
  });

  it("handles extended and invalid timestamps without malformed fallback dates", () => {
    expect(formatSlackDate(MAX_DATE_TIMESTAMP_SECONDS, "")).toBe("275760-09-13");
    expect(formatSlackDate(-MAX_DATE_TIMESTAMP_SECONDS, "")).toBe("-271821-04-20");

    for (const timestamp of [
      MAX_DATE_TIMESTAMP_SECONDS + 1,
      -MAX_DATE_TIMESTAMP_SECONDS - 1,
      Number.MAX_VALUE,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(formatSlackDate(timestamp, "{date_num}", "Unavailable")).toBe("Unavailable");
    }
  });

  it("uses local wall time across DST gaps and repeated hours", () => {
    useTimeZone("America/Los_Angeles");

    expect(datetimeValue(SPRING_FORWARD_BEFORE)).toBe("2024-03-10T01:59");
    expect(datetimeValue(SPRING_FORWARD_AFTER)).toBe("2024-03-10T03:00");
    expect(datetimeValue(FALL_BACK_FIRST)).toBe("2024-11-03T01:30");
    expect(datetimeValue(FALL_BACK_SECOND)).toBe("2024-11-03T01:30");

    useTimeZone("UTC");
    expect(datetimeValue(SPRING_FORWARD_BEFORE)).toBe("2024-03-10T09:59");
    expect(datetimeValue(SPRING_FORWARD_AFTER)).toBe("2024-03-10T10:00");
  });

  it("rejects malformed datetime defaults without coercion or crashes", () => {
    const malformedTimestamps: readonly unknown[] = [
      null,
      true,
      false,
      "",
      "1700000000",
      [],
      [1],
      {},
      1n,
      Symbol("timestamp"),
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_VALUE,
    ];

    for (const timestamp of malformedTimestamps) {
      const { html, warnings } = renderInputElement(
        {
          type: "datetimepicker",
          initial_date_time: timestamp,
        },
        "modal",
      );

      expect(warnings).toEqual([]);
      expect(html).toContain("data-unhandled-element");
      expect(html).not.toContain('type="datetime-local"');
    }
  });

  it("visibly rejects invalid date, time, timestamp, and timezone fields", () => {
    for (const element of [
      { type: "datepicker", initial_date: "2023-02-29" },
      { type: "datepicker", initial_date: "2024-2-29" },
      { type: "timepicker", initial_time: "24:00" },
      { type: "timepicker", initial_time: "09:30", timezone: "Mars/Olympus" },
      { type: "datetimepicker", initial_date_time: MIN_SLACK_TIMESTAMP - 1 },
      { type: "datetimepicker", initial_date_time: MAX_SLACK_TIMESTAMP + 1 },
    ]) {
      const { html, warnings } = renderInputElement(element, "modal");

      expect(warnings).toEqual([]);
      expect(html).toContain("data-unhandled-element");
    }
  });

  it("keeps picker SSR clock-independent and exposes accessible controls", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-08T00:30:00.000Z"));
    useTimeZone("UTC");
    const utcHtml = renderDatePicker("2026-03-08");
    useTimeZone("America/Los_Angeles");
    const losAngelesHtml = renderDatePicker("2026-03-08");

    expect(utcHtml).toBe(losAngelesHtml);
    expect(utcHtml).toContain("03/08/2026");
    expect(utcHtml).not.toContain("Today");

    vi.useRealTimers();
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                { type: "datepicker", action_id: "date", initial_date: "2024-03-10" },
                {
                  type: "datetimepicker",
                  action_id: "datetime",
                  initial_date_time: SPRING_FORWARD_AFTER,
                },
                { type: "timepicker", action_id: "time", initial_time: "03:00" },
              ],
            },
          ],
        }}
      />,
    );

    expect(within(container).getByRole("button", { name: "Select a date" })).toBeTruthy();
    expect(within(container).getByLabelText("Select a date and time")).toHaveProperty(
      "value",
      "2024-03-10T03:00",
    );
    expect(within(container).getByLabelText("Select a time")).toHaveProperty("value", "03:00");
  });

  it("reconciles server and viewer timezones after hydration across DST boundaries", async () => {
    for (const testCase of [
      {
        timestamp: SPRING_FORWARD_BEFORE,
        serverValue: "2024-03-10T09:59",
        viewerValue: "2024-03-10T01:59",
      },
      {
        timestamp: SPRING_FORWARD_AFTER,
        serverValue: "2024-03-10T10:00",
        viewerValue: "2024-03-10T03:00",
      },
      {
        timestamp: FALL_BACK_FIRST,
        serverValue: "2024-11-03T08:30",
        viewerValue: "2024-11-03T01:30",
      },
      {
        timestamp: FALL_BACK_SECOND,
        serverValue: "2024-11-03T09:30",
        viewerValue: "2024-11-03T01:30",
      },
    ]) {
      useTimeZone("UTC");
      const element = (
        <BlockKit
          data={{
            blocks: [
              {
                type: "actions",
                elements: [
                  {
                    type: "datetimepicker",
                    action_id: "datetime",
                    initial_date_time: testCase.timestamp,
                  },
                ],
              },
            ],
          }}
        />
      );
      const container = document.createElement("div");
      container.innerHTML = renderToString(element);
      const input = container.querySelector<HTMLInputElement>('input[type="datetime-local"]');
      const recoverableErrors: unknown[] = [];
      const consoleErrors: unknown[][] = [];

      expect(input?.value).toBe(testCase.serverValue);

      useTimeZone("America/Los_Angeles");
      // React reports hydration mismatches through this process boundary.
      // oxlint-disable-next-line no-console
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation((...arguments_: unknown[]) => {
          consoleErrors.push(arguments_);
        });
      const root = hydrateRoot(container, element, {
        onRecoverableError(error) {
          recoverableErrors.push(error);
        },
      });

      await act(async () => {});

      expect(input?.value).toBe(testCase.viewerValue);
      expect(recoverableErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);

      await act(async () => {
        root.unmount();
      });
      consoleError.mockRestore();
    }
  });
});
