/**
 * Seeded, runtime-agnostic markdown corpus for the multi-runtime conformance
 * harness. Pure ES2023 — no Node builtins, no `Math.random`, no clock — so Node,
 * Bun, Deno and workerd all build the same input and must produce the same output.
 */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Chosen to stress the surfaces where engines actually differ: Unicode case
 * mapping and normalisation, regex behaviour, URL parsing, and truncation at
 * astral-plane boundaries.
 */
const CHUNKS = [
  "# Heading with ümlaut and ß",
  "Turkish dotted I: İstanbul IİıI TITLE title",
  "Greek final sigma: ΟΔΟΣ οδός ΣΊΣΥΦΟΣ",
  "Emoji: 👨‍👩‍👧‍👦 🇺🇸 🏳️‍🌈 e\u0301 é",
  "Combining: a\u0301\u0301\u0301\u0301\u0301",
  "Astral: 𝔘𝔫𝔦𝔠𝔬𝔡𝔢 𠜎𠜱𠝹",
  `Astral truncation bait: ${"𝕏".repeat(1600)}`,
  `Long run: ${"λ".repeat(3200)}`,
  "Control chars: \u0001\u0002\u0007\u001f",
  "NBSP\u00a0and\u2007figure\u202fnarrow spaces",
  "**bold** _em_ ~~strike~~ `code` [link](https://example.com/a?b=1&c=%C3%A9#frag)",
  "IDN: [x](https://ümlaut.example/päth?q=ü) punycode: [y](https://xn--mlaut-jva.example/p)",
  "IPv6: [x](https://[2001:db8::1]:8443/p)",
  "Autolink: <https://example.com/auto> and https://bare.example/x",
  "```js\nconst x = 'ü';\n```",
  `\`\`\`\n${"line\n".repeat(120)}\`\`\``,
  "> [!CAUTION]\n> boom ü",
  `| a | b |\n| - | - |\n${"| ü | 𝕏 |\n".repeat(25)}`,
  `- [x] done\n- [ ] todo\n${"- item\n".repeat(30)}`,
  Array.from({ length: 60 }, (_, i) => `${"  ".repeat(i % 8)}- L${String(i)}`).join("\n"),
  ":wave: :not_a_real_emoji_zzz: :+1:",
  "<@U0AA11> <!here> <#C123|general>",
  "![alt ü](https://example.com/img.png)",
  "$$\n\\frac{a}{b}\n$$",
  '```mermaid\npie\n"A" : -1\n```',
  "Footnote[^1]\n\n[^1]: note ü",
  "Number-ish: 1,000.5 1.000,5 1e400 -0 NaN Infinity",
  "**[".repeat(50),
];

export const OPTION_SETS = [
  {},
  { overflow: "split" },
  { overflow: "degrade" },
  { strategy: "markdown-block" },
  { enableMath: true, enableInlineMath: true },
  { enableFrontmatter: true },
];

export function corpusCase(seed) {
  const rng = mulberry32(seed);
  const count = 2 + Math.floor(rng() * 7);
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    parts.push(CHUNKS[Math.floor(rng() * CHUNKS.length)] ?? "");
  }
  return parts.join("\n\n");
}

/** FNV-1a over UTF-16 code units — the same arithmetic on every JS engine. */
export function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    hash = Math.imul(hash ^ (unit & 0xff), 0x01000193) >>> 0;
    hash = Math.imul(hash ^ (unit >>> 8), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
