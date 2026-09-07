import { render, screen, within } from "@testing-library/react";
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

function datetimeLabels(timestamp: unknown): { date: string | null; time: string | null } {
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
  return {
    date: container.querySelector('[data-picker="date"] [data-picker-value]')?.textContent ?? null,
    time: container.querySelector('[data-picker="time"] [data-picker-value]')?.textContent ?? null,
  };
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
            label: "Time zone: ",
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

  it("reads preformatted rich-text dates on the viewer clock after mount", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_preformatted",
                  elements: [
                    { type: "text", text: "at " },
                    { type: "date", timestamp: SPRING_FORWARD_AFTER, format: "{time}" },
                  ],
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(screen.getByText(/at 10:00 AM/)).toBeTruthy();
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
    expect(renders[0]).toContain("2024-03-10 9:59:00 AM");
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

  it("renders SSR datetime labels in UTC regardless of server zone", () => {
    // Hydration swaps in the viewer's zone (covered by the reconciliation
    // test below); the server markup must not leak the server's zone.
    for (const timeZone of ["America/Los_Angeles", "UTC", "Asia/Kathmandu"]) {
      useTimeZone(timeZone);
      expect(datetimeLabels(SPRING_FORWARD_BEFORE)).toEqual({
        date: "March 10th, 2024",
        time: "9:59 AM",
      });
      expect(datetimeLabels(FALL_BACK_SECOND)).toEqual({
        date: "November 3rd, 2024",
        time: "9:30 AM",
      });
    }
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
      expect(html).not.toContain('aria-label="Select a date"');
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

  it("degrades date and time pickers whose placeholder text is not a string", () => {
    const placeholder = { type: "plain_text", text: { nested: true } };
    for (const type of ["datepicker", "timepicker"] as const) {
      const { html, warnings } = renderInputElement({ type, placeholder }, "modal");

      expect(warnings).toEqual([]);
      expect(html).toContain(`data-unhandled-element="${type}"`);
      expect(html).not.toContain("[object Object]");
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

    // Fields in DOM order: datepicker, datetimepicker date+time pills,
    // timepicker. SSR shows the UTC sentinel for the absolute instant
    // (2024-03-10T10:00Z) until hydration resolves the viewer zone.
    const faceText = (picker: string): (string | null)[] =>
      Array.from(
        container.querySelectorAll(`[data-picker="${picker}"] [data-picker-value]`),
        (face) => face.textContent,
      );
    expect(faceText("date")).toEqual(["03/10/2024", "March 10th, 2024"]);
    expect(faceText("time")).toEqual(["10:00 AM", "3:00 AM"]);
    for (const combobox of within(container).getAllByRole("combobox")) {
      expect(combobox.getAttribute("aria-expanded")).toBe("false");
    }
    expect(within(container).getAllByRole("combobox", { name: "Select a date" })).toHaveLength(2);
    expect(within(container).getAllByRole("combobox", { name: "Select a time" })).toHaveLength(2);
  });

  it("reconciles server and viewer timezones after hydration across DST boundaries", async () => {
    for (const testCase of [
      {
        timestamp: SPRING_FORWARD_BEFORE,
        serverTime: "9:59 AM",
        viewerTime: "1:59 AM",
      },
      {
        timestamp: SPRING_FORWARD_AFTER,
        serverTime: "10:00 AM",
        viewerTime: "3:00 AM",
      },
      {
        timestamp: FALL_BACK_FIRST,
        serverTime: "8:30 AM",
        viewerTime: "1:30 AM",
      },
      {
        timestamp: FALL_BACK_SECOND,
        serverTime: "9:30 AM",
        viewerTime: "1:30 AM",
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
      const timePill = container.querySelector('[data-picker="time"] [data-picker-value]');
      const recoverableErrors: unknown[] = [];
      const consoleErrors: unknown[][] = [];

      expect(timePill?.textContent).toBe(testCase.serverTime);
      expect(container.textContent).toContain("Time zone: Monrovia, Reykjavik");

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

      expect(timePill?.textContent).toBe(testCase.viewerTime);
      expect(container.textContent).toContain("Time zone: Pacific Time (US and Canada)");
      expect(recoverableErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);

      await act(async () => {
        root.unmount();
      });
      consoleError.mockRestore();
    }
  });
});
