import { describe, expect, it } from "vitest";
import { tokenizeMarkdown, tokenizeMrkdwn } from "../src/index.js";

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
