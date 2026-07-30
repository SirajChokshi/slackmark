import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import { convert, DeterministicPlainTextRenderer } from "../../src/index.js";

const IMAGE_URL = "https://example.com/diagram.png";
const USER_ENTITY = "<@U012AB3CD>";
const CHANNEL_ENTITY = "<#C123ABC456>";
const RENDERER = new DeterministicPlainTextRenderer();
const LINK_URL = "https://e.test";

describe("notification markdown projection", () => {
  it.each([
    ["checked", String.raw`- [x] \*literal\*`, "- [x] *literal*"],
    ["unchecked", String.raw`- [ ] \_literal\_`, "- [ ] _literal_"],
  ])("keeps escaped delimiters in %s task notification text", async (_name, source, expected) => {
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe(expected);
  });

  it.each([
    [
      "paragraph and ordinary list text",
      String.raw`before \*literal\* and **bold**
- \_item\_
- ~~deleted~~`,
      "before *literal* and bold - _item_ - deleted",
    ],
    [
      "nested formatting and a link label",
      String.raw`***bold italic*** [\*literal label\*](https://example.com)`,
      "bold italic *literal label*",
    ],
    [
      "adjacent escapes",
      String.raw`\*\_ \\*formatted* \*literal\*\\\_under\_`,
      String.raw`*_ \formatted *literal*\_under_`,
    ],
  ])("projects escaped punctuation in %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it.each([
    ["escaped closing bracket", String.raw`right \] bracket`, "right ] bracket"],
    [
      "escaped brackets and backslash",
      String.raw`left \[middle\] path\\tail`,
      String.raw`left [middle] path\tail`,
    ],
    ["empty alt text", "", ""],
  ])("projects %s from an image without its syntax or URL", (_name, alt, expected) => {
    const projected = RENDERER.render(`before ![${alt}](${IMAGE_URL}) after`);

    expect(projected).toBe(`before ${expected} after`.replace(/\s+/g, " "));
    expect(projected).not.toContain(IMAGE_URL);
    expect(projected).not.toContain("![");
  });

  it("matches the non-task image control after task serialization", async () => {
    const altSource = String.raw`left \[middle\] path\\tail`;
    const expectedAlt = String.raw`left [middle] path\tail`;
    const task = await convert(`- [ ] ![${altSource}](${IMAGE_URL})`);
    const control = await convert(`![${altSource}](${IMAGE_URL})`);

    expect(task.blocks).toEqual([
      {
        type: "markdown",
        text: `- [ ] ![${altSource}](${IMAGE_URL})`,
      },
    ]);
    expect(task.text).toBe(`- [ ] ${expectedAlt}`);
    expect(control.text).toBe(expectedAlt);
  });

  it.each([
    ["checked task", "- [x]"],
    ["unchecked task", "- [ ]"],
  ])("keeps an escaped image opener literal in a %s", async (_name, prefix) => {
    const source = String.raw`${prefix} \![alt](https://img.test/i.png)`;
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe(`${prefix} ![alt](https://img.test/i.png)`);
  });

  it.each([
    [
      "ordinary paragraph",
      String.raw`before \![alt](https://img.test/i.png) after`,
      "before ![alt](https://img.test/i.png) after",
    ],
    [
      "ordinary list text",
      String.raw`- item \![alt](https://img.test/i.png)`,
      "- item ![alt](https://img.test/i.png)",
    ],
    [
      "even escape parity",
      String.raw`before \\![alt](https://img.test/i.png) after`,
      String.raw`before \alt after`,
    ],
    [
      "odd escape parity",
      String.raw`before \\\![alt](https://img.test/i.png) after`,
      String.raw`before \![alt](https://img.test/i.png) after`,
    ],
  ])("applies escaped image parity in %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  const INLINE_CODE_CASES: ReadonlyArray<readonly [string, string]> = [
    [`\`${USER_ENTITY} *_literal_*\``, `${USER_ENTITY} *_literal_*`],
    [`\`\` \`${USER_ENTITY} *_literal_*\` \`\``, `\`${USER_ENTITY} *_literal_*\``],
    [
      `\`\`\` \`\`${CHANNEL_ENTITY} *_literal_*\`\` \`\`\``,
      `\`\`${CHANNEL_ENTITY} *_literal_*\`\``,
    ],
    ["```` ```<!here> *_literal_*``` ````", "```<!here> *_literal_*```"],
  ];

  it.each(INLINE_CODE_CASES)(
    "preserves an inline code body delimited by varying backtick runs: %s",
    (source, expected) => {
      expect(RENDERER.render(source)).toBe(expected);
    },
  );

  it.each(INLINE_CODE_CASES)(
    "matches the non-task inline-code control after task serialization: %s",
    async (source, expected) => {
      const task = await convert(`- [ ] ${source}`, { capabilities: "latest" });
      const control = await convert(source, { capabilities: "latest" });

      expect(task.blocks).toEqual([{ type: "markdown", text: `- [ ] ${source}` }]);
      expect(task.text).toBe(`- [ ] ${expected}`);
      expect(control.text).toBe(expected);
    },
  );

  it.each([
    ["one trailing backslash", 1, 1],
    ["three trailing backslashes", 1, 3],
    ["two-backtick fence", 2, 1],
    ["three-backtick fence", 3, 3],
    ["four-backtick fence", 4, 1],
  ])("keeps %s inside an inline code span", (_name, fenceLength, backslashes) => {
    const fence = "`".repeat(fenceLength);
    const suffix = "\\".repeat(backslashes);

    expect(RENDERER.render(`${fence}code${suffix}${fence}`)).toBe(`code${suffix}`);
  });

  it("projects an inline code span inside a link label", () => {
    const source = "[before `code\\` after](https://example.com)";

    expect(RENDERER.render(source)).toBe(String.raw`before code\ after`);
  });

  it.each([
    ["heading-like label text", `[# literal](${LINK_URL})`, "# literal"],
    ["meaningful trailing label space", `x[a ](${LINK_URL})y`, "xa y"],
    ["escaped closing label bracket", String.raw`[a \] b](https://e.test)`, "a ] b"],
    ["balanced destination parentheses", `[label](${LINK_URL}/a_(b))`, "label"],
    ["double-quoted title", `[label](${LINK_URL}/a "title")`, "label"],
    ["escaped quote in a title", String.raw`[label](https://e.test/a "a \" title")`, "label"],
    ["single-quoted title", `[label](${LINK_URL}/a 'title')`, "label"],
    ["parenthesized title", `[label](${LINK_URL}/a (title))`, "label"],
    [
      "nested parentheses ending a parenthesized title",
      `[label](${LINK_URL}/a (outer (inner)))`,
      "label)",
    ],
    ["multiline title separator", `[label](${LINK_URL}/a\n"title")`, "label"],
    ["multiline quoted title", `[label](${LINK_URL}/a "line one\nline two")`, "label"],
    ["angle destination containing spaces", `[label](<${LINK_URL}/a b>)`, "label"],
    ["unbracketed angle punctuation", `[label](${LINK_URL}/a<b>)`, "label"],
    ["an image in the label", `[![alt](https://image.test/a_(b).png)](${LINK_URL})`, "alt"],
    [
      "inline code containing a bracket and trailing backslash",
      "[before `code]\\` after](https://e.test)",
      String.raw`before code]\ after`,
    ],
    ["relative serializer destination", "[docs](/docs)", "docs"],
  ])("projects %s inline", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it.each([
    ["link-shaped text in a destination", `[outer](${LINK_URL}/[inner](x))`, "outer"],
    ["link-shaped text in an angle destination", `[outer](<${LINK_URL}/[inner](x)>)`, "outer"],
    [
      "link-shaped text in a double-quoted title",
      `[outer](${LINK_URL} "title [inner](x)")`,
      "outer",
    ],
    [
      "link-shaped text in a single-quoted title",
      `[outer](${LINK_URL} 'title [inner](x)')`,
      "outer",
    ],
  ])("accepts %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it("projects a reference-resolved destination containing link-shaped text", async () => {
    const source = [
      "- [ ] [outer][ref]",
      "",
      `[ref]: <${LINK_URL}/[inner](x)> "title [shape](z)"`,
    ].join("\n");
    const result = await convert(source);

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: `- [ ] [outer](${LINK_URL}/[inner](x))`,
      },
    ]);
    expect(result.text).toBe("- [ ] outer");
  });

  it.each([
    ["nested image alt text", "![outer ![inner](x)](y)", "outer inner"],
    ["link syntax in image alt text", "![outer [inner](x)](y)", "outer inner"],
    ["a nested link deactivating its outer opener", "[outer [inner](x)](y)", "[outer inner](y)"],
    ["a nested image inside a valid link", "[outer ![inner](x)](y)", "outer inner"],
  ])("follows CommonMark for %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it.each([
    ["resolved reference", "[label][ref]\n\n[ref]: https://e.test", "label"],
    ["angle autolink", "<https://e.test/path_(x)>", "https://e.test/path(x)"],
    ["literal URL autolink", "https://e.test/path", "https://e.test/path"],
    ["escaped nested opener", String.raw`[outer \[literal\]](https://e.test)`, "outer [literal]"],
    [
      "code containing link syntax next to a link",
      "`[literal](x)` [label](https://e.test)",
      "[literal](x) label",
    ],
  ])("audits %s around canonical link parsing", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it.each([
    ["escaped opener", String.raw`\[label](https://e.test)`, "[label](https://e.test)"],
    ["destination whitespace", "[label](not valid)", "[label](not valid)"],
    ["unquoted destination whitespace", `[label](${LINK_URL}/a b)`, `[label](${LINK_URL}/a b)`],
    ["unclosed destination", "[label](https://e.test", "[label](https://e.test"],
    [
      "unclosed label before a valid image",
      "[broken ![alt](https://image.test/i.png)",
      "[broken alt",
    ],
  ])("keeps a link with %s literal", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it("preserves adjacent valid, escaped, and malformed link content", () => {
    const source = String.raw`before [# literal](https://e.test); x[a ](https://e.test)y; \[label](https://e.test); [label](not valid); [tail](https://e.test) after`;

    expect(RENDERER.render(source)).toBe(
      "before # literal; xa y; [label](https://e.test); [label](not valid); tail after",
    );
  });

  it.each([
    [
      "malformed outer label",
      `before [broken [good](${LINK_URL}) after`,
      "before [broken good after",
    ],
    [
      "unclosed outer destination",
      `before [broken](${LINK_URL}/unclosed[good](${LINK_URL}) after`,
      `before [broken](${LINK_URL}/unclosedgood after`,
    ],
    [
      "malformed and valid adjacent links",
      `[bad](not valid) then [good](${LINK_URL})`,
      "[bad](not valid) then good",
    ],
  ])("recovers a valid link after %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it("keeps task block JSON while projecting inline-only label content", async () => {
    const source = `- [ ] [# literal](${LINK_URL})`;
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe("- [ ] # literal");
  });

  it.each([201, 20_000])("projects an unbounded %i-character link label", (length) => {
    const label = "x".repeat(length);

    expect(RENDERER.render(`[${label}](${LINK_URL})`)).toBe(label);
  });

  it("does not repeatedly rescan a long malformed link tail", () => {
    const source = "[".repeat(30_000);

    expect(RENDERER.render(source)).toBe(source);
  });

  it("keeps malformed nested-link growth bounded", () => {
    const measureMedian = (nesting: number): number => {
      const source = "[".repeat(nesting) + "x" + "](a".repeat(nesting);
      expect(RENDERER.render(source)).toBe(source);
      const samples = Array.from({ length: 3 }, () => {
        const started = performance.now();
        RENDERER.render(source);
        return performance.now() - started;
      }).toSorted((left, right) => left - right);
      return samples[1] ?? Number.POSITIVE_INFINITY;
    };

    const smaller = measureMedian(2_000);
    const doubled = measureMedian(4_000);

    expect(doubled).toBeLessThan(smaller * 3.25 + 25);
  });

  it("recovers links throughout a long malformed sequence", () => {
    const source = `x[broken [good](${LINK_URL}) `.repeat(2_000);

    expect(RENDERER.render(source)).toBe("x[broken good ".repeat(2_000).trim());
  });

  const FENCED_CODE_CASES: ReadonlyArray<
    readonly [name: string, marker: "`" | "~", length: number, body: string, newline: "\n" | "\r\n"]
  > = [
    ["triple backticks", "`", 3, `${USER_ENTITY} *_literal_*`, "\n"],
    ["four backticks around only three", "`", 4, "```", "\n"],
    ["four backticks around three", "`", 4, `before \`\`\` ${USER_ENTITY} *_literal_*`, "\n"],
    [
      "five backticks around four with CRLF",
      "`",
      5,
      `before \`\`\`\` ${CHANNEL_ENTITY} ~literal~`,
      "\r\n",
    ],
    ["triple tildes", "~", 3, `${USER_ENTITY} *_literal_*`, "\n"],
    ["four tildes around only three", "~", 4, "~~~", "\n"],
    ["four tildes around three", "~", 4, `before ~~~ ${USER_ENTITY} *_literal_*`, "\n"],
    ["five tildes around four with CRLF", "~", 5, `before ~~~~ <!here> ~literal~`, "\r\n"],
  ];

  it.each(FENCED_CODE_CASES)(
    "preserves %s and omits its info string",
    (_name, marker, length, body, newline) => {
      const fence = marker.repeat(length);
      const source = `${fence}text${newline}${body}${newline}${fence}`;

      expect(RENDERER.render(source)).toBe(body);
    },
  );

  it.each(FENCED_CODE_CASES)(
    "matches the non-task fenced-code control for %s",
    async (_name, marker, length, body, newline) => {
      const fence = marker.repeat(length);
      const control = await convert(`${fence}text${newline}${body}${newline}${fence}`);
      const task = await convert(
        `- [ ] lead${newline}${newline}  ${fence}text${newline}  ${body}${newline}  ${fence}`,
        { capabilities: "latest" },
      );

      expect(task.text).toBe(`- [ ] lead ${body}`);
      expect(control.text).toBe(body);
    },
  );

  it("expands Slack entities outside code and keeps them literal inside code", () => {
    expect(RENDERER.render(`outside ${USER_ENTITY}; code \`${USER_ENTITY}\``)).toBe(
      `outside @U012AB3CD; code ${USER_ENTITY}`,
    );
  });

  it.each([
    [
      "an incomplete image",
      String.raw`broken ![alt \] text](https://example.com/image.png`,
      "broken ![alt ] text](https://example.com/image.png",
    ],
    ["an unmatched inline fence", `broken \`${USER_ENTITY} *literal*`, "broken @U012AB3CD literal"],
    [
      "an unclosed backtick fence",
      `\`\`\`\`text\r\n${USER_ENTITY} *literal*`,
      `${USER_ENTITY} *literal*`,
    ],
    ["an unclosed tilde fence", `~~~~text\n${USER_ENTITY} *literal*`, `${USER_ENTITY} *literal*`],
  ])("handles malformed Markdown without over-consuming: %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it("is deterministic over long malformed delimiter runs", () => {
    const sources = [
      "`".repeat(12_000),
      `prefix ${Array.from({ length: 256 }, (_, index) => "`".repeat(index + 1)).join("x")}`,
      `![${String.raw`\]`.repeat(4_000)}`,
      "![alt](".repeat(2_000),
      `${"~".repeat(4_000)}\r\n${USER_ENTITY} *_literal_*`,
    ];

    for (const source of sources) {
      expect(RENDERER.render(source)).toBe(RENDERER.render(source));
    }
  });
});
