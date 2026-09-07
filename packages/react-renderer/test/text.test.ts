import { describe, expect, it } from "vitest";
import { tokenizeMarkdown, tokenizeMrkdwn } from "../src/index.js";
import { formatSlackDate } from "../src/text/date.js";

describe("mrkdwn tokenizer", () => {
  it("parses Slack formatting without HTML injection", () => {
    expect(tokenizeMrkdwn("*bold* _italic_ ~strike~ `code` &lt;safe&gt;")).toEqual([
      { kind: "bold", children: [{ kind: "text", value: "bold" }] },
      { kind: "text", value: " " },
      { kind: "italic", children: [{ kind: "text", value: "italic" }] },
      { kind: "text", value: " " },
      { kind: "strike", children: [{ kind: "text", value: "strike" }] },
      { kind: "text", value: " " },
      { kind: "code", value: "code" },
      { kind: "text", value: " <safe>" },
    ]);
  });

  it("parses Slack references and explicit links", () => {
    expect(
      tokenizeMrkdwn(
        "<@U123> <#C123|general> <!subteam^S123|admins> <!channel> <https://example.com|open>",
      ),
    ).toEqual([
      { id: "U123", kind: "user" },
      { kind: "text", value: " " },
      { fallback: "general", id: "C123", kind: "channel" },
      { kind: "text", value: " " },
      { fallback: "admins", id: "S123", kind: "usergroup" },
      { kind: "text", value: " " },
      { kind: "broadcast", range: "channel" },
      { kind: "text", value: " " },
      { href: "https://example.com", kind: "link", label: "open" },
    ]);
  });

  it("splits legacy labels from user mentions and broadcasts", () => {
    expect(tokenizeMrkdwn("<@U024BE7LH|bob> says <!here|here> and <!everyone|all>")).toEqual([
      { fallback: "bob", id: "U024BE7LH", kind: "user" },
      { kind: "text", value: " says " },
      { kind: "broadcast", range: "here" },
      { kind: "text", value: " and " },
      { kind: "broadcast", range: "everyone" },
    ]);
  });

  it("preserves empty fallback labels in the public token contract", () => {
    expect(
      tokenizeMrkdwn("<@U123|> <#C123|> <!subteam^S123|> <!date^not-a-number^{date_short}|>"),
    ).toEqual([
      { fallback: "", id: "U123", kind: "user" },
      { kind: "text", value: " " },
      { fallback: "", id: "C123", kind: "channel" },
      { kind: "text", value: " " },
      { fallback: "", id: "S123", kind: "usergroup" },
      { kind: "text", value: " " },
      {
        fallback: "",
        format: "{date_short}",
        id: "not-a-number",
        kind: "date",
      },
    ]);
  });
});

describe("formatSlackDate", () => {
  // 1392734382 = Tuesday, February 18th, 2014 (UTC) — the docs example stamp.
  const STAMP = 1392734382;

  it("renders {date_slash} month-first like Slack (02/18/2014)", () => {
    expect(formatSlackDate(STAMP, "{date_slash}")).toBe("02/18/2014");
  });

  it("renders {date} and {date_pretty} with ordinal and year", () => {
    expect(formatSlackDate(STAMP, "{date}")).toBe("February 18th, 2014");
    expect(formatSlackDate(STAMP, "Due {date_pretty}")).toBe("Due February 18th, 2014");
  });

  it("keeps the other documented tokens stable", () => {
    expect(formatSlackDate(STAMP, "{date_num}")).toBe("2014-02-18");
    expect(formatSlackDate(STAMP, "{date_short}")).toBe("Feb 18, 2014");
    expect(formatSlackDate(STAMP, "{date_long}")).toBe("Tuesday, February 18th, 2014");
  });

  it("falls back for unsupported tokens", () => {
    expect(formatSlackDate(STAMP, "{ago}", "3 years ago")).toBe("3 years ago");
  });

  it("formats clock, ordinal, pretty, and ago tokens with a viewer context", () => {
    const context = { now: STAMP + 2 * 365 * 86_400 + 86_400, timeZone: "America/Los_Angeles" };
    expect(formatSlackDate(STAMP, "{time}", undefined, context)).toBe("6:39 AM");
    expect(formatSlackDate(STAMP, "{time_secs}", undefined, context)).toBe("6:39:42 AM");
    expect(formatSlackDate(STAMP, "{date_long_full}", undefined, context)).toBe(
      "February 18th, 2014",
    );
    expect(formatSlackDate(STAMP, "{ago}", undefined, context)).toBe("2 years ago");
    expect(formatSlackDate(STAMP, "{date_short_pretty}", undefined, { now: STAMP })).toBe("today");
    expect(formatSlackDate(STAMP, "{date_pretty}", undefined, { now: STAMP + 86_400 })).toBe(
      "yesterday",
    );
  });
});

describe("standard Markdown tokenizer", () => {
  it("recognizes headings, task lists, code, and tables", () => {
    const tokens = tokenizeMarkdown(
      [
        "# Report",
        "",
        "- [x] Done",
        "- [ ] Pending",
        "",
        "| Name | Score |",
        "| --- | ---: |",
        "| Ada | 10 |",
        "",
        "```ts",
        "const answer = 42;",
        "```",
      ].join("\n"),
    );

    expect(tokens.map((token) => token.kind)).toEqual(["heading", "list", "table", "code"]);
  });
});
