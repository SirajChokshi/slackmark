// Seeded SlackMark generator for the invariant fuzz suite. Walks the grammar —
// nesting, every dialect feature, unicode hazards, pathological sizes — from a
// plain deterministic PRNG: no property-testing dependency, no wall clock, and
// no randomness beyond the seed, so every finding reproduces from one number.

/** Deterministic PRNG. Same seed always yields the same document. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function pick<T>(rng: Rng, items: ReadonlyArray<T>): T {
  return items[Math.floor(rng() * items.length)] as T;
}

function int(rng: Rng, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function chance(rng: Rng, p: number): boolean {
  return rng() < p;
}

/**
 * Unicode shapes that break naive string handling: ZWJ and tag emoji
 * sequences, stacked combining marks, bidi overrides, astral-plane code
 * points, variation selectors, regional indicators, lone surrogates.
 */
const UNICODE: ReadonlyArray<string> = [
  "\u{1F469}\u200D\u{1F4BB}",
  "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}",
  "\u{1F1FA}\u{1F1F8}",
  "e\u0301\u0327\u0316",
  "\u202Ereversed\u202C",
  "\u200F\u0645\u0631\u062D\u0628\u0627\u200E",
  "\u{10FFFF}",
  "\u{1D49C}\u{1D4B5}",
  "\u2764\uFE0F",
  "\u0000\u0001\u001F",
  "\uFEFF",
  "a\u00ADb",
  "\u3000\u2028\u2029",
  "\uD83D",
  "\uDE00",
];

const WORDS: ReadonlyArray<string> = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "ünïcøde",
  "中文",
  "עברית",
];

const NUMERIC_LEXEMES: ReadonlyArray<string> = [
  "0",
  "-0",
  "1",
  "1.0",
  "9007199254740993",
  "1e309",
  "1e-9999",
  "9".repeat(309),
];
const LEAF_WORDS: ReadonlyArray<string> = [...WORDS, ...NUMERIC_LEXEMES];

function inline(rng: Rng, depth: number): string {
  if (depth <= 0) {
    return leaf(rng);
  }
  const inner = (): string => inline(rng, depth - 1);
  const r = rng();
  if (r < 0.18) return `**${inner()}**`;
  if (r < 0.3) return `*${inner()}*`;
  if (r < 0.38) return `~~${inner()}~~`;
  if (r < 0.46) return `\`${inner()}\``;
  if (r < 0.56) return `[${inner()}](https://example.com/l${String(int(rng, 0, 999))})`;
  if (r < 0.64) return `![${inner()}](https://example.com/i${String(int(rng, 0, 999))}.png)`;
  if (r < 0.7) return `<b>${inner()}</b>`;
  if (r < 0.74) return `<a href="https://example.com/h">${inner()}</a>`;
  if (r < 0.8) return `${inner()}${inner()}`;
  return leaf(rng);
}

function leaf(rng: Rng): string {
  const r = rng();
  if (r < 0.25) return pick(rng, LEAF_WORDS);
  if (r < 0.4) return pick(rng, UNICODE);
  if (r < 0.5) return `:${pick(rng, ["wave", "not_a_real_emoji_zzz", "+1"])}:`;
  if (r < 0.58) return `<@U${String(int(rng, 1000, 9999))}>`;
  if (r < 0.63) return "<!here>";
  if (r < 0.68) return "<!channel>";
  if (r < 0.72) return `<#C${String(int(rng, 1000, 9999))}|gen>`;
  if (r < 0.78) return `https://example.com/auto${String(int(rng, 0, 99))}`;
  if (r < 0.82) return `<https://example.com/angle${String(int(rng, 0, 99))}>`;
  if (r < 0.86) return `[ref${String(int(rng, 0, 3))}][r${String(int(rng, 0, 3))}]`;
  if (r < 0.9) return "&amp; &lt; &#x1F600; &nbsp;";
  if (r < 0.94) return `[^fn${String(int(rng, 0, 3))}]`;
  if (r < 0.97) return "$x_i^2$";
  return "a | b \\| c";
}

function inlineRun(rng: Rng, depth: number): string {
  const parts: string[] = [];
  for (let i = 0; i < int(rng, 1, 4); i += 1) {
    parts.push(inline(rng, depth));
  }
  return parts.join(" ");
}

function indentLines(text: string, prefix: string): string {
  return text
    .split("\n")
    .map((line) => prefix + line)
    .join("\n");
}

function blockAt(rng: Rng, depth: number): string {
  const r = rng();
  const child = (): string => blockAt(rng, depth - 1);
  if (depth > 0 && r < 0.08) {
    const inner: string[] = [];
    for (let i = 0; i < int(rng, 1, 2); i += 1) {
      inner.push(child());
    }
    return indentLines(inner.join("\n\n"), "> ");
  }
  if (depth > 0 && r < 0.16) {
    const items: string[] = [];
    for (let i = 0; i < int(rng, 1, 3); i += 1) {
      const marker = chance(rng, 0.5) ? "- " : `${String(i + 1)}. `;
      const [head = "", ...rest] = child().split("\n");
      const tail = rest.length > 0 ? `\n${indentLines(rest.join("\n"), "   ")}` : "";
      items.push(marker + head + tail);
    }
    return items.join("\n");
  }
  if (depth > 0 && r < 0.2) {
    return `- [${chance(rng, 0.5) ? "x" : " "}] ${inlineRun(rng, 2)}\n  - [ ] ${inlineRun(rng, 1)}`;
  }
  if (r < 0.32) return `${"#".repeat(int(rng, 1, 8))} ${inlineRun(rng, 2)}`;
  if (r < 0.46) return inlineRun(rng, 3);
  if (r < 0.5) return "---";
  if (r < 0.56) {
    const lang = pick(rng, ["", "js", "mermaid", "dot", "math", "JSON", "  Python  "]);
    const fence = pick(rng, ["```", "````", "~~~"]);
    return `${fence}${lang}\n${inlineRun(rng, 0)}\n${chance(rng, 0.85) ? fence : ""}`;
  }
  if (r < 0.62) return tableBlock(rng);
  if (r < 0.66) {
    const kind = pick(rng, ["NOTE", "TIP", "WARNING", "CAUTION", "IMPORTANT", "BOGUS"]);
    return `> [!${kind}]\n> ${inlineRun(rng, 2)}`;
  }
  if (r < 0.7) return `$$\n\\frac{${pick(rng, WORDS)}}{${pick(rng, WORDS)}}\n$$`;
  if (r < 0.74)
    return `[r${String(int(rng, 0, 3))}]: https://example.com/def${String(int(rng, 0, 9))}`;
  if (r < 0.78) return `[^fn${String(int(rng, 0, 3))}]: ${inlineRun(rng, 1)}`;
  if (r < 0.82) return `<div class="x">${inlineRun(rng, 1)}</div>`;
  if (r < 0.86) return `<details><summary>s</summary>\n\n${inlineRun(rng, 1)}\n\n</details>`;
  if (r < 0.9) return `${pick(rng, WORDS)}\n${pick(rng, ["===", "---"])}`;
  if (r < 0.94) return `    indented code ${inlineRun(rng, 0)}`;
  return inlineRun(rng, 2);
}

function tableBlock(rng: Rng): string {
  const cols = int(rng, 1, 5);
  const row = (): string =>
    `| ${Array.from({ length: cols }, () => inlineRun(rng, 1)).join(" | ")} |`;
  const align = `| ${Array.from({ length: cols }, () => pick(rng, ["---", ":--", "--:", ":-:"])).join(" | ")} |`;
  const body = Array.from({ length: int(rng, 1, 6) }, row).join("\n");
  return `${row()}\n${align}\n${body}`;
}

/**
 * Sizes chosen to cross every budget and truncation boundary in `constants.ts`.
 * Kept off the default path (12% of documents) so the CI suite stays fast.
 */
const PATHOLOGICAL: ReadonlyArray<() => string> = [
  () => "x".repeat(20_000),
  () => `${"**".repeat(2000)}end`,
  () => Array.from({ length: 300 }, (_, i) => `- item ${String(i)}`).join("\n"),
  () =>
    Array.from(
      { length: 120 },
      (_, i) => `${"  ".repeat(Math.min(i, 20))}- deep ${String(i)}`,
    ).join("\n"),
  () => `\`\`\`\n${"line\n".repeat(1500)}\`\`\``,
  () => `${"> ".repeat(80)}deeply quoted`,
  () => Array.from({ length: 200 }, (_, i) => `# H${String(i)}`).join("\n\n"),
  () => "\u{1F600}".repeat(5000),
  () => {
    const values = [
      "9".repeat(309),
      "1e309",
      "1e-9999",
      "9007199254740993",
      "-0",
      ...Array.from({ length: 50 }, (_, index) => String(index)),
    ];
    return `| Value |\n| ---: |\n${values.map((value) => `| ${value} |`).join("\n")}`;
  },
  () => {
    const value = `1${"0".repeat(307)}`;
    return `\`\`\`mermaid\nxychart-beta\nx-axis ${value} --> ${value}\nbar [1]\n\`\`\``;
  },
  () =>
    "```mermaid\nxychart-beta\n" +
    "x-axis 9007199254740991 --> 9007199254740994\n" +
    "bar [1, 2, 3, 4]\n```",
  () => {
    const headers = Array.from({ length: 20 }, (_, index) => `H${String(index)}`);
    const separators = [...Array.from({ length: 19 }, () => "---"), "---:"];
    return `| ${headers.join(" | ")} |\n| ${separators.join(" | ")} |\n| value |`;
  },
];

/** One pseudo-random SlackMark document for the given PRNG. */
export function generateMarkdown(rng: Rng): string {
  const parts: string[] = [];
  if (chance(rng, 0.2)) {
    parts.push(`---\ntitle: ${pick(rng, WORDS)}\ntags: [a, b]\n---`);
  }
  for (let i = 0; i < int(rng, 1, 8); i += 1) {
    parts.push(blockAt(rng, int(rng, 0, 4)));
  }
  if (chance(rng, 0.12)) {
    parts.push(pick(rng, PATHOLOGICAL)());
  }
  return parts.join("\n\n");
}

/**
 * A root-level mix sized around message boundaries. Unlike the general grammar
 * generator, this always crosses the 50-block planning range and includes a
 * referenced footnote so split/footer assembly is exercised on every seed.
 */
const BUDGET_BLOCK_KINDS = [
  "heading",
  "paragraph",
  "divider",
  "quote",
  "task",
  "table",
  "code",
  "chart",
  "footnote",
] as const;

export function generateBudgetMarkdown(rng: Rng): string {
  const parts: string[] = [];
  const count = int(rng, 55, 80);
  for (let i = 0; i < count; i += 1) {
    const token = `budget-${String(i)}`;
    const kind =
      i < BUDGET_BLOCK_KINDS.length
        ? (BUDGET_BLOCK_KINDS[i] ?? "heading")
        : pick(rng, BUDGET_BLOCK_KINDS);
    switch (kind) {
      case "heading":
        parts.push(`## ${token} ${inlineRun(rng, 1)}`);
        break;
      case "paragraph":
        parts.push(`${token} ${inlineRun(rng, 2)}`);
        break;
      case "divider":
        parts.push("---");
        break;
      case "quote":
        parts.push(`> ${token} ${inlineRun(rng, 1)}`);
        break;
      case "task":
        parts.push(`- [ ] ${token} ${inlineRun(rng, 1)}`);
        break;
      case "table":
        parts.push(`| key | value |\n| --- | --- |\n| ${token} | ${inlineRun(rng, 1)} |`);
        break;
      case "code":
        parts.push(`\`\`\`\n${token} ${inlineRun(rng, 0)}\n\`\`\``);
        break;
      case "chart":
        parts.push(`\`\`\`mermaid\npie title ${token}\n"A" : 1\n"B" : 2\n\`\`\``);
        break;
      case "footnote":
        parts.push(`${token} footnote[^budget-note]`);
        break;
      default: {
        const exhaustive: never = kind;
        void exhaustive;
      }
    }
  }
  parts.push(`[^budget-note]: ${inlineRun(rng, 2)}`);
  return parts.join("\n\n");
}
