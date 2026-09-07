import { describe, expect, it } from "vitest";

import { convert, createConverter } from "../../src/index.js";
import { mulberry32 } from "../helpers/markdown-generator.js";

interface ProjectionAtom {
  readonly source: string;
  readonly text: string;
  readonly fallbackProbe: string;
}

const PLAIN_ATOMS: ReadonlyArray<ProjectionAtom> = [
  { source: "alpha  beta", text: "alpha  beta", fallbackProbe: "alpha" },
  { source: "gamma delta", text: "gamma delta", fallbackProbe: "gamma" },
  { source: "中文  e\u0301", text: "中文  e\u0301", fallbackProbe: "中文" },
];

const ESCAPED_ATOMS: ReadonlyArray<ProjectionAtom> = [
  { source: String.raw`\*literal\*`, text: "*literal*", fallbackProbe: "*literal*" },
  { source: String.raw`\_under\_ \~tilde\~`, text: "_under_ ~tilde~", fallbackProbe: "_under_" },
  {
    source: String.raw`\#hash \!bang \[bracket\] \\slash`,
    text: String.raw`#hash !bang [bracket] \slash`,
    fallbackProbe: "#hash",
  },
  {
    source: String.raw`\>greater \|pipe \.dot \-dash`,
    text: ">greater |pipe .dot -dash",
    fallbackProbe: ">greater",
  },
];

const CODE_ATOMS: ReadonlyArray<ProjectionAtom> = [
  { source: "`code  * _ ~ [x]`", text: "code  * _ ~ [x]", fallbackProbe: "code" },
  { source: "``code ` gap  two``", text: "code ` gap  two", fallbackProbe: "gap" },
  {
    source: "`<@U012AB3CD>  literal`",
    text: "<@U012AB3CD>  literal",
    fallbackProbe: "literal",
  },
];

const LINK_IMAGE_ATOMS: ReadonlyArray<ProjectionAtom> = [
  {
    source: "[two  words](https://e.test/link)",
    text: "two  words",
    fallbackProbe: "two",
  },
  {
    source: "![diagram  alt](https://e.test/image.png)",
    text: "diagram  alt",
    fallbackProbe: "diagram",
  },
  {
    source: "[![nested  alt](https://e.test/image.png)](https://e.test/link)",
    text: "nested  alt",
    fallbackProbe: "nested",
  },
  {
    source: "[AT&amp;T](https://e.test/link)",
    text: "AT&T",
    fallbackProbe: "AT&amp;T",
  },
];

const SLACK_ATOMS: ReadonlyArray<ProjectionAtom> = [
  { source: "<@U012AB3CD>", text: "<@U012AB3CD>", fallbackProbe: "<@U012AB3CD>" },
  {
    source: "<#C123ABC456|general>",
    text: "<#C123ABC456>",
    fallbackProbe: "<#C123ABC456>",
  },
  { source: "<!here>", text: "<!here>", fallbackProbe: "<!here>" },
  {
    source: "<https://e.test|two  words>",
    text: "two  words",
    fallbackProbe: "two",
  },
  {
    source: "<!date^1392734382^{date_short}|launch day>",
    text: "launch day",
    fallbackProbe: "launch day",
  },
];

const MALFORMED_ATOMS: ReadonlyArray<ProjectionAtom> = [
  { source: "[broken", text: "[broken", fallbackProbe: "[broken" },
  { source: "![broken", text: "![broken", fallbackProbe: "[broken" },
  {
    source: "<@U012AB3CD",
    text: "<@U012AB3CD",
    fallbackProbe: "<@U012AB3CD",
  },
  { source: "**unclosed", text: "**unclosed", fallbackProbe: "unclosed" },
  { source: "`unclosed", text: "`unclosed", fallbackProbe: "unclosed" },
];

const ATOM_GROUPS: ReadonlyArray<ReadonlyArray<ProjectionAtom>> = [
  PLAIN_ATOMS,
  ESCAPED_ATOMS,
  CODE_ATOMS,
  LINK_IMAGE_ATOMS,
  SLACK_ATOMS,
  MALFORMED_ATOMS,
];

const SEED = envInt("SLACKMARK_FUZZ_SEED", 0x51ac);
const CASES = envInt("SLACKMARK_FUZZ_DOCUMENTS", 60);
const MAX_REPORTED = 10;

describe("notification projection fuzz", () => {
  it("preserves semantic text in AST-backed task Markdown blocks", async () => {
    const failures: string[] = [];
    for (let index = 0; index < CASES && failures.length < MAX_REPORTED; index += 1) {
      const atoms = atomsFor(SEED + index);
      const checked = index % 2 === 0;
      const marker = checked ? "x" : " ";
      const source = `- [${marker}] ${atoms.map((atom) => atom.source).join(" ; ")}`;
      const expected = `- [${marker}] ${atoms.map((atom) => atom.text).join(" ; ")}`;
      const result = await convert(source);

      if (
        result.blocks.length !== 1 ||
        result.blocks[0]?.type !== "markdown" ||
        result.text !== expected
      ) {
        failures.push(failure(index, source, expected, result.text));
      }
    }

    expect(failures).toEqual([]);
  });

  it("keeps hostile source fallback readable and deterministic", async () => {
    const converter = createConverter({ strategy: "markdown-block" });
    const failures: string[] = [];
    for (let index = 0; index < CASES && failures.length < MAX_REPORTED; index += 1) {
      const atoms = atomsFor(SEED + index);
      const source = atoms.map((atom) => atom.source).join(" ; ");
      const first = await converter.convert(source);
      const second = await converter.convert(source);
      const missing = atoms
        .map((atom) => atom.fallbackProbe)
        .filter((probe) => !first.text.includes(probe));

      if (
        first.text.length === 0 ||
        JSON.stringify(first) !== JSON.stringify(second) ||
        first.blocks.length !== 1 ||
        first.blocks[0]?.type !== "markdown" ||
        first.blocks[0].text !== source ||
        missing.length > 0
      ) {
        failures.push(
          [
            failure(index, source, "non-empty deterministic source projection", first.text),
            `missing probes: ${JSON.stringify(missing)}`,
          ].join("\n"),
        );
      }
    }

    expect(failures).toEqual([]);
  });
});

function atomsFor(seed: number): ReadonlyArray<ProjectionAtom> {
  const rng = mulberry32(seed);
  return ATOM_GROUPS.map((atoms) => atoms[Math.floor(rng() * atoms.length)] as ProjectionAtom);
}

function failure(index: number, source: string, expected: string, actual: string): string {
  return [
    `seed: ${String(SEED + index)}`,
    `source: ${JSON.stringify(source)}`,
    `expected: ${JSON.stringify(expected)}`,
    `actual: ${JSON.stringify(actual)}`,
  ].join("\n");
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer, got ${raw}`);
  }
  return parsed;
}
