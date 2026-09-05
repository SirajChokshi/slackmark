// Aligns a Builder `.dom.json` with a harness `.dom.json` (both written by the
// capture tools) and prints geometry and computed-style differences for the
// matching elements, so a parity fix starts from measured values.
//
// Alignment is by text content and tag family, in document order: elements
// with their own text (labels, headings, runs) match on exact text; controls
// without text (img, svg, hr, input, select, textarea, table cells) match in
// order within their family. Wrapper divs on either side are skipped, which is
// what makes the two differently-nested trees comparable at all.
//
// Usage (from apps/visual-tests):
//   node scripts/diff-dom.mjs <builder.dom.json> <harness.dom.json> [--all] [--props a,b,c]
// --all prints matched elements even when nothing differs.

import { readFile } from "node:fs/promises";

const CONTROL_TAGS = new Set([
  "a",
  "button",
  "hr",
  "img",
  "input",
  "li",
  "select",
  "svg",
  "table",
  "td",
  "textarea",
  "th",
]);
const DEFAULT_PROPS = [
  "display",
  "width",
  "height",
  "minWidth",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "gap",
  "borderTopWidth",
  "borderTopColor",
  "borderTopLeftRadius",
  "backgroundColor",
  "color",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "lineHeight",
  "textDecorationLine",
  "whiteSpace",
  "opacity",
];
// Sub-pixel layout noise below this many CSS px is not reported.
const GEOMETRY_TOLERANCE = 0.51;

const args = process.argv.slice(2);
const showAll = args.includes("--all");
const propsIndex = args.indexOf("--props");
const props = propsIndex === -1 ? DEFAULT_PROPS : args[propsIndex + 1].split(",");
const [builderPath, harnessPath] = args.filter(
  (arg, index) => !arg.startsWith("--") && (propsIndex === -1 || index !== propsIndex + 1),
);
if (builderPath === undefined || harnessPath === undefined) {
  process.stderr.write("usage: diff-dom.mjs <builder.dom.json> <harness.dom.json> [--all]\n");
  process.exit(2);
}

function family(node) {
  if (node.tag === "a" || node.tag === "button") {
    return "button";
  }
  if (node.tag === "th" || node.tag === "td") {
    return "cell";
  }
  return node.tag;
}

/**
 * Text of the node plus its descendants (the dump is in document order with
 * depths, so a subtree is the run of following nodes with a greater depth).
 */
function annotate(nodes) {
  return nodes.map((node, index) => {
    const parts = [node.text];
    for (
      let cursor = index + 1;
      cursor < nodes.length && nodes[cursor].depth > node.depth;
      cursor += 1
    ) {
      parts.push(nodes[cursor].text);
    }
    const inControl = (() => {
      let depth = node.depth;
      for (let cursor = index - 1; cursor >= 0 && depth > 0; cursor -= 1) {
        if (nodes[cursor].depth < depth) {
          depth = nodes[cursor].depth;
          if (CONTROL_TAGS.has(nodes[cursor].tag)) {
            return true;
          }
        }
      }
      return false;
    })();
    return { ...node, inControl, subtreeText: parts.filter((part) => part !== "").join(" ") };
  });
}

function isCandidate(node) {
  const visible = node.rect.width > 0 && node.rect.height > 0 && node.rect.x + node.rect.width > 0;
  if (!visible) {
    return false;
  }
  if (CONTROL_TAGS.has(node.tag)) {
    return true;
  }
  return node.text !== "" && !node.inControl;
}

function matchText(node) {
  return CONTROL_TAGS.has(node.tag) ? node.subtreeText : node.text;
}

function normalizeFont(value) {
  // Both sides resolve to the Slack Lato stack; ignore quoting differences.
  return value.replaceAll('"', "").replaceAll(", ", ",").toLowerCase();
}

function normalizeColor(value) {
  // rgb(x, y, z) vs rgba(x, y, z, 1) — same paint.
  return value.replace(/^rgba\((\d+), (\d+), (\d+), 1\)$/, "rgb($1, $2, $3)");
}

function sameValue(prop, a, b) {
  if (prop === "fontFamily") {
    return normalizeFont(a) === normalizeFont(b);
  }
  if (prop.toLowerCase().includes("color")) {
    return normalizeColor(a) === normalizeColor(b);
  }
  if (prop === "lineHeight") {
    return Math.abs(Number.parseFloat(a) - Number.parseFloat(b)) < 0.01 || a === b;
  }
  return a === b;
}

function align(builderNodes, harnessNodes) {
  const pairs = [];
  const used = new Set();
  const harnessCandidates = harnessNodes.filter(isCandidate);
  for (const node of builderNodes.filter(isCandidate)) {
    const key = family(node);
    let match;
    for (let index = 0; index < harnessCandidates.length; index += 1) {
      if (used.has(index)) {
        continue;
      }
      const candidate = harnessCandidates[index];
      if (family(candidate) !== key) {
        continue;
      }
      if (matchText(candidate) !== matchText(node)) {
        continue;
      }
      match = { candidate, index };
      break;
    }
    if (match === undefined) {
      pairs.push({ builder: node, harness: undefined });
      continue;
    }
    used.add(match.index);
    pairs.push({ builder: node, harness: match.candidate });
  }
  const unmatchedHarness = harnessCandidates.filter((_, index) => !used.has(index));
  return { pairs, unmatchedHarness };
}

function describe(node) {
  const label =
    node.text === "" ? (node.attrs["aria-label"] ?? node.attrs["data-qa"] ?? "") : node.text;
  return `<${node.tag}> ${JSON.stringify(label.slice(0, 40))} @(${String(node.rect.x)},${String(node.rect.y)}) ${String(node.rect.width)}x${String(node.rect.height)}`;
}

async function main() {
  const [builder, harness] = await Promise.all([
    readFile(builderPath, "utf8").then(JSON.parse),
    readFile(harnessPath, "utf8").then(JSON.parse),
  ]);
  process.stdout.write(
    `renderer: builder ${String(builder.rendererRect.width)}x${String(builder.rendererRect.height)} vs harness ${String(harness.rendererRect.width)}x${String(harness.rendererRect.height)}\n`,
  );
  const { pairs, unmatchedHarness } = align(annotate(builder.nodes), annotate(harness.nodes));
  let differing = 0;
  for (const { builder: b, harness: h } of pairs) {
    if (h === undefined) {
      process.stdout.write(`  builder only: ${describe(b)}\n`);
      continue;
    }
    const lines = [];
    for (const axis of ["x", "y", "width", "height"]) {
      if (Math.abs(b.rect[axis] - h.rect[axis]) > GEOMETRY_TOLERANCE) {
        lines.push(
          `    rect.${axis}: builder ${String(b.rect[axis])} vs harness ${String(h.rect[axis])}`,
        );
      }
    }
    for (const prop of props) {
      const bv = b.computed[prop];
      const hv = h.computed[prop];
      if (bv !== undefined && hv !== undefined && !sameValue(prop, bv, hv)) {
        lines.push(`    ${prop}: builder ${bv} vs harness ${hv}`);
      }
    }
    if (lines.length > 0 || showAll) {
      differing += lines.length > 0 ? 1 : 0;
      process.stdout.write(
        `  ${describe(b)}  <->  ${describe(h)}\n${lines.join("\n")}${lines.length > 0 ? "\n" : ""}`,
      );
    }
  }
  for (const node of unmatchedHarness) {
    process.stdout.write(`  harness only: ${describe(node)}\n`);
  }
  process.stdout.write(`${String(differing)} of ${String(pairs.length)} aligned elements differ\n`);
}

await main();
