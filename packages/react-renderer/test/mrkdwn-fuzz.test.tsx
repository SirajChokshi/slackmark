// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit, tokenizeMrkdwn } from "../src/index.js";
import { mulberry32 } from "./mulberry32.js";

const CORPUS_SIZE = 1_000;
const FRAGMENTS = [
  ":wave: :100: :+1: :not_a_real_emoji:",
  "12:30:45 1:2:3 a:b:c",
  "&lt;tag&gt; &amp; &#58;wave&#58;",
  "<@U123> <#C123|general> <!subteam^S123|admins>",
  "<!here> <!channel|channel> <!everyone|all>",
  "<!date^1392734382^{date_short} at {time}^https://example.com|Feb 18>",
  String.raw`\*literal\* \_literal\_ \~literal\~ \`literal\` \<@U123> \:wave:`,
  "<@> <#> <!subteam^> <!date^^|fallback>",
  "<unterminated ".repeat(16),
  ":unterminated ".repeat(16),
  `:${"a".repeat(65)}: <${"x".repeat(512)}>`,
  "café:wave: 中文:wave: العربية:wave: e\u0301:wave:",
  "😀:wave: :wave:😀 👨‍👩‍👧‍👦 :wave:",
  "*nested _styles ~and `code`~_*",
  "plain \u0000 control \u0001 text",
] as const;

describe("mrkdwn hostile corpus", () => {
  it("tokenizes and server-renders deterministic syntax combinations", () => {
    for (let seed = 0; seed < CORPUS_SIZE; seed += 1) {
      const source = fuzzSource(seed);
      const first = tokenizeMrkdwn(source);
      const second = tokenizeMrkdwn(source);
      const html = renderToStaticMarkup(
        <BlockKit data={[{ text: { text: source, type: "mrkdwn" }, type: "section" }]} />,
      );

      expect(second, `tokens for seed ${String(seed)}`).toEqual(first);
      expect(html.length, `HTML length for seed ${String(seed)}`).toBeGreaterThan(0);
      expect(html, `HTML for seed ${String(seed)}`).not.toContain("[object Object]");
    }
  });

  it("keeps a long unterminated entity candidate literal", () => {
    const candidate = `<@${"U".repeat(65_536)}`;

    expect(tokenizeMrkdwn(candidate)).toEqual([{ kind: "text", value: candidate }]);
  });
});

function fuzzSource(seed: number): string {
  const random = mulberry32(seed);
  const count = 1 + Math.floor(random() * 8);
  const parts: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const fragment = FRAGMENTS[Math.floor(random() * FRAGMENTS.length)] ?? "";
    parts.push(random() < 0.5 ? fragment : Array.from(fragment).toReversed().join(""));
  }
  return parts.join(random() < 0.5 ? " " : "\n");
}
